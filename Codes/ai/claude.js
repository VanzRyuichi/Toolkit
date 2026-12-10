/**
Name: Claude Ai
Base: claude(.ai
Saluran: https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35
Note: Menggunakan Akun Masing* Yak, Error Fix Sndri😹
*/


/**
Dikarenakan Menggunakan Akun Masing-masing Anda Harus Mengisi Data Berikut:
DEFAULT_ORG_ID
DEFAULT_CHAT_ID
DEFAULT_DEVICE_ID
DEFAULT_SESSION_KEY

# Cara Ambil DEFAULT_ORG_ID
- Masuk Ke web claude.ai Lalu Klik Tombol Kiri Atas, 
- nanti muncul banyak menu, klik profil yang ada di paling bawah  ada nama akun mu misal Vanz, 
- pilih pengaturan, klik akun, scroll cari ID Organisasi Nah disitu ada id copy aja. 
- lalu diisi seperti ini di script contoh: DEFAULT_ORG_ID = "4dba1911-a354-4tr1-9410-0fea87901481"

# Cara Ambil DEFAULT_CHAT_ID
- Akses Web claude.ai Lalu kamu kirim pesan halo ke ai, 
- stelah ai menjawab salin link , nanti seperti ini contoh: https://claude.ai/chat/9a73eb04-a6d4-41f5-959a-8fbc24526345
- ambil id nya yang berakhiran chat/ jadi chat id nya yaitu 9a73eb04-a6d4-41f5-959a-8fbc24526345
- lalu diisi seperti ini di script contoh: DEFAULT_CHAT_ID = "9a73eb04-a6d4-41f5-959a-8fbc24526345"

# Cara Ambil  DEFAULT_DEVICE_ID DAN DEFAULT_SESSION_KEY
- download browser yang support devtools ,  atau pake mises browser https://play.google.com/store/apps/details?id=site.mises.browser_stable
- masuk ke mises browser pasang extensi get-cookies.txt : https://chromewebstore.google.com/detail/get-cookiestxt-locally/cclelndahbckbenkjhflpdbgdldlbecc
- stelah berhasil di pasang akses web https://claude.ai/new, 
- klik  extensi dekat tombol search, klik Get cookies.txt, 
- nah disitu muncul ada tabel klik tombol copy aja, hasilnya seperti ini:

.claude.ai	TRUE	/	TRUE	1804510033	_fbp	fb.1.1796734033452.59699996053494410
claude.ai	FALSE	/	TRUE	1822799808	anthropic-device-id	83663bcd-a123-45b5-5572-118336a313cd
.claude.ai	TRUE	/	TRUE	1828415813	CH-prefers-color-scheme	dark
claude.ai	FALSE	/	TRUE	1812286034	g_state	{"i_l":0,"i_ll":1796734034294,"i_b":"7tBhMwBuKtywsRGgPdn0vtop3iiIR1GlhX3Bf29t2kI","i_e":{"enable_itp_optimization":24},"i_et":1796734034294}
.claude.ai	TRUE	/	TRUE	1828415813	ajs_anonymous_id	claudeai.v1.43671262-f3f9-4f1f-a4da-e73b306833d9
.claude.ai	TRUE	/	FALSE	1831294035	__ssid	428da663-2b1f-4237-0a83-285ppc8c433d
.claude.ai	TRUE	/	TRUE	1799277409	sessionKey	sk-ant-sid02-Whpp1WTZQCSBwlSO5Nzwmw-p8_mqbvIVZHizdHsiQghqNkmmAp6CCqQJiXjQBKohJ3uBfUot71BhjarY4clvy3eAs1LITPxIb8nEQeMTp56eg-y4rv-QAA
.claude.ai	TRUE	/	TRUE	1799277409	sessionKeyLC	1711114042882
.claude.ai	TRUE	/	TRUE	1799326042	routingHint	sk-ant-rh-eyJ0eXAiOiytsqdUIiwgImFsZyI6ICJFUzI1NiIsICJraWQiOiAiN0MxcWFPRnhqdWxaUjRFQnNuNk1UeUZGNWdDV2JHbFpNVDR2RklrRFFpbyJ9.eyJzdWIiOiAiNWExMzQwZjEtNjRkOS00MDI0LTgxYzItNTQ4ZWU0ZGNmMDliIiwgInYiOiAyLCAiaXNfdmVyaWZpZWQiOiB0cnVlLCAiaGFzX21lbWJlcnNoaXAiOiB0cnVlLCAib25ib2FyZGluZ19jb21wbGV0ZSI6IHRydWUsICJhZ2VfdmVyaWZpZWQiOiB0cnVlLCAicGVuZGluZ19pbnZpdGUiOiBmYWxzZSwgInBob25lX3ZlcmlmaWVkIjogZmFsc2UsICJuYW1lIjogIlRlbXBlayIsICJsb2NhbGUiOiAiaWQtSUQiLCAiZmxhZ3MiOiBbImVkZ2VfZGVmYXVsdF9yb3V0ZSJdLCAiaWF0IjogMTc5NjczNDA0MiwgImlzcyI6ICJjbGF1ZGUtYWktcm91dGluZyJ9.BNfc-gG_ievQQytdYwWAMkS80eJO1zM3O_fvGM8IXOfJBENTAKOgCGm4kwxw9c_FxnosFWmbmfb9JZ97wvxQmQ
.claude.ai	TRUE	/	TRUE	1828415813	lastActiveOrg	8058361d-b0ef-4dc6-8d26-yytt8e8000d4
claude.ai	FALSE	/	TRUE	1799212683	__Host-start-file	shell.id-ID
.claude.ai	TRUE	/	TRUE	1828415809	cai_touch	1.5.a
claude.ai	FALSE	/	TRUE	1799471813	__Host-chat-host	classic
claude.ai	FALSE	/	TRUE	1799471882	artifact-app-viewer	1
claude.ai	FALSE	/	TRUE	1799471849	__Host-small-pages	consent.installed.device.desktop.connector
claude.ai	FALSE	/	TRUE	1796923008	activitySessionId	b1721056-9333-44e0-5691-253dd3d1a6ef
claude.ai	FALSE	/	TRUE	0	ion-vk	0d5756ee-8c67-4610-b21b-d763a8cbf915
.claude.ai	TRUE	/	TRUE	0	_cfuvid	08EgeD_TzJrpoUX1YaFHRgIZAZeIyTy3tqyyyDWWvvs-1796879809.0773504-1.0.1.1-.Bwmye8nwgT4f1XPUhF8kTrmeF5poIs4iNOANwZUNVI
.claude.ai	TRUE	/	TRUE	1799277409	sessionKeyV3	sk-ant-sid02-WhNA8WTZQWZBwlSO5Nzwmw-p8_mqbvIVZHizdHsiQghqNkmmAp6CCqQJiXjQBKohJ3uBfUot71BhjarY4clvy3eAs1LITPxIb8nEQeMTp56eg-y4rv-QAA
.claude.ai	TRUE	/	TRUE	1799277409	sessionKeyV3LC	17968788889501
claude.ai	FALSE	/	TRUE	1828415926	_dd_s_v2	aid=7df0a559-a214-4a00-b86f-O5ca976c2e57&id=e9fd14d1-aca7-499a-af31-67fd76f9afb4&created=1796879814598&expire=1796880825826&c=0
.claude.ai	TRUE	/	TRUE	1828415810	cf_clearance	Ct6eq7fPscSfcmPvy7cspzIzUYYYIrfjPIXG6l7qBoXy1ITal-Q7C_3BufFDlZY9uKE4pavE2vWNTdiC7qVQFKT7U77Kd_jKiPjdMjyuyFhBirC_hOFffLOB7ma9YcqRaTM5y_ajLhQzDFW3VXgYNSCZzoO9k38xPcckYdoTOcB5StcrRHObTFJl4n1GieI39TGX8r3qfjZfjOFiJwmSdngoSgP1sNK_mTXrx9frpoc-fhozrwgFoD_f5BjXrpzYJ0Gmi-aK2T-F0ljFsca9glGn4JK_DkJ43pRj0rMF-OsgM2p0bFVyiAo1YNiTYxLhvjEY3QeX_6q9a6jYJeGrvjSk-k5I818IHuUuDs7a7ciEdaR50qVjY99a-LWD5nrwzseD-vtXwo1MI5jVOkeVq3HcKf9hf11yDHXU4AYqsZr6kxuInYNETpEswXEgGS6enqsGhXC5FmF2LoRQw6V_v82H-e0xWnc4_YqnKD9mPn2tv0US2YDDahxREtisRza18q4VZP8rTz56OBkR4m91m3V9UpBMZoGIKGYZAV6ctwhEEuBX0TE7vZH3xacz6Z5Hv-obLnJTFqBLTI0c9HiFEupDLlKw5O-VThQLhD26MLDjkJ9f2C_NKdOPp3ONPyZRMKnNi3SBDFCKZvgYusH7TYB7thb8GNFgtgsrpYsoCYgpprNudu3WFoIj8bRs1OZrjmpJohjXbSV06j55CHsAtEFKTT6vMbMNOx9seyZSclb50OrSrGwHEZPX7KaBjT-h1ghm3D-JlWmSk0r8wz8waOY0uCDNzkf6pxbuCHfTwU06rNuzXOxIdvBPcNGkN81qXl2g5tSVAzeflVHkn1De666E561ggxQXIgsuqsMme84ASmKQdJ44DScJL1ttvWjr3J5whif4D9ZPsNg
.claude.ai	TRUE	/	TRUE	1796881610	__cf_bm	ygsaD6bn7WSFmEuHMp7yJKHwoY3WfLFfzoydjjQB_84-1796879810.704405-1.0.1.1-RAnNsQJTQjaLm0.8V2J5FZEb.AqvPOYAcYdsJr_g1yswAUjshUI3THEpXp8LzizGxSFXrtdqRwFcmpZ1.V2o.rpio7aOoZAKnf04RsF.iuvXh.eEV1ODY5UNsUsWXdI2

- cari value anthropic-device-id dan sessionKey, kalau udah ketemu 2 biji nih
.claude.ai	FALSE	/	TRUE	1822799808	anthropic-device-id	83663bcd-a123-45b5-5572-118336a313cd
.claude.ai	TRUE	/	TRUE	1799277409	sessionKey	sk-ant-sid02-Whpp1WTZQCSBwlSO5Nzwmw-p8_mqbvIVZHizdHsiQghqNkmmAp6CCqQJiXjQBKohJ3uBfUot71BhjarY4clvy3eAs1LITPxIb8nEQeMTp56eg-y4rv-QAA

cukup ambil paling belakang
anthropic-device-id >	83663bcd-a123-45b5-5572-118336a313cd
sessionKey >	sk-ant-sid02-Whpp1WTZQCSBwlSO5Nzwmw-p8_mqbvIVZHizdHsiQghqNkmmAp6CCqQJiXjQBKohJ3uBfUot71BhjarY4clvy3eAs1LITPxIb8nEQeMTp56eg-y4rv-QAA

- lalu diisi seperti ini di script contoh: 
DEFAULT_DEVICE_ID = "83663bcd-a123-45b5-5572-118336a313cd"
DEFAULT_SESSION_KEY "sk-ant-sid02-Whpp1WTZQCSBwlSO5Nzwmw-p8_mqbvIVZHizdHsiQghqNkmmAp6CCqQJiXjQBKohJ3uBfUot71BhjarY4clvy3eAs1LITPxIb8nEQeMTp56eg-y4rv-QAA"
*/


const axios = require("axios");
const https = require("https");
const crypto = require("crypto");
const dns = require("dns").promises;
const net = require("net");

const MAX_BYTES = 50 * 1024 * 1024;
const HOST = "https://claude.ai";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36";
const UUID_RE =
  /[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/;
const VALID_EFFORTS = ["low", "medium", "high", "extra", "max"];

const DEFAULT_ORG_ID = "";
const DEFAULT_CHAT_ID = "";
const DEFAULT_DEVICE_ID = "";
const DEFAULT_SESSION_KEY = "";

const DEFAULT_COOKIE =
  process.env.CLAUDE_COOKIE ||
  `anthropic-device-id=${DEFAULT_DEVICE_ID}; lastActiveOrg=${DEFAULT_ORG_ID}; sessionKey=${DEFAULT_SESSION_KEY}; __Host-chat-host=classic; artifact-app-viewer=1`;

const DEFAULT_NEW_CHAT_PROMPT = "obrolan baru";
const DEFAULT_MODEL = "claude-haiku-5-5";
const DEFAULT_EFFORT = "low";

const httpsAgent = new https.Agent({ keepAlive: true });
let cachedModels = [];

function isPrivateOrBlockedIp(ip) {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split(".").map(Number);
    if (parts[0] === 0) return true;
    if (parts[0] === 10) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 0 && parts[2] === 0) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] >= 224) return true;
    return false;
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === "::" || lower === "::1") return true;
    if (lower.startsWith("fc") || lower.startsWith("fd")) return true;
    if (
      lower.startsWith("fe8") ||
      lower.startsWith("fe9") ||
      lower.startsWith("fea") ||
      lower.startsWith("feb")
    ) {
      return true;
    }
    if (lower.startsWith("ff")) return true;
    if (lower.startsWith("::ffff:")) {
      const mapped = lower.replace("::ffff:", "");
      if (net.isIP(mapped) === 4) return isPrivateOrBlockedIp(mapped);
    }
    return false;
  }
  return true;
}

async function validateTargetUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || "").trim());
  } catch {
    const err = new Error("Format URL tidak valid");
    err.statusCode = 400;
    throw err;
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    const err = new Error("Hanya protokol HTTP dan HTTPS yang diizinkan");
    err.statusCode = 400;
    throw err;
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    const err = new Error("Host URL tidak diizinkan");
    err.statusCode = 403;
    throw err;
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrBlockedIp(hostname)) {
      const err = new Error("Alamat IP tujuan tidak diizinkan");
      err.statusCode = 403;
      throw err;
    }
  } else {
    const records = await dns.lookup(hostname, { all: true }).catch(() => null);
    if (!records || !records.length || records.some((r) => isPrivateOrBlockedIp(r.address))) {
      const err = new Error("Tujuan IP dari URL tidak diizinkan");
      err.statusCode = 403;
      throw err;
    }
  }

  return parsed.toString();
}

function filterCookies(raw, orgId) {
  const DURABLE = new Set([
    "sessionKey",
    "sessionKeyLC",
    "routingHint",
    "anthropic-device-id",
    "lastActiveOrg",
    "g_state",
    "activitySessionId",
    "ion-vk",
    "CH-prefers-color-scheme",
    "__Host-chat-host",
    "artifact-app-viewer",
    "cf_clearance"
  ]);
  const jar = {};
  String(raw || "")
    .split(";")
    .forEach((part) => {
      const i = part.indexOf("=");
      if (i < 1) return;
      const k = part.slice(0, i).trim();
      const v = part.slice(i + 1).trim();
      if (DURABLE.has(k) && v) jar[k] = v;
    });
  if (!jar["anthropic-device-id"]) jar["anthropic-device-id"] = DEFAULT_DEVICE_ID;
  if (!jar.activitySessionId) jar.activitySessionId = crypto.randomUUID();
  if (!jar.lastActiveOrg && orgId) jar.lastActiveOrg = orgId;
  return jar;
}

function createClaudeSession({ cookie = DEFAULT_COOKIE, orgId = DEFAULT_ORG_ID } = {}) {
  const jar = filterCookies(cookie, orgId);
  const runtimeCookies = {};
  const anonId = `claudeai.v1.${crypto.randomUUID()}`;
  const orgBase = `/api/organizations/${encodeURIComponent(orgId)}`;

  const getCookieString = () =>
    Object.entries({ ...jar, ...runtimeCookies })
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");

  const getHeaders = (extra = {}, refPath = "/") => ({
    accept: "*/*",
    "accept-language": "id-ID,id;q=0.6",
    "anthropic-anonymous-id": anonId,
    "anthropic-client-build": "1795671821",
    "anthropic-client-capabilities":
      "mfa_sms_v1, mfa_email_v1, plugin_reach_v2, saved_notice_line_v1, greeting_timed_line_v1, tawny_sandpiper_v1, reply_cards_v1, builtin_tool_card_v1",
    "anthropic-client-platform": "web_claude_ai",
    "anthropic-client-sha": "d83bc4b46d1ea59d7f4f67e70dc019ed7a9a6446",
    "anthropic-client-version": "1.0.0",
    "anthropic-device-id": jar["anthropic-device-id"],
    cookie: getCookieString(),
    origin: HOST,
    priority: "u=1, i",
    referer: `${HOST}${refPath}`,
    "sec-ch-ua": '"Chromium";v="158", "Not.A/Brand";v="24", "Brave";v="158"',
    "sec-ch-ua-arch": '"x86"',
    "sec-ch-ua-bitness": '"64"',
    "sec-ch-ua-mobile": "?0",
    "sec-ch-ua-model": '""',
    "sec-ch-ua-platform": '"Windows"',
    "sec-fetch-dest": "empty",
    "sec-fetch-mode": "cors",
    "sec-fetch-site": "same-origin",
    "sec-gpc": "1",
    "user-agent": UA,
    "x-activity-session-id": jar.activitySessionId,
    ...extra
  });

  async function request(method, pathOrUrl, { data, headers = {}, refPath = "/", redirectCount = 0 } = {}) {
    if (redirectCount > 5) {
      const err = new Error("Terlalu banyak pengalihan URL");
      err.statusCode = 400;
      throw err;
    }

    const fullUrl = /^https?:\/\//i.test(pathOrUrl) ? pathOrUrl : `${HOST}${pathOrUrl}`;
    const safeUrl = await validateTargetUrl(fullUrl);
    const startTime = Date.now();

    const res = await axios({
      method,
      url: safeUrl,
      data,
      headers: getHeaders(headers, refPath),
      httpsAgent,
      proxy: false,
      responseType: "arraybuffer",
      maxContentLength: MAX_BYTES,
      maxBodyLength: MAX_BYTES,
      maxRedirects: 0,
      validateStatus: (status) => status >= 100 && status < 600
    });

    const sc = res.headers["set-cookie"];
    if (Array.isArray(sc)) {
      sc.forEach((c) => {
        const first = String(c).split(";")[0];
        const i = first.indexOf("=");
        if (i > 0) {
          const k = first.slice(0, i).trim();
          const v = first.slice(i + 1).trim();
          if (k && v) runtimeCookies[k] = v;
        }
      });
    }

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers?.location;
      if (!loc) return { status: res.status, buf: Buffer.alloc(0), headers: res.headers, ttfbMs: Date.now() - startTime };
      const nextUrl = new URL(loc, safeUrl).toString();
      return request(method, nextUrl, { data, headers, refPath, redirectCount: redirectCount + 1 });
    }

    const ttfbMs = Date.now() - startTime;
    const buf = Buffer.from(res.data || []);
    if (buf.length > MAX_BYTES) {
      const err = new Error("Ukuran respons melebihi batas maksimum 50 MB");
      err.statusCode = 413;
      throw err;
    }

    if (res.status === 429) {
      const err = new Error("Limit penggunaan Claude tercapai, coba lagi beberapa saat");
      err.statusCode = 429;
      throw err;
    }
    if (res.status === 401 || res.status === 403) {
      const err = new Error("Akses ditolak oleh Claude (cookie/sessionKey kedaluwarsa atau dibatasi)");
      err.statusCode = res.status;
      throw err;
    }
    if (res.status < 200 || res.status >= 300) {
      let detailMsg = "Permintaan ke Claude AI gagal diproses";
      try {
        const parsedErr = JSON.parse(buf.toString("utf8"));
        detailMsg = parsedErr?.error?.message || parsedErr?.message || detailMsg;
      } catch {}
      const err = new Error(detailMsg);
      err.statusCode = res.status >= 400 && res.status < 500 ? res.status : 502;
      throw err;
    }

    return { status: res.status, buf, headers: res.headers, ttfbMs };
  }

  return { orgId, orgBase, request };
}

function extractChatId(raw) {
  const s = String(raw || "").trim();
  const m = s.match(/claude\.ai\/chat\/([0-9a-fA-F-]{36})/i) || s.match(UUID_RE);
  return m ? m[1] || m[0] : "";
}

function cleanModelDisplayId(modelId) {
  return String(modelId || "")
    .replace(/-\d{8}(?:-claude-ai)?$/i, "")
    .replace(/-claude-ai$/i, "");
}

function buildModelAliases(models) {
  const parsed = (models || []).map((m) => {
    const cleanId = cleanModelDisplayId(m.model);
    const idLow = cleanId.toLowerCase();
    const nmLow = String(m.name || "").toLowerCase();
    const famMatch =
      idLow.match(/\b(haiku|sonnet|opus|fable)\b/) ||
      nmLow.match(/\b(haiku|sonnet|opus|fable)\b/);
    const family = famMatch ? famMatch[1] : "";
    const verMatch = nmLow.match(/(\d+(?:\.\d+)?)/) || idLow.match(/(\d+(?:-\d+)?)/);
    const verDot = verMatch ? verMatch[1].replace(/-/g, ".") : "";
    const verCompact = verDot.replace(/\./g, "");
    return { ...m, cleanId, family, verDot, verCompact };
  });

  const famCount = {};
  parsed.forEach((m) => {
    if (m.family) famCount[m.family] = (famCount[m.family] || 0) + 1;
  });

  return parsed.map((m) => {
    const aliases = new Set([String(m.model || "").toLowerCase(), m.cleanId.toLowerCase()]);
    if (m.family && m.verDot) {
      aliases.add(`${m.family} ${m.verDot}`);
      aliases.add(`${m.family}${m.verDot}`);
      aliases.add(`${m.family}${m.verCompact}`);
      aliases.add(`${m.family}-${m.verDot.replace(/\./g, "-")}`);
    }
    if (m.family && famCount[m.family] === 1) aliases.add(m.family);
    return {
      model: m.model,
      name: m.name || m.cleanId,
      cleanId: m.cleanId,
      inactive: Boolean(m.inactive),
      aliases: [...aliases].sort((a, b) => b.length - a.length)
    };
  });
}

function resolveModelName(inputModel, modelsList) {
  const clean = String(inputModel || "").trim().toLowerCase();
  if (!clean) return DEFAULT_MODEL;
  const entries = buildModelAliases(modelsList || cachedModels);
  for (const entry of entries) {
    if (entry.aliases.includes(clean)) return entry.model;
  }
  return String(inputModel).trim();
}

function extractOutputFiles(rawSources, orgBase, convId) {
  const found = new Map();
  const combined = rawSources.filter(Boolean).join("\n");

  for (const m of combined.matchAll(
    /(?:https?:\/\/claude\.ai)?(\/api\/organizations\/[^"'\s<>)]+\/wiggle\/download-file\?path=[^"'\s<>)]+)/gi
  )) {
    const rel = m[1];
    const decodedPath = decodeURIComponent((rel.split("path=")[1] || "").split("&")[0]);
    const fileName = decodedPath.includes("/outputs/")
      ? decodedPath.split("/outputs/").pop()
      : decodedPath.split("/").pop();
    if (fileName && !found.has(fileName)) {
      found.set(fileName, { fileName, downloadUrl: `${HOST}${rel}` });
    }
  }

  for (const m of combined.matchAll(/(\/mnt\/user-data\/outputs\/[a-zA-Z0-9._\-/]+)/g)) {
    const rawPath = m[1].replace(/[.,;:'")\]}]+$/, "");
    const fileName = rawPath.split("/outputs/").pop();
    if (fileName && !found.has(fileName)) {
      found.set(fileName, {
        fileName,
        downloadUrl: `${HOST}${orgBase}/conversations/${encodeURIComponent(convId)}/wiggle/download-file?path=${encodeURIComponent(rawPath)}`
      });
    }
  }

  return Array.from(found.values());
}

async function fetchModelsList(session) {
  const url =
    `/edge-api/bootstrap/${encodeURIComponent(session.orgId)}/app_start?statsig_hashing_algorithm=djb2&growthbook_format=sdk&include_system_prompts=false` +
    `&model_selector_texts=safeguard_fallback_notices:cowork&model_selector_texts=safeguard_fallback_notices:ccd` +
    `&model_selector_texts=safeguard_fallback_notices:ccr&model_selector_texts=safeguard_fallback_notices:code` +
    `&model_selector_texts=safeguard_fallback_notices:code_projects_coordinator&model_selector_texts=safeguard_fallback_notices:code_projects_threads`;

  const res = await session.request("GET", url, {
    headers: {
      "content-type": "application/json",
      "accept-language": "en-US, id-ID;q=0.9",
      "x-app-locale": "en-US"
    },
    refPath: "/new"
  });

  const parsed = JSON.parse(res.buf.toString("utf8"));
  const orgs = parsed?.account?.memberships || [];
  const targetOrg = orgs.find((m) => m?.organization?.uuid === session.orgId) || orgs[0];
  const live = targetOrg?.organization?.claude_ai_bootstrap_models_config;

  if (!Array.isArray(live) || !live.length) {
    const err = new Error("Daftar model kosong dari endpoint bootstrap Claude");
    err.statusCode = 502;
    throw err;
  }

  cachedModels = live;
  return {
    data: buildModelAliases(live),
    ttfbMs: res.ttfbMs
  };
}

async function fetchConversations(session, limit = 30) {
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 30));
  const res = await session.request(
    "GET",
    `${session.orgBase}/chat_conversations_v2?limit=${safeLimit}&offset=0&archived=false&light_settings=true&consistency=eventual`,
    {
      headers: { "content-type": "application/json", "cache-control": "no-cache" },
      refPath: "/new"
    }
  );
  const parsed = JSON.parse(res.buf.toString("utf8"));
  const list = Array.isArray(parsed?.data) ? parsed.data : Array.isArray(parsed) ? parsed : [];
  return {
    data: list.map((c) => ({
      uuid: c.uuid,
      name: c.name || "Tanpa Judul",
      model: cleanModelDisplayId(c.model || DEFAULT_MODEL),
      is_starred: Boolean(c.is_starred),
      created_at: c.created_at || null,
      updated_at: c.updated_at || null,
      url: `${HOST}/chat/${c.uuid}`
    })),
    ttfbMs: res.ttfbMs
  };
}

async function fetchConversationDetail(session, convId) {
  const res = await session.request(
    "GET",
    `${session.orgBase}/chat_conversations/${encodeURIComponent(convId)}?tree=True&rendering_mode=messages&render_all_tools=true&include_inline_comparison=true&renders_source_card=true&consistency=eventual`,
    {
      headers: { "content-type": "application/json" },
      refPath: `/chat/${convId}`
    }
  );
  return {
    data: JSON.parse(res.buf.toString("utf8")) || {},
    ttfbMs: res.ttfbMs
  };
}

async function syncConversationMode(session, convId, detail, { model, effort, thinkingMode, enableThinking }) {
  const currentModel = detail?.model || "";
  const currentSettings = detail?.settings || {};
  const currentEffort = currentSettings.effort_level || "";
  const currentThinking = currentSettings.thinking_mode || "";

  if (currentModel === model && currentEffort === effort && currentThinking === thinkingMode) {
    return 0;
  }

  const mergedSettings = {
    ...currentSettings,
    effort_level: effort,
    thinking_mode: thinkingMode,
    paprika_mode: enableThinking ? "auto" : null
  };

  try {
    const r = await session.request(
      "PUT",
      `${session.orgBase}/chat_conversations/${encodeURIComponent(convId)}?rendering_mode=raw`,
      {
        data: { model, settings: mergedSettings },
        headers: { "content-type": "application/json" },
        refPath: `/chat/${convId}`
      }
    );
    return r.ttfbMs || 0;
  } catch {
    try {
      const r2 = await session.request(
        "PUT",
        `${session.orgBase}/chat_conversations/${encodeURIComponent(convId)}`,
        {
          data: { model, settings: { ...currentSettings, effort_level: effort } },
          headers: { "content-type": "application/json" },
          refPath: `/chat/${convId}`
        }
      );
      return r2.ttfbMs || 0;
    } catch {
      return 0;
    }
  }
}

async function uploadRemoteFileToClaude(session, convId, fileUrl) {
  const safeUrl = await validateTargetUrl(fileUrl);
  const startTime = Date.now();
  const dl = await axios.get(safeUrl, {
    responseType: "arraybuffer",
    maxContentLength: MAX_BYTES,
    maxBodyLength: MAX_BYTES,
    maxRedirects: 5,
    validateStatus: (status) => status >= 100 && status < 600
  });
  const dlTtfb = Date.now() - startTime;

  if (dl.status < 200 || dl.status >= 300) {
    const err = new Error("Gagal mengunduh file lampiran dari URL yang diberikan");
    err.statusCode = 400;
    throw err;
  }

  const buffer = Buffer.from(dl.data || []);
  if (!buffer.length || buffer.length > MAX_BYTES) {
    const err = new Error("Ukuran file lampiran tidak valid atau melebihi 50 MB");
    err.statusCode = 400;
    throw err;
  }

  const parsedUrl = new URL(safeUrl);
  const fileName = decodeURIComponent(parsedUrl.pathname.split("/").pop() || `file_${Date.now()}.bin`);
  const mimeType = String(dl.headers["content-type"] || "application/octet-stream").split(";")[0].trim();

  const boundary = `----WebKitFormBoundary${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const head = Buffer.from(
    `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="file"; filename="${fileName.replace(/"/g, "_")}"\r\n` +
      `Content-Type: ${mimeType}\r\n\r\n`,
    "utf8"
  );
  const body = Buffer.concat([head, buffer, Buffer.from(`\r\n--${boundary}--\r\n`, "utf8")]);

  const up = await session.request(
    "POST",
    `${session.orgBase}/conversations/${encodeURIComponent(convId)}/wiggle/upload-file`,
    {
      data: body,
      headers: {
        "content-type": `multipart/form-data; boundary=${boundary}`,
        "content-length": String(body.length)
      },
      refPath: `/chat/${convId}`
    }
  );

  const upJson = JSON.parse(up.buf.toString("utf8"));
  const fileUuid = upJson?.file_uuid || upJson?.uuid;
  if (!fileUuid) {
    const err = new Error("Gagal mengunggah file lampiran ke Claude");
    err.statusCode = 502;
    throw err;
  }

  return { fileUuid, ttfbMs: dlTtfb + (up.ttfbMs || 0) };
}

async function sendClaudeCompletion(
  session,
  promptText,
  {
    convId = DEFAULT_CHAT_ID,
    isNewChat = false,
    fileUrl = "",
    model = DEFAULT_MODEL,
    effort = DEFAULT_EFFORT,
    enableThinking = false
  } = {}
) {
  let totalTtfbMs = 0;
  const thinkingMode = enableThinking ? "auto" : "off";
  let parentUuid = "00000000-0000-4000-8000-000000000000";

  if (!isNewChat) {
    const det = await fetchConversationDetail(session, convId);
    totalTtfbMs += det.ttfbMs || 0;
    parentUuid = det.data?.current_leaf_message_uuid || parentUuid;
    totalTtfbMs += await syncConversationMode(session, convId, det.data, {
      model,
      effort,
      thinkingMode,
      enableThinking
    });
  }

  const fileUuids = [];
  if (fileUrl) {
    const uploaded = await uploadRemoteFileToClaude(session, convId, fileUrl);
    fileUuids.push(uploaded.fileUuid);
    totalTtfbMs += uploaded.ttfbMs || 0;
  }

  const humanUuid = crypto.randomUUID();
  const assistantUuid = crypto.randomUUID();

  const payload = {
    prompt: promptText,
    ...(isNewChat ? {} : { parent_message_uuid: parentUuid }),
    timezone: "Asia/Makassar",
    locale: "en-US",
    model,
    effort,
    thinking_mode: thinkingMode,
    turn_message_uuids: {
      human_message_uuid: humanUuid,
      assistant_message_uuid: assistantUuid
    },
    attachments: [],
    files: fileUuids,
    sync_sources: [],
    completion_request_id: crypto.randomUUID(),
    rendering_mode: "messages",
    ...(isNewChat
      ? {
          create_conversation_params: {
            name: "",
            model,
            include_conversation_preferences: true,
            paprika_mode: enableThinking ? "auto" : null,
            compass_mode: null,
            tool_search_mode: "auto",
            is_temporary: false,
            enabled_imagine: true
          }
        }
      : {}),
    tools: [
      { type: "web_search_v0", name: "web_search" },
      { type: "artifacts_v0", name: "artifacts" },
      { type: "repl_v0", name: "repl" }
    ]
  };

  const res = await session.request(
    "POST",
    `${session.orgBase}/chat_conversations/${encodeURIComponent(convId)}/completion`,
    {
      data: payload,
      headers: {
        accept: "text/event-stream",
        "content-type": "application/json"
      },
      refPath: isNewChat ? "/new" : `/chat/${convId}`
    }
  );
  totalTtfbMs += res.ttfbMs || 0;

  const rawStream = res.buf.toString("utf8");
  let textAcc = "";
  for (const line of rawStream.split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const jsonStr = line.slice(5).trim();
    if (!jsonStr.startsWith("{")) continue;
    try {
      const ev = JSON.parse(jsonStr);
      if (ev.type === "error") {
        const err = new Error(ev.error?.message || "Claude mengembalikan error pada stream");
        err.statusCode = 502;
        throw err;
      }
      if (
        ev.type === "content_block_delta" &&
        ev.delta?.type === "text_delta" &&
        typeof ev.delta.text === "string"
      ) {
        textAcc += ev.delta.text;
      }
    } catch (e) {
      if (e.statusCode) throw e;
    }
  }

  let generatedTitle = "";
  if (isNewChat) {
    try {
      const titleRes = await session.request(
        "POST",
        `${session.orgBase}/chat_conversations/${encodeURIComponent(convId)}/title`,
        {
          data: { message_content: promptText, recent_titles: [] },
          headers: { "content-type": "application/json" },
          refPath: `/chat/${convId}`
        }
      );
      totalTtfbMs += titleRes.ttfbMs || 0;
      generatedTitle = JSON.parse(titleRes.buf.toString("utf8"))?.title || promptText;
    } catch {
      generatedTitle = promptText;
    }
  }

  let detailStr = "";
  let detailName = "";
  try {
    const detAfter = await fetchConversationDetail(session, convId);
    totalTtfbMs += detAfter.ttfbMs || 0;
    detailName = detAfter.data?.name || "";
    if (isNewChat) {
      totalTtfbMs += await syncConversationMode(session, convId, detAfter.data, {
        model,
        effort,
        thinkingMode,
        enableThinking
      });
    }
    if (detAfter.data?.chat_messages?.length) {
      const targetMsg = detAfter.data.chat_messages.find(
        (m) =>
          m.sender === "assistant" &&
          (m.uuid === assistantUuid || m.parent_message_uuid === humanUuid)
      );
      if (targetMsg) {
        detailStr = JSON.stringify(targetMsg);
        if (!textAcc.trim() && Array.isArray(targetMsg.content)) {
          textAcc = targetMsg.content
            .filter((b) => b.type === "text" && b.text)
            .map((b) => b.text)
            .join("\n");
        }
      }
    }
  } catch {}

  const outputFiles = extractOutputFiles([rawStream, detailStr], session.orgBase, convId);

  if (!textAcc.trim() && !outputFiles.length) {
    const err = new Error("Tidak ada respons yang diterima dari Claude");
    err.statusCode = 502;
    throw err;
  }

  return {
    data: {
      chat_id: convId,
      url: `${HOST}/chat/${convId}`,
      title: generatedTitle || detailName || "",
      model: cleanModelDisplayId(model),
      effort,
      thinking: enableThinking,
      reply: textAcc.trim(),
      output_files: outputFiles
    },
    ttfbMs: totalTtfbMs
  };
}

function getSessionFromReq(req) {
  const orgId = String(req.query?.org_id || DEFAULT_ORG_ID).trim();
  const cookie = String(req.query?.cookie || DEFAULT_COOKIE).trim();
  return createClaudeSession({ cookie, orgId });
}

function sendError(res, label, err, fallbackMsg) {
  console.error(`[${label}]`, err.message);
  const statusCode =
    err.statusCode && Number.isInteger(err.statusCode) && err.statusCode >= 400 && err.statusCode < 600
      ? err.statusCode
      : 500;
  return res.status(statusCode).json({
    status: false,
    creator: "Vanzz Ryuichi",
    error: statusCode < 500 && err.message ? err.message : fallbackMsg
  });
}

module.exports = function (app) {
  app.get("/api/claude/ai/v2", async (req, res) => {
    try {
      const prompt = String(
        req.query?.prompt || req.query?.q || req.query?.ask || req.query?.text || ""
      ).trim();
      const fileUrl = String(req.query?.file_url || req.query?.url || "").trim();

      if (!prompt && !fileUrl) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'prompt' wajib diisi"
        });
      }

      const session = getSessionFromReq(req);
      const isNewChat = ["1", "true", "yes"].includes(
        String(req.query?.new || "").trim().toLowerCase()
      );
      const rawChatId = String(req.query?.chat_id || req.query?.cid || "").trim();
      const convId = isNewChat
        ? crypto.randomUUID()
        : extractChatId(rawChatId) || DEFAULT_CHAT_ID;

      const rawModel = String(req.query?.model || "").trim();
      if (rawModel && !cachedModels.length) {
        await fetchModelsList(session).catch(() => {});
      }
      const model = rawModel ? resolveModelName(rawModel, cachedModels) : DEFAULT_MODEL;

      const rawEffort = String(req.query?.effort || "").trim().toLowerCase();
      const effort = VALID_EFFORTS.includes(rawEffort)
        ? rawEffort
        : rawModel
          ? "medium"
          : DEFAULT_EFFORT;

      const enableThinking = ["1", "true", "yes"].includes(
        String(req.query?.thinking || "").trim().toLowerCase()
      );

      const { data } = await sendClaudeCompletion(
        session,
        prompt || "Analisis lampiran ini secara detail.",
        { convId, isNewChat, fileUrl, model, effort, enableThinking }
      );

      return res.json({ status: true, creator: "Vanzz Ryuichi", result: data });
    } catch (err) {
      return sendError(res, "/api/claude/ai", err, "Terjadi kesalahan saat memproses permintaan ke Claude AI");
    }
  });

  app.get("/api/claude/models", async (req, res) => {
    try {
      const session = getSessionFromReq(req);
      const { data } = await fetchModelsList(session);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result: { total: data.length, models: data }
      });
    } catch (err) {
      return sendError(res, "/api/claude/models", err, "Terjadi kesalahan saat mengambil daftar model Claude");
    }
  });

  app.get("/api/claude/chats", async (req, res) => {
    try {
      const session = getSessionFromReq(req);
      const limit = req.query?.limit !== undefined ? Number(req.query.limit) : 30;
      const { data } = await fetchConversations(session, limit);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result: { total: data.length, chats: data }
      });
    } catch (err) {
      return sendError(res, "/api/claude/chats", err, "Terjadi kesalahan saat mengambil daftar obrolan Claude");
    }
  });

  app.get("/api/claude/new", async (req, res) => {
    try {
      const session = getSessionFromReq(req);
      const prompt =
        String(req.query?.prompt || req.query?.q || "").trim() || DEFAULT_NEW_CHAT_PROMPT;
      const newId = crypto.randomUUID();
      const { data } = await sendClaudeCompletion(session, prompt, {
        convId: newId,
        isNewChat: true
      });
      return res.json({ status: true, creator: "Vanzz Ryuichi", result: data });
    } catch (err) {
      return sendError(res, "/api/claude/new", err, "Terjadi kesalahan saat membuat obrolan baru Claude");
    }
  });

  app.get("/api/claude/rename", async (req, res) => {
    try {
      const session = getSessionFromReq(req);
      const newName = String(req.query?.name || req.query?.title || "").trim();
      if (!newName) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'name' wajib diisi"
        });
      }
      const targetId = extractChatId(req.query?.chat_id || req.query?.id) || DEFAULT_CHAT_ID;
      await session.request("PUT", `${session.orgBase}/chat_conversations/${encodeURIComponent(targetId)}`, {
        data: { name: newName },
        headers: { "content-type": "application/json" },
        refPath: "/chats"
      });
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result: { chat_id: targetId, name: newName }
      });
    } catch (err) {
      return sendError(res, "/api/claude/rename", err, "Terjadi kesalahan saat mengganti nama obrolan Claude");
    }
  });

  app.get("/api/claude/pin", async (req, res) => {
    try {
      const session = getSessionFromReq(req);
      const targetId = extractChatId(req.query?.chat_id || req.query?.id) || DEFAULT_CHAT_ID;
      const unpin = ["0", "false", "unpin", "off"].includes(
        String(req.query?.starred ?? req.query?.pin ?? "true").trim().toLowerCase()
      );
      await session.request(
        "PUT",
        `${session.orgBase}/chat_conversations/${encodeURIComponent(targetId)}?rendering_mode=raw`,
        {
          data: { is_starred: !unpin },
          headers: { "content-type": "application/json" },
          refPath: "/chats"
        }
      );
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result: { chat_id: targetId, is_starred: !unpin }
      });
    } catch (err) {
      return sendError(res, "/api/claude/pin", err, "Terjadi kesalahan saat mengubah status pin obrolan Claude");
    }
  });

  app.get("/api/claude/delete", async (req, res) => {
    try {
      const session = getSessionFromReq(req);
      const targetId = extractChatId(req.query?.chat_id || req.query?.id || "");
      if (!targetId) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'chat_id' wajib diisi"
        });
      }
      const detail = await fetchConversationDetail(session, targetId)
        .then((r) => r.data)
        .catch(() => ({ uuid: targetId }));
      await session.request(
        "DELETE",
        `${session.orgBase}/chat_conversations/${encodeURIComponent(targetId)}`,
        {
          data: detail,
          headers: { "content-type": "application/json" },
          refPath: "/chats"
        }
      );
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result: { chat_id: targetId, deleted: true }
      });
    } catch (err) {
      return sendError(res, "/api/claude/delete", err, "Terjadi kesalahan saat menghapus obrolan Claude");
    }
  });
};

/**
Example:
https://apiz.vsunsee.qzz.io/api/claude/ai/v2?prompt=Jelaskan+REST+API+secara+singkat
*/
