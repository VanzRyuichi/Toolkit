/**
 * Feature: Group Theme & Wallpaper Changer
 * Library: @wishkeysocket/baileys (rubyy-baileys)
 * Created Mommy kyu 
 */

import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import pb from 'protobufjs/minimal.js';
import {
	proto as WAProto,
	downloadContentFromMessage,
	generateMessageIDV2,
	writeRandomPadMax16
} from 'rubyy-baileys';

const WRITER = pb.Writer || pb.default?.Writer;

const SWATCHES = Object.freeze({
	pink: 'ff69b4',
	biru: '1e90ff',
	ungu: '9b59b6',
	hitam: '121212',
	hijau: '2ecc71',
	merah: 'e74c3c',
	kuning: 'f1c40f',
	oren: 'e67e22',
	putih: 'f5f6fa'
});

const stripJid = (val) => String(val || '').replace(/[:@].*$/, '');

function scanImagePayload(root) {
	const queue = [{ node: root, hint: '' }];
	const visited = new Set();

	while (queue.length > 0) {
		const { node, hint } = queue.shift();
		if (!node || typeof node !== 'object' || visited.has(node)) continue;
		visited.add(node);

		if (node.mediaKey && (node.directPath || node.url)) {
			const mime = String(node.mimetype || '');
			if (hint === 'image' || /^image\//i.test(mime)) {
				const kind = hint || (mime && !/^image\/(jpeg|jpg|png|webp)$/i.test(mime) ? 'document' : 'image');
				return { node, kind };
			}
		}

		if (node.imageMessage) queue.push({ node: node.imageMessage, hint: 'image' });
		if (node.documentMessage && /^image\//i.test(node.documentMessage.mimetype || '')) {
			queue.push({ node: node.documentMessage, hint: 'document' });
		}

		const wrappers = [
			node.viewOnceMessage?.message,
			node.viewOnceMessageV2?.message,
			node.viewOnceMessageV2Extension?.message,
			node.ephemeralMessage?.message,
			node.documentWithCaptionMessage?.message,
			node.editedMessage?.message,
			node.msg,
			node.message,
			node.fakeObj?.message
		];

		for (const next of wrappers) {
			if (next && typeof next === 'object') {
				const nextHint = /document/i.test(node.mtype || '') ? 'document' : /image/i.test(node.mtype || '') ? 'image' : hint;
				queue.push({ node: next, hint: nextHint });
			}
		}
	}
	return null;
}

async function resolveImageBytes(client, m, urlText) {
	if (urlText) {
		const resp = await fetch(urlText);
		if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
		const ct = resp.headers.get('content-type') || '';
		if (!/^image\//i.test(ct)) throw new Error('URL bukan file gambar');
		return { bytes: Buffer.from(await resp.arrayBuffer()), label: 'Wallpaper dari URL' };
	}

	const sourceMsg = m.quoted || m;
	const hit = scanImagePayload(sourceMsg);
	if (!hit) return null;

	let bytes = null;
	if (typeof sourceMsg.download === 'function') {
		bytes = await sourceMsg.download().catch(() => null);
	}
	if (!Buffer.isBuffer(bytes) && typeof client.downloadM === 'function') {
		bytes = await client.downloadM(sourceMsg).catch(() => null);
	}
	if (!Buffer.isBuffer(bytes)) {
		const stream = await downloadContentFromMessage(hit.node, hit.kind);
		const chunks = [];
		for await (const c of stream) chunks.push(c);
		bytes = Buffer.concat(chunks);
	}

	return { bytes, label: `Wallpaper (${hit.kind})` };
}

async function prepareWallpaperAsset(client, rawBytes) {
	const key = crypto.randomBytes(32);
	const derived = Buffer.from(
		crypto.hkdfSync('sha256', key, Buffer.alloc(32), Buffer.from('WhatsApp Chat Wallpaper Keys'), 112)
	);
	const cipher = crypto.createCipheriv('aes-256-cbc', derived.subarray(16, 48), derived.subarray(0, 16));
	const body = Buffer.concat([cipher.update(rawBytes), cipher.final()]);
	const mac = crypto.createHmac('sha256', derived.subarray(48, 80)).update(Buffer.concat([derived.subarray(0, 16), body])).digest().subarray(0, 10);
	const encrypted = Buffer.concat([body, mac]);
	const shaPlain = crypto.createHash('sha256').update(rawBytes).digest();
	const shaEnc = crypto.createHash('sha256').update(encrypted).digest();

	const connInfo = (await client.refreshMediaConn?.(false).catch(() => null))
		|| (await client.refreshMediaConn?.(true).catch(() => null));

	if (connInfo?.auth) {
		const token = shaEnc.toString('base64url');
		const servers = connInfo.hosts?.length ? connInfo.hosts : [{ hostname: 'mmg.whatsapp.net' }];
		for (const srv of servers) {
			const endpoint = `https://${srv.hostname || srv}/mms/chat-wallpaper-image/${encodeURIComponent(token)}?auth=${encodeURIComponent(connInfo.auth)}&token=${encodeURIComponent(token)}`;
			try {
				const r = await fetch(endpoint, {
					method: 'POST',
					headers: { 'Content-Type': 'application/octet-stream', Origin: 'https://web.whatsapp.com' },
					body: encrypted
				});
				if (!r.ok) continue;
				const j = await r.json().catch(() => null);
				if (j?.direct_path || j?.directPath) {
					return { directPath: j.direct_path || j.directPath, mediaKey: key, fileEncSha256: shaEnc, fileSha256: shaPlain, dimLevel: 0 };
				}
			} catch {}
		}
	}

	const tmp = path.join(os.tmpdir(), `wp_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.enc`);
	try {
		fs.writeFileSync(tmp, encrypted);
		const cdn = await client.waUploadToServer(tmp, { fileEncSha256B64: shaEnc.toString('base64'), mediaType: 'image' });
		if (!cdn?.directPath) throw new Error('CDN gagal mengembalikan directPath');
		return { directPath: cdn.directPath, mediaKey: key, fileEncSha256: shaEnc, fileSha256: shaPlain, dimLevel: 0 };
	} finally {
		if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
	}
}

function buildThemeNodeBytes(spec) {
	const ProtoClass = WAProto?.Message?.ChatThemeSetting;
	if (ProtoClass?.encode) return ProtoClass.encode(ProtoClass.create(spec)).finish();

	const w = WRITER.create().uint32(8).int64(spec.settingTimestampMs);
	if (spec.clearTheme) {
		w.uint32(16).bool(true);
	} else if (spec.solidColor) {
		w.uint32(90).fork()
			.uint32(13).fixed32(spec.solidColor.backgroundLightArgb)
			.uint32(21).fixed32(spec.solidColor.backgroundDarkArgb)
			.uint32(24).bool(true)
			.ldelim();
	} else if (spec.customImage) {
		const img = spec.customImage;
		w.uint32(106).fork()
			.uint32(10).string(img.directPath)
			.uint32(18).bytes(img.mediaKey)
			.uint32(26).bytes(img.fileEncSha256)
			.uint32(34).bytes(img.fileSha256)
			.uint32(45).float(0)
			.ldelim();
	}
	return w.finish();
}

const handler = async (m, { sock, conn, text, reply, usedPrefix, command, isOwner }) => {
	const client = sock || conn || global.mainSock;
	if (!m.chat.endsWith('@g.us')) return reply('❌ Perintah ini hanya bisa digunakan di dalam grup!');

	const groupMeta = await client.groupMetadata(m.chat).catch(() => null);
	if (!groupMeta) return reply('❌ Gagal mengambil metadata grup.');

	const self = client.authState?.creds?.me || client.user || {};
	const selfIds = new Set([stripJid(self.id), stripJid(self.lid)].filter(Boolean));
	const callerId = stripJid(m.sender || m.key?.participant);

	const callerAdmin = groupMeta.participants?.some(
		(p) => (stripJid(p.id) === callerId || stripJid(p.lid) === callerId) && (p.admin === 'admin' || p.admin === 'superadmin')
	);
	const selfAdmin = groupMeta.participants?.some(
		(p) => (selfIds.has(stripJid(p.id)) || selfIds.has(stripJid(p.lid))) && (p.admin === 'admin' || p.admin === 'superadmin')
	);

	if (!callerAdmin && !isOwner) return reply('❌ Khusus Admin Grup atau Owner yang bisa mengganti tema grup!');
	if (groupMeta.restrict && !selfAdmin) return reply('❌ Jadikan bot sebagai Admin Grup dulu!');

	const arg = (text || '').trim();
	const urlMatch = arg.match(/^(https?:\/\/\S+)$/i);
	const hasMedia = Boolean(scanImagePayload(m.quoted || m));

	if (!arg && !hasMedia) {
		return reply(
			`🎨 *GANTI TEMA & WALLPAPER GRUP*\n\n` +
			`• *Warna Hex:* \`${usedPrefix}${command} #ff69b4\`\n` +
			`• *Warna Cepat:* \`${usedPrefix}${command} pink\`\n` +
			`  _(${Object.keys(SWATCHES).join(', ')})_\n` +
			`• *Wallpaper Foto:* Reply/kirim foto, dokumen gambar, atau link foto + \`${usedPrefix}${command}\`\n` +
			`• *Reset Bawaan:* \`${usedPrefix}${command} reset\``
		);
	}

	await global.react?.(client, m, 'loading').catch(() => {});

	try {
		const spec = { settingTimestampMs: Date.now() };
		const hexCode = SWATCHES[arg.toLowerCase()] || (/^#?[0-9a-f]{6}$/i.test(arg) ? arg.replace('#', '') : null);
		let summary = '';

		if (/^(reset|hapus|clear|limpar)$/i.test(arg)) {
			spec.clearTheme = true;
			summary = 'Reset ke tema bawaan';
		} else if (hexCode) {
			const argb = (0xff000000 | parseInt(hexCode, 16)) >>> 0;
			spec.solidColor = { backgroundLightArgb: argb, backgroundDarkArgb: argb, isDoodleEnabled: true };
			summary = `Warna #${hexCode.toUpperCase()}`;
		} else if (hasMedia || urlMatch) {
			const img = await resolveImageBytes(client, m, urlMatch?.[1]);
			if (!img?.bytes?.length) throw new Error('Buffer gambar kosong atau gagal diunduh');
			spec.customImage = await prepareWallpaperAsset(client, img.bytes);
			summary = img.label;
		} else {
			return reply(`Format tidak dikenali. Gunakan hex (\`#ff69b4\`), warna (\`pink\`), reply foto, atau \`${usedPrefix}${command} reset\`.`);
		}

		const envelope = WRITER.create()
			.uint32(98).fork()
			.uint32(16).int32(34)
			.uint32(242).bytes(buildThemeNodeBytes(spec))
			.ldelim()
			.finish();

		const mode = groupMeta.addressingMode || 'lid';
		const meId = mode === 'lid' && self.lid ? self.lid : self.id;
		const { ciphertext } = await client.signalRepository.encryptGroupMessage({
			group: m.chat,
			data: writeRandomPadMax16(envelope),
			meId
		});

		await client.sendNode({
			tag: 'message',
			attrs: { id: generateMessageIDV2(self.id), to: m.chat, type: 'media', addressing_mode: mode },
			content: [{ tag: 'enc', attrs: { v: '2', type: 'skmsg', mediatype: 'chat_theme' }, content: ciphertext }]
		});

		await global.react?.(client, m, 'success').catch(() => {});
		return reply(`✅ Berhasil mengubah tema grup!\n🎨 *Tema:* ${summary}`);
	} catch (err) {
		await global.react?.(client, m, 'error').catch(() => {});
		return reply(`❌ Gagal mengubah tema grup:\n${err.message}`);
	}
};

handler.help = ['settema <warna|foto|reset>'];
handler.tags = ['grup'];
handler.command = ['tema', 'settema', 'theme', 'temagc'];
handler.group = true;
handler.register = true;

export default handler;
