/**
 * converter-saudio.js
 * Creator: JavraaSaturn
 * Saluran: https://whatsapp.com/channel/0029VbDYdp55fM5hFodFIX1a
*/
 
 /**
'use strict';
 * saudioconv.js — KONVERTER STIKER BERSUARA WhatsApp dalam SATU FILE.
 *   .saudiotomp3    (alias .satomp3)                      reply stiker bersuara -> MP3 (suaranya)
 *   .saudiotomp4    (alias .satomp4)                      reply stiker bersuara -> MP4 (visual + suara, visual di-loop sepanjang suara)
 *   .saudiotovisual (alias .satovisual, .saudiovisual)    reply stiker bersuara -> visualnya saja (gerak = MP4 tanpa suara, diam = PNG)
 *
 * Kompatibel Baileys apa pun (6.x, 7.x, fork): paket dicari otomatis (@whiskeysockets/baileys, baileys,
 * @adiwajshing/baileys, dll; atau env BAILEYS_PKG; atau setBaileys(lib)).
 *
 * Dependensi: sharp (WAJIB: dekode WebP animasi), ffmpeg (@ffmpeg-installer/ffmpeg ATAU ffmpeg-static ATAU ffmpeg
 *             sistem ATAU env FFMPEG_PATH; harus punya libmp3lame untuk MP3, libx264 + aac untuk MP4).
 *
 * PASANG (3 langkah):
 *   1) Di index.js, SEKALI setelah socket dibuat (dan setelah tiap reconnect membuat socket baru):
 *        const sc = require('./saudioconv');
 *        sc.attach(sock);            // memasang pembaca stiker bersuara + perekam pesan masuk
 *   2) Di handler command bot lu (pilih satu):
 *        if (await sc.handle(sock, m, command)) return;     // command = 'saudiotomp3' dll (tanpa titik), m = WAMessage mentah
 *      atau pakai loader plugin { name, aliases, execute }:  sc.saudiotomp3 / sc.saudiotomp4 / sc.saudiotovisual
 *   3) Pesan stiker bersuara yang masuk SEBELUM attach() tidak bisa dibaca; tes dengan stiker bersuara BARU.
 *
 * KENAPA ADA PEREKAM: stiker bersuara asli masuk sebagai field 134 yang dibuang proto Baileys, dan saat di-reply,
 * klien WhatsApp hanya menyalin stiker BIASA tanpa audio. Jadi file ini menempel di decode proto untuk menangkap
 * field 134, merekamnya (data/astk.json, maks 300) lalu mengambilnya lewat id pesan yang di-reply.
 * Tidak ada pengecekan owner di file ini: pasang sendiri kalau perlu.
 *Source: 
 */
 
 
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, spawnSync } = require('child_process');

// ================= PENGATURAN =================
const MAX_IN = 8 * 1024 * 1024;   // batas ukuran stiker
const MAX_FRAMES = 300;           // batas frame animasi
const CHUNK = 16;                 // frame per batch dekode (hemat RAM)
const TIMEOUT = 180000;
const MAX_PARALLEL = 2;
const STORE_FILE = process.env.SAUDIOCONV_STORE || path.join(process.cwd(), 'data', 'astk.json');
const STORE_MAX = 300;
const TMP = process.env.SAUDIOCONV_TMP || path.join(os.tmpdir(), 'saudioconv-tmp');
// ==============================================

const friendly = (msg) => { const e = new Error(msg); e.friendly = true; return e; };

// ---------------- Baileys apa pun ----------------
let B = null;
function setBaileys(lib) { B = (lib && lib.proto) ? lib : (lib && lib.default) || lib; try { install(B.proto); } catch { /* abaikan */ } }
async function loadBaileys() {
  if (B) return B;
  const cand = [process.env.BAILEYS_PKG, '@whiskeysockets/baileys', 'baileys', '@adiwajshing/baileys', '@neoxr/baileys', 'baileys-mod', '@whiskeysockets/baileys-mod'].filter(Boolean);
  for (const pkg of cand) {
    for (const how of ['require', 'import']) {
      try {
        const mod = how === 'require' ? require(pkg) : await import(pkg);
        const lib = mod && mod.proto ? mod : (mod && mod.default && mod.default.proto ? mod.default : null);
        if (lib && lib.downloadContentFromMessage) { B = lib; return B; }
      } catch { /* coba berikutnya */ }
    }
  }
  throw new Error('Baileys tidak ditemukan. Set env BAILEYS_PKG=<nama paket> atau panggil setBaileys(lib).');
}

// ---------------- pemindai protobuf ----------------
function readVarint(b, p) {
  let r = 0, mul = 1;
  for (let i = 0; i < 10; i++) {
    if (p + i >= b.length) return [0, -1];
    const c = b[p + i];
    r += (c & 0x7f) * mul;
    if (!(c & 0x80)) return [r, p + i + 1];
    mul *= 128;
  }
  return [0, -1];
}
// cari field (length-delimited) di level atas buf[start:end]
function scanField(buf, start, end, field) {
  let p = start;
  while (p < end) {
    let tag; [tag, p] = readVarint(buf, p);
    if (p < 0) return null;
    const f = Math.floor(tag / 8), wt = tag % 8;
    if (wt === 0) { [, p] = readVarint(buf, p); if (p < 0) return null; }
    else if (wt === 1) p += 8;
    else if (wt === 5) p += 4;
    else if (wt === 2) {
      let len; [len, p] = readVarint(buf, p);
      if (p < 0 || p + len > end) return null;
      if (f === field) return buf.subarray(p, p + len);
      p += len;
    } else return null;
  }
  return null;
}
// parse ketat satu level; null kalau bukan protobuf valid
function parseStrict(buf) {
  const out = []; let p = 0;
  while (p < buf.length) {
    let tag; [tag, p] = readVarint(buf, p);
    if (p < 0) return null;
    const f = Math.floor(tag / 8), wt = tag % 8;
    if (f < 1) return null;
    if (wt === 0) { [, p] = readVarint(buf, p); if (p < 0) return null; out.push({ f }); }
    else if (wt === 1) { p += 8; if (p > buf.length) return null; out.push({ f }); }
    else if (wt === 5) { p += 4; if (p > buf.length) return null; out.push({ f }); }
    else if (wt === 2) {
      let len; [len, p] = readVarint(buf, p);
      if (p < 0 || p + len > buf.length) return null;
      out.push({ f, sub: buf.subarray(p, p + len) });
      p += len;
    } else return null;
  }
  return out;
}
// AudioMessage = field 2 (mimetype) berawalan "audio/" + (url http / directPath / mediaKey)
function looksLikeAudio(fields) {
  const mime = fields.find((x) => x.f === 2 && x.sub);
  if (!mime || !mime.sub.toString('latin1').startsWith('audio/')) return false;
  const url = fields.find((x) => x.f === 1 && x.sub);
  const dp = fields.find((x) => x.f === 9 && x.sub);
  return !!((url && url.sub.toString('latin1').startsWith('http')) || (dp && dp.sub.toString('latin1').startsWith('/')) || fields.some((x) => x.f === 7 && x.sub));
}
function findAudioDeep(buf, depth) {
  depth = depth || 0;
  const fields = parseStrict(buf);
  if (!fields || depth > 8) return null;
  if (depth > 0 && looksLikeAudio(fields)) return buf;
  for (const x of fields) {
    if (!x.sub || x.sub.length < 8) continue;
    const r = findAudioDeep(x.sub, depth + 1);
    if (r) return r;
  }
  return null;
}

// ---------------- tempel di decode proto ----------------
const RAW_MAX = 300000;
function install(proto) {
  if (!proto || !proto.Message) return false;
  const SM = proto.Message.StickerMessage;
  if (SM && typeof SM.decode === 'function' && !SM.decode.__sconv) {
    const origS = SM.decode;
    const wS = function decode(reader, length) {
      let buf = null, start = 0, end = 0;
      if (reader instanceof Uint8Array) { buf = reader; end = length === undefined ? reader.length : Math.min(reader.length, length); }
      else if (reader && reader.buf) { buf = reader.buf; start = reader.pos; end = length === undefined ? reader.len : Math.min(reader.len, start + length); }
      const msg = origS.apply(this, arguments);
      if (buf && msg && typeof msg === 'object') { try { const au = scanField(buf, start, end, 26); if (au) msg.__audioRaw = Buffer.from(au); } catch { /* abaikan */ } }
      return msg;
    };
    wS.__sconv = true;
    SM.decode = wS;
  }
  if (typeof proto.Message.decode !== 'function' || proto.Message.decode.__sconv) return true;
  const orig = proto.Message.decode;
  let depth = 0;
  const wrapped = function decode(reader, length) {
    let buf = null, start = 0, end = 0;
    if (reader instanceof Uint8Array) { buf = reader; end = length === undefined ? reader.length : Math.min(reader.length, length); }
    else if (reader && reader.buf) { buf = reader.buf; start = reader.pos; end = length === undefined ? reader.len : Math.min(reader.len, start + length); }
    const top = depth === 0;
    depth++;
    let msg;
    try { msg = orig.apply(this, arguments); } finally { depth--; }
    if (buf && msg && typeof msg === 'object') {
      try {
        const fp = scanField(buf, start, end, 134); // audioStickerMessage
        if (fp) msg.__audioSticker = Buffer.from(fp);
        if ((fp || msg.stickerMessage) && end - start < RAW_MAX) msg.__raw = Buffer.from(buf.subarray(start, end));
        if (top && end - start < RAW_MAX) { // pesan paling luar (sebelum Baileys membuka deviceSentMessage)
          const inner = msg.deviceSentMessage && msg.deviceSentMessage.message;
          if (fp || msg.stickerMessage || (inner && (inner.stickerMessage || inner.__audioSticker))) {
            const outer = Buffer.from(buf.subarray(start, end));
            msg.__outerRaw = outer;
            if (inner && typeof inner === 'object') inner.__outerRaw = outer;
          }
        }
      } catch { /* pemindaian gagal: pesan tetap normal */ }
    }
    return msg;
  };
  wrapped.__sconv = true;
  proto.Message.decode = wrapped;
  return true;
}

// ---------------- helper pesan ----------------
const WRAPPERS = ['ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension', 'documentWithCaptionMessage'];
function unwrap(message) {
  let m = message;
  for (let i = 0; i < 6 && m; i++) {
    const k = WRAPPERS.find((w) => m[w] && m[w].message);
    if (!k) break;
    m = m[k].message;
  }
  return m;
}
function getQuoted(message) {
  const m = unwrap(message);
  if (!m) return null;
  for (const v of Object.values(m)) {
    const q = v && typeof v === 'object' && v.contextInfo ? v.contextInfo.quotedMessage : null;
    if (q) return q;
  }
  return null;
}
function getQuotedId(message) {
  const m = unwrap(message);
  if (!m) return null;
  for (const v of Object.values(m)) {
    const id = v && typeof v === 'object' && v.contextInfo ? v.contextInfo.stanzaId : null;
    if (id) return id;
  }
  return null;
}
function sizeOf(msg) {
  const fl = msg && msg.fileLength;
  if (fl == null) return 0;
  if (typeof fl === 'object') return typeof fl.toNumber === 'function' ? fl.toNumber() : Number(fl.low) || 0;
  return Number(fl) || 0;
}
async function downloadMedia(info) {
  const b = await loadBaileys();
  const stream = await b.downloadContentFromMessage(info.msg, info.type);
  const chunks = [];
  for await (const c of stream) chunks.push(c);
  return Buffer.concat(chunks);
}

// ---------------- simpanan stiker bersuara masuk ----------------
let store = null;
function loadStore() {
  if (store) return store;
  store = new Map();
  try { for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')))) store.set(k, v); } catch { /* belum ada */ }
  return store;
}
let saveTimer = null;
function saveStore() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try { fs.mkdirSync(path.dirname(STORE_FILE), { recursive: true }); fs.writeFileSync(STORE_FILE, JSON.stringify(Object.fromEntries(store))); } catch (e) { console.error('[saudioconv] simpan gagal:', e.message); }
  }, 2000);
  if (saveTimer.unref) saveTimer.unref();
}

// ekstrak { stickerMsg, audioBytes } dari isi pesan (sudah di-unwrap), 4 jalur
function extractRaw(um, b) {
  if (!um) return null;
  if (um.stickerMessage && um.stickerMessage.__audioRaw) return { stickerMsg: um.stickerMessage, audioBytes: um.stickerMessage.__audioRaw };
  if (um.__audioSticker) {
    const fp = um.__audioSticker;
    const inner = scanField(fp, 0, fp.length, 1);
    const st = inner && scanField(inner, 0, inner.length, 26);
    if (st) {
      const au = scanField(st, 0, st.length, 26) || findAudioDeep(st);
      if (au) return { stickerMsg: b.proto.Message.StickerMessage.decode(st), audioBytes: au };
    }
    const au = findAudioDeep(fp);
    if (au && um.stickerMessage) return { stickerMsg: um.stickerMessage, audioBytes: au };
  }
  const raw = um.__outerRaw || um.__raw || (um.stickerMessage && um.stickerMessage.__raw);
  if (raw) {
    const au = findAudioDeep(raw);
    if (au) {
      let sm = um.stickerMessage;
      if (!sm) { const st = scanField(raw, 0, raw.length, 26); if (st) sm = b.proto.Message.StickerMessage.decode(st); }
      if (sm) return { stickerMsg: sm, audioBytes: au };
    }
  }
  return null;
}

// rekam stiker bersuara yang masuk (dipanggil otomatis oleh attach(), atau manual per pesan)
async function recordIncoming(m) {
  try {
    const um = m && m.message && unwrap(m.message);
    if (!um || !(um.stickerMessage || um.__audioSticker || um.__outerRaw)) return;
    const b = await loadBaileys();
    const r = extractRaw(um, b);
    const id = m.key && m.key.id;
    if (!r || !id) return;
    loadStore().set(id, { st: Buffer.from(b.proto.Message.StickerMessage.encode(r.stickerMsg).finish()).toString('base64'), au: Buffer.from(r.audioBytes).toString('base64') });
    while (store.size > STORE_MAX) store.delete(store.keys().next().value);
    saveStore();
  } catch (e) { console.error('[saudioconv] rekam gagal:', e.message); }
}

// message = isi pesan yang di-reply; stanzaId = id pesan aslinya. -> { sticker:{type,msg}, audio:{type,msg} } atau null
async function getAudioSticker(message, stanzaId) {
  const b = await loadBaileys();
  const r = extractRaw(unwrap(message), b);
  if (r) return { sticker: { type: 'sticker', msg: r.stickerMsg }, audio: { type: 'audio', msg: b.proto.Message.AudioMessage.decode(r.audioBytes) } };
  const rec = stanzaId && loadStore().get(stanzaId);
  if (!rec) return null;
  return {
    sticker: { type: 'sticker', msg: b.proto.Message.StickerMessage.decode(Buffer.from(rec.st, 'base64')) },
    audio: { type: 'audio', msg: b.proto.Message.AudioMessage.decode(Buffer.from(rec.au, 'base64')) },
  };
}

// pasang ke socket: decoder + perekam pesan masuk
const attached = new WeakSet();
async function attach(sock) {
  const b = await loadBaileys();
  install(b.proto);
  if (!sock || !sock.ev || attached.has(sock)) return;
  attached.add(sock);
  sock.ev.on('messages.upsert', (ev) => { for (const m of (ev && ev.messages) || []) recordIncoming(m); });
}
// decoder dipasang sedini mungkin (sebelum ada pesan masuk)
loadBaileys().then((b) => install(b.proto)).catch(() => { /* nanti lewat setBaileys/attach */ });

// ---------------- ffmpeg ----------------
let FF = null;
function ffmpegBin() {
  if (FF !== null) return FF;
  const cand = [];
  if (process.env.FFMPEG_PATH) cand.push(process.env.FFMPEG_PATH);
  try { cand.push(require('@ffmpeg-installer/ffmpeg').path); } catch { /* opsional */ }
  try { cand.push(require('ffmpeg-static')); } catch { /* opsional */ }
  cand.push('ffmpeg');
  for (const c of cand) {
    try {
      if (c.includes('/')) { try { fs.chmodSync(c, 0o755); } catch { /* abaikan */ } }
      const r = spawnSync(c, ['-version'], { encoding: 'utf8', timeout: 10000 });
      if (r.status === 0 && /ffmpeg version/i.test(r.stdout || '')) return (FF = c);
    } catch { /* berikutnya */ }
  }
  return (FF = '');
}
function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const bin = ffmpegBin();
    if (!bin) return reject(friendly('ffmpeg belum terpasang. Pasang @ffmpeg-installer/ffmpeg, atau ffmpeg sistem, atau set FFMPEG_PATH.'));
    const p = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => { err = (err + d).slice(-3000); });
    const t = setTimeout(() => { p.kill('SIGKILL'); reject(friendly('Prosesnya kelamaan, coba stiker yang lebih pendek.')); }, TIMEOUT);
    p.on('error', (e) => { clearTimeout(t); reject(e); });
    p.on('close', (code) => { clearTimeout(t); code === 0 ? resolve() : reject(new Error('ffmpeg gagal: ' + err.split('\n').filter(Boolean).slice(-2).join(' | ').slice(0, 300))); });
  });
}
async function withTmp(files, makeArgs, outExt) {
  fs.mkdirSync(TMP, { recursive: true });
  const id = Date.now() + '-' + Math.random().toString(36).slice(2, 8);
  const paths = files.map((f, i) => path.join(TMP, 'sc-' + id + '-i' + i + '.' + f.ext));
  const out = path.join(TMP, 'sc-' + id + '-o.' + outExt);
  try {
    files.forEach((f, i) => fs.writeFileSync(paths[i], f.buf));
    await runFfmpeg(makeArgs(paths, out));
    return fs.readFileSync(out);
  } finally { for (const f of [...paths, out]) { try { fs.unlinkSync(f); } catch { /* abaikan */ } } }
}
function audioSeconds(buf, hint) {
  fs.mkdirSync(TMP, { recursive: true });
  const f = path.join(TMP, 'sc-probe-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.ogg');
  try {
    fs.writeFileSync(f, buf);
    const r = spawnSync(ffmpegBin(), ['-hide_banner', '-i', f], { encoding: 'utf8', timeout: 20000 });
    const d = String(r.stderr || '').match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
    if (d) return (+d[1]) * 3600 + (+d[2]) * 60 + parseFloat(d[3]);
  } catch { /* pakai petunjuk */ } finally { try { fs.unlinkSync(f); } catch { /* abaikan */ } }
  return hint || 5;
}

// ---------------- konversi (sharp untuk dekode WebP) ----------------
const sharp = () => { try { return require('sharp'); } catch { throw friendly('Paket sharp belum terpasang (npm i sharp).'); } };
const EVEN = 'scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p';

async function meta(buf) {
  let m;
  try { m = await sharp()(buf, { animated: true }).metadata(); } catch (e) { if (e.friendly) throw e; throw friendly('File stiker tidak bisa dibaca.'); }
  const pages = m.pages || 1;
  const delay = Array.isArray(m.delay) ? m.delay : [];
  const avg = delay.length ? delay.reduce((a, c) => a + (c || 0), 0) / delay.length : 0;
  return { w: m.width, h: m.pageHeight || m.height, pages, animated: pages > 1, avgDelay: avg > 0 ? avg : 100 };
}
const toPng = (buf) => sharp()(buf, { page: 0 }).png().toBuffer();
const toFlatPng = (buf) => sharp()(buf, { page: 0 }).flatten({ background: '#ffffff' }).png().toBuffer();

// WebP animasi -> MP4 tanpa suara (latar putih). ffmpeg tidak bisa dekode WebP animasi, jadi frame dari sharp dialirkan.
async function animatedToMp4(buf, mt) {
  const pages = Math.min(mt.pages, MAX_FRAMES);
  const fps = Math.min(30, Math.max(1, 1000 / mt.avgDelay));
  fs.mkdirSync(TMP, { recursive: true });
  const out = path.join(TMP, 'sc-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.mp4');
  const bin = ffmpegBin();
  if (!bin) throw friendly('ffmpeg belum terpasang. Pasang @ffmpeg-installer/ffmpeg, atau ffmpeg sistem, atau set FFMPEG_PATH.');
  const p = spawn(bin, ['-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', mt.w + 'x' + mt.h, '-framerate', fps.toFixed(3), '-i', 'pipe:0',
    '-vf', EVEN, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '24', '-movflags', '+faststart', out], { stdio: ['pipe', 'ignore', 'pipe'] });
  let err = '';
  p.stderr.on('data', (d) => { err = (err + d).slice(-3000); });
  const done = new Promise((resolve, reject) => {
    const t = setTimeout(() => { p.kill('SIGKILL'); reject(friendly('Prosesnya kelamaan, coba stiker yang lebih pendek.')); }, TIMEOUT);
    p.on('error', (e) => { clearTimeout(t); reject(e); });
    p.on('close', (code) => { clearTimeout(t); code === 0 ? resolve() : reject(new Error('ffmpeg gagal: ' + err.split('\n').filter(Boolean).slice(-2).join(' | ').slice(0, 300))); });
  });
  p.stdin.on('error', () => { /* error asli diambil dari `done` */ });
  try {
    for (let start = 0; start < pages; start += CHUNK) {
      const n = Math.min(CHUNK, pages - start);
      const { data } = await sharp()(buf, { animated: true, page: start, pages: n }).flatten({ background: '#ffffff' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      if (!p.stdin.write(data)) await new Promise((r) => p.stdin.once('drain', r));
    }
    p.stdin.end();
    await done;
    return fs.readFileSync(out);
  } catch (e) { try { p.kill('SIGKILL'); } catch { /* abaikan */ } throw e; } finally { try { fs.unlinkSync(out); } catch { /* abaikan */ } }
}
async function stickerToMp4(buf) {
  const mt = await meta(buf);
  if (!mt.animated) throw friendly('Visualnya nggak bergerak.');
  return animatedToMp4(buf, mt);
}
// visual + audio -> MP4 sepanjang audio (visual di-loop)
async function visualWithAudio(visBuf, audioBuf, sec) {
  const mt = await meta(visBuf);
  const dur = String(Math.max(1, sec || 5).toFixed(2));
  const tail = ['-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '26', '-c:a', 'aac', '-b:a', '96k', '-t', dur, '-movflags', '+faststart'];
  if (mt.animated) {
    const vmp4 = await animatedToMp4(visBuf, mt);
    return withTmp([{ buf: vmp4, ext: 'mp4' }, { buf: audioBuf, ext: 'ogg' }], ([fv, fa], fo) => [
      '-y', '-stream_loop', '-1', '-i', fv, '-i', fa, '-map', '0:v:0', '-map', '1:a:0', '-vf', EVEN, ...tail, fo,
    ], 'mp4');
  }
  const png = await toFlatPng(visBuf);
  return withTmp([{ buf: png, ext: 'png' }, { buf: audioBuf, ext: 'ogg' }], ([fi, fa], fo) => [
    '-y', '-loop', '1', '-framerate', '10', '-i', fi, '-i', fa, '-map', '0:v:0', '-map', '1:a:0', '-vf', EVEN, '-tune', 'stillimage', ...tail, fo,
  ], 'mp4');
}
async function audioToMp3(audioBuf) {
  try {
    return await withTmp([{ buf: audioBuf, ext: 'ogg' }], ([fa], fo) => ['-y', '-i', fa, '-vn', '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '44100', '-ac', '2', fo], 'mp3');
  } catch (e) {
    if (/libmp3lame|Unknown encoder/i.test(String(e.message))) throw friendly('ffmpeg di sini tidak punya encoder MP3 (libmp3lame). Set FFMPEG_PATH ke ffmpeg yang lengkap.');
    throw e;
  }
}

// ---------------- ambil stiker dari pesan yang di-reply ----------------
// -> { kind: 'normal'|'audio', vis, audio, audioSec } atau null
async function getSticker(m, needAudio) {
  const q = getQuoted(m.message);
  if (!q) return null;
  const as = await getAudioSticker(q, getQuotedId(m.message));
  if (as) {
    if (sizeOf(as.sticker.msg) > MAX_IN) throw friendly('Stikernya terlalu besar.');
    const vis = await downloadMedia(as.sticker);
    const audio = needAudio === false ? null : await downloadMedia(as.audio);
    return { kind: 'audio', vis, audio, audioSec: Number(as.audio.msg.seconds) || null };
  }
  const um = unwrap(q);
  if (um && um.stickerMessage) {
    if (sizeOf(um.stickerMessage) > MAX_IN) throw friendly('Stikernya terlalu besar.');
    return { kind: 'normal', vis: await downloadMedia({ type: 'sticker', msg: um.stickerMessage }), audio: null, audioSec: null };
  }
  return null;
}

// ---------------- command ----------------
let running = 0;
async function runCmd(sock, m, tag, fn) {
  const chat = m.key.remoteJid;
  const say = (text) => sock.sendMessage(chat, { text }, { quoted: m });
  const react = (text) => sock.sendMessage(chat, { react: { text, key: m.key } }).catch(() => {});
  if (running >= MAX_PARALLEL) return say('⏳ Lagi sibuk konversi lain, coba lagi sebentar.');
  running++;
  await react('⏳');
  try { await fn({ chat, say }); } catch (e) {
    if (!e.friendly) console.error('[' + tag + ']', e);
    await say('❌ ' + (e.friendly ? e.message : 'Gagal: ' + String(e.message).slice(0, 200)));
  } finally { running--; await react(''); }
}

const saudiotomp3 = {
  name: 'saudiotomp3', aliases: ['satomp3'],
  async execute(sock, m) {
    return runCmd(sock, m, 'saudiotomp3', async ({ chat, say }) => {
      const st = await getSticker(m);
      if (!st) return say('Reply stiker bersuaranya dulu, baru ketik *.saudiotomp3*');
      if (st.kind !== 'audio' || !st.audio) return say('Itu stiker biasa, bukan stiker bersuara.');
      await sock.sendMessage(chat, { audio: await audioToMp3(st.audio), mimetype: 'audio/mpeg' }, { quoted: m });
    });
  },
};
const saudiotomp4 = {
  name: 'saudiotomp4', aliases: ['satomp4'],
  async execute(sock, m) {
    return runCmd(sock, m, 'saudiotomp4', async ({ chat, say }) => {
      const st = await getSticker(m);
      if (!st) return say('Reply stiker bersuaranya dulu, baru ketik *.saudiotomp4*');
      if (st.kind !== 'audio' || !st.audio) return say('Itu stiker biasa, bukan stiker bersuara.');
      const mp4 = await visualWithAudio(st.vis, st.audio, audioSeconds(st.audio, st.audioSec));
      await sock.sendMessage(chat, { video: mp4, mimetype: 'video/mp4' }, { quoted: m });
    });
  },
};
const saudiotovisual = {
  name: 'saudiotovisual', aliases: ['satovisual', 'saudiovisual'],
  async execute(sock, m) {
    return runCmd(sock, m, 'saudiotovisual', async ({ chat, say }) => {
      const st = await getSticker(m, false);
      if (!st) return say('Reply stiker bersuaranya dulu, baru ketik *.saudiotovisual*');
      if (st.kind !== 'audio') return say('Itu stiker biasa, bukan stiker bersuara.');
      const mt = await meta(st.vis);
      if (mt.animated) return sock.sendMessage(chat, { video: await stickerToMp4(st.vis), mimetype: 'video/mp4' }, { quoted: m });
      await sock.sendMessage(chat, { image: await toPng(st.vis), mimetype: 'image/png' }, { quoted: m });
    });
  },
};

const COMMANDS = [saudiotomp3, saudiotomp4, saudiotovisual];
// dispatcher: true kalau `command` (tanpa titik) salah satu dari tiga command ini dan sudah dijalankan
async function handle(sock, m, command) {
  const c = String(command || '').toLowerCase().replace(/^[.!#/]/, '');
  const cmd = COMMANDS.find((x) => x.name === c || x.aliases.includes(c));
  if (!cmd) return false;
  await cmd.execute(sock, m);
  return true;
}

module.exports = { saudiotomp3, saudiotomp4, saudiotovisual, commands: COMMANDS, handle, attach, recordIncoming, setBaileys };
