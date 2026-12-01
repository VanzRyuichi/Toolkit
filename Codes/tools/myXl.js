/**
Nama: myXL 
Sumber: https://github.com/ayashiiiyo/
Base : https://play.google.com/store/apps/details?id=com.apps.MyXL
Note: Add Save Session Menggunakan Updtash Redis, Pake Token Mu Sndri, Belom Tes Error Fix Sndri😹
*/

const crypto = require("node:crypto");
const dns = require("dns").promises;
const net = require("net");
const { Redis } = require("@upstash/redis");

const UPSTASH_REDIS_REST_URL = "";
const UPSTASH_REDIS_REST_TOKEN = "";

const REDIS_PREFIX = "myxlsesi";
const SESSION_TTL_SECONDS = 60 * 60 * 24;
const OTP_STATE_TTL_SECONDS = 60 * 10;

const MAX_BYTES = 50 * 1024 * 1024;
const BASE_API = "https://api.myxl.xlaxiata.co.id";
const BASE_CIAM = "https://gede.ciam.xlaxiata.co.id";
const BASIC_AUTH = "OWZjOTdlZDEtNmEzMC00OGQ1LTk1MTYtNjBjNTNjZTNhMTM1OllEV21GNExKajlYSUt3UW56eTJlMmxiMHRKUWIyOW8z";
const AX_FP_KEY = "18b4d589826af50241177961590e6693";
const API_KEY = "vT8tINqHaOxXbGE7eOWAhA==";
const XDATA_KEY = "5dccbf08920a5527b99e222789c34bb7";
const AX_API_SIG_KEY = "18b4d589826af50241177961590e6693";
const X_API_BASE_SECRET = "mU1Y4n1vBjf3M7tMnRkFU08mVyUJHed8B5En3EAniu1mXLixeuASmBmKnkyzVziOye7rG5nIekMdthensbQMcOJ6SLnrkGyfXALD7mrBC6vuWv6G01pmD3XlU5rT7Tzx";
const PAYMENT_SIGN_SALT = "ae-hei_9Tee6he+Ik3Gais5=";
const UA = "myXL / 8.9.0(1202); com.android.vending; (oppo; CPH2737; SDK 33; Android 13)";
const APP_VERSION = "9.6.0";
const LANG = "en";

let redisClient = null;
function getRedisClient() {
  if (redisClient) return redisClient;
  const url = UPSTASH_REDIS_REST_URL || process.env.UPSTASH_REDIS_REST_URL || "";
  const token = UPSTASH_REDIS_REST_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
  if (!url || !token) return null;
  redisClient = new Redis({ url, token });
  return redisClient;
}

function redisKey(suffix) {
  return `${REDIS_PREFIX}:${suffix}`;
}

async function saveOtpState(msisdn, state) {
  const client = getRedisClient();
  if (!client) return;
  await client.set(redisKey(`otp:${msisdn}`), JSON.stringify(state), { ex: OTP_STATE_TTL_SECONDS });
}

async function getOtpState(msisdn) {
  const client = getRedisClient();
  if (!client) return null;
  const raw = await client.get(redisKey(`otp:${msisdn}`));
  if (!raw) return null;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  return typeof raw === "object" ? raw : null;
}

async function deleteOtpState(msisdn) {
  const client = getRedisClient();
  if (!client) return;
  await client.del(redisKey(`otp:${msisdn}`));
}

async function saveSession(sessionId, sessionData) {
  const client = getRedisClient();
  if (!client) return;
  const payload = JSON.stringify({ ...sessionData, sessionId });
  await client.set(redisKey(`session:${sessionId}`), payload, { ex: SESSION_TTL_SECONDS });
  if (sessionData?.msisdn) {
    await client.set(redisKey(`msisdn:${sessionData.msisdn}`), sessionId, { ex: SESSION_TTL_SECONDS });
  }
}

async function loadSession({ sessionId, msisdn }) {
  const client = getRedisClient();
  if (!client) return null;

  let targetId = sessionId ? String(sessionId).trim() : "";
  if (!targetId && msisdn) {
    const mapped = await client.get(redisKey(`msisdn:${String(msisdn).trim()}`));
    if (mapped) targetId = String(mapped).trim();
  }
  if (!targetId) return null;

  const raw = await client.get(redisKey(`session:${targetId}`));
  if (!raw) return null;

  let parsed = null;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
  } else if (typeof raw === "object") {
    parsed = raw;
  }

  if (!parsed || !parsed.accessToken || !parsed.idToken) return null;
  return { sessionId: targetId, ...parsed };
}

class MyXLError extends Error {
  constructor(message, { code = "MYXL_ERROR", status = null, details = null } = {}) {
    super(message);
    this.name = "MyXLError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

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
    parsed = new URL(rawUrl);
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

async function fetchBoundedJson(rawUrl, init = {}) {
  const safeUrl = await validateTargetUrl(rawUrl);
  const startTime = Date.now();
  const res = await fetch(safeUrl, {
    ...init,
    redirect: "manual"
  });

  if (res.status >= 300 && res.status < 400) {
    const location = res.headers.get("location");
    if (location) {
      const nextUrl = new URL(location, safeUrl).toString();
      return fetchBoundedJson(nextUrl, init);
    }
  }

  const ttfbMs = Date.now() - startTime;
  const arrayBuffer = await res.arrayBuffer();
  const buf = Buffer.from(arrayBuffer);
  if (buf.length > MAX_BYTES) {
    const err = new Error("Ukuran respons melebihi batas maksimum 50 MB");
    err.statusCode = 413;
    throw err;
  }

  let json = null;
  try {
    json = JSON.parse(buf.toString("utf8"));
  } catch {
    json = null;
  }

  return { res, json, buf, ttfbMs };
}

const sha256hex = (s) => crypto.createHash("sha256").update(s).digest("hex");
const md5hex = (s) => crypto.createHash("md5").update(s).digest("hex");
const ivFor = (xtime) => Buffer.from(sha256hex(String(xtime)).slice(0, 16), "ascii");

function encryptXdata(plaintext, xtime) {
  const c = crypto.createCipheriv("aes-256-cbc", XDATA_KEY, ivFor(xtime));
  const b = Buffer.concat([c.update(Buffer.from(plaintext, "utf8")), c.final()]).toString("base64url");
  return b + "=".repeat((4 - (b.length % 4)) % 4);
}

function decryptXdata(xdata, xtime) {
  const d = crypto.createDecipheriv("aes-256-cbc", XDATA_KEY, ivFor(xtime));
  return Buffer.concat([
    d.update(Buffer.from(String(xdata).replace(/-/g, "+").replace(/_/g, "/"), "base64")),
    d.final()
  ]).toString("utf8");
}

function javaLikeTimestamp(d = new Date(Date.now() + 7 * 3600 * 1000)) {
  const p = (n, w = 2) => String(n).padStart(w, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}.${p(d.getUTCMilliseconds(), 3).slice(0, 2)}+07:00`;
}

const pad = (n, w = 2) => String(n).padStart(w, "0");
const gmt7 = () => new Date(Date.now() + 7 * 3600 * 1000);
const tsGmt7Of = (d) =>
  `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}.${pad(d.getUTCMilliseconds(), 3)}+0700`;
const tsGmt7 = () => tsGmt7Of(gmt7());

function makeDevice(msisdn = "6281398370564") {
  const dev = {
    manufacturer: `samsung${1000 + Math.floor(Math.random() * 9000)}`,
    model: `SM-N93${1000 + Math.floor(Math.random() * 9000)}`,
    lang: "en",
    resolution: "720x1540",
    tz: "GMT07:00",
    ip: "192.169.69.69",
    fontScale: "1.0",
    android: "13",
    msisdn
  };
  const plain = `${dev.manufacturer}|${dev.model}|${dev.lang}|${dev.resolution}|${dev.tz}|${dev.ip}|${dev.fontScale}|Android ${dev.android}|${dev.msisdn}`;
  const iv = Buffer.alloc(16);
  const c = crypto.createCipheriv("aes-256-cbc", AX_FP_KEY, iv);
  const fp = Buffer.concat([c.update(Buffer.from(plain, "utf8")), c.final()]).toString("base64");
  return { fp, deviceId: md5hex(fp) };
}

function makeAxApiSignature(tsForSign, contact, code, contactType) {
  const preimage = `${tsForSign}password${contactType}${contact}${code}openid`;
  return crypto.createHmac("sha256", AX_API_SIG_KEY).update(preimage, "utf8").digest("base64");
}

function xSignature(idToken, method, path, sigTimeSec) {
  const key = `${X_API_BASE_SECRET};${idToken};${method};${path};${sigTimeSec}`;
  const msg = `${idToken};${sigTimeSec};`;
  return crypto.createHmac("sha512", key).update(msg, "utf8").digest("hex");
}

function paymentSignature(accessToken, sigTimeSec, paymentTargets, tokenPayment, paymentMethod, paymentFor, path) {
  const key = `${X_API_BASE_SECRET};${sigTimeSec}#${PAYMENT_SIGN_SALT};POST;${path};${sigTimeSec}`;
  const msg = `${accessToken};${tokenPayment};${sigTimeSec};${paymentFor};${paymentMethod};${paymentTargets};`;
  return crypto.createHmac("sha512", key).update(msg, "utf8").digest("hex");
}

async function requestOtp(msisdn, device) {
  const dev = device || makeDevice(msisdn);
  const url = `${BASE_CIAM}/realms/xl-ciam/auth/otp?contact=${encodeURIComponent(msisdn)}&contactType=SMS&alternateContact=false`;
  const headers = {
    "Accept-Encoding": "gzip, deflate, br",
    "Ax-Device-Id": dev.deviceId,
    "Ax-Fingerprint": dev.fp,
    "Ax-Request-At": javaLikeTimestamp(),
    "Ax-Request-Device": "samsung",
    "Ax-Request-Device-Model": "SM-N935F",
    "Ax-Request-Id": crypto.randomUUID(),
    "Ax-Substype": "PREPAID",
    "Content-Type": "application/json",
    Authorization: `Basic ${BASIC_AUTH}`,
    "User-Agent": UA
  };

  let fetched;
  try {
    fetched = await fetchBoundedJson(url, { headers });
  } catch (e) {
    if (e.statusCode) throw e;
    throw new MyXLError("Gagal menghubungi layanan OTP", { code: "NETWORK_ERROR", details: e.message });
  }

  const body = fetched.json || {};
  if (!fetched.res.ok || !body.subscriber_id) {
    throw new MyXLError("Permintaan OTP gagal diproses", {
      code: "OTP_FAILED",
      status: fetched.res.status >= 400 && fetched.res.status < 500 ? fetched.res.status : 502,
      details: body
    });
  }

  return {
    subscriberId: body.subscriber_id,
    device: dev,
    ttfbMs: fetched.ttfbMs
  };
}

async function submitOtp({ msisdn, otp, subscriberId, device }) {
  const dev = device || makeDevice(msisdn);
  const tsForSign = tsGmt7();
  const tsHeader = tsGmt7Of(new Date(Date.now() + 7 * 3600 * 1000 - 5 * 60 * 1000));
  const signature = makeAxApiSignature(tsForSign, msisdn, otp, "SMS");
  const payload = `contactType=SMS&code=${encodeURIComponent(otp)}&grant_type=password&contact=${encodeURIComponent(msisdn)}&scope=openid`;
  const headers = {
    "Accept-Encoding": "gzip, deflate, br",
    "Ax-Device-Id": dev.deviceId,
    "Ax-Fingerprint": dev.fp,
    "Ax-Request-At": tsHeader,
    "Ax-Request-Device": "samsung",
    "Ax-Request-Device-Model": "SM-N935F",
    "Ax-Request-Id": crypto.randomUUID(),
    "Ax-Substype": "PREPAID",
    "Ax-Api-Signature": signature,
    "Content-Type": "application/x-www-form-urlencoded",
    Authorization: `Basic ${BASIC_AUTH}`,
    "User-Agent": UA
  };

  let fetched;
  try {
    fetched = await fetchBoundedJson(`${BASE_CIAM}/realms/xl-ciam/protocol/openid-connect/token`, {
      method: "POST",
      headers,
      body: payload
    });
  } catch (e) {
    if (e.statusCode) throw e;
    throw new MyXLError("Gagal memverifikasi OTP", { code: "NETWORK_ERROR", details: e.message });
  }

  const body = fetched.json || {};
  if (!fetched.res.ok || body.error || !body.id_token) {
    throw new MyXLError("OTP tidak valid atau ditolak", {
      code: "OTP_REJECTED",
      status: fetched.res.status >= 400 && fetched.res.status < 500 ? fetched.res.status : 400,
      details: body
    });
  }

  return {
    accessToken: body.access_token,
    idToken: body.id_token,
    refreshToken: body.refresh_token,
    subscriberId: subscriberId || body.subscriber_id || "",
    expiresIn: body.expires_in,
    device: dev,
    ttfbMs: fetched.ttfbMs
  };
}

async function refreshToken({ refreshToken: token, subscriberId, device, msisdn }) {
  const dev = device || makeDevice(msisdn);
  const headers = {
    "accept-encoding": "gzip, deflate, br",
    "ax-device-id": dev.deviceId,
    "ax-fingerprint": dev.fp,
    "ax-request-at": tsGmt7(),
    "ax-request-device": "samsung",
    "ax-request-device-model": "SM-N935F",
    "ax-request-id": crypto.randomUUID(),
    "ax-substype": "PREPAID",
    "content-type": "application/x-www-form-urlencoded",
    authorization: `Basic ${BASIC_AUTH}`,
    "user-agent": UA
  };

  let fetched;
  try {
    fetched = await fetchBoundedJson(`${BASE_CIAM}/realms/xl-ciam/protocol/openid-connect/token`, {
      method: "POST",
      headers,
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(token)}`
    });
  } catch (e) {
    if (e.statusCode) throw e;
    throw new MyXLError("Gagal memperbarui token sesi", { code: "NETWORK_ERROR", details: e.message });
  }

  const body = fetched.json || {};
  if (!fetched.res.ok || !body.id_token) {
    throw new MyXLError("Refresh token gagal atau kedaluwarsa", {
      code: "REFRESH_FAILED",
      status: fetched.res.status >= 400 && fetched.res.status < 500 ? fetched.res.status : 401,
      details: body
    });
  }

  return {
    accessToken: body.access_token,
    idToken: body.id_token,
    refreshToken: body.refresh_token,
    subscriberId,
    expiresIn: body.expires_in,
    device: dev,
    ttfbMs: fetched.ttfbMs
  };
}

async function apiRequest(path, payload, tokens) {
  const idToken = tokens?.idToken || "";
  const xtime = Date.now();
  const sigTime = Math.floor(xtime / 1000);
  const plain = JSON.stringify(payload ?? {});
  const xdata = encryptXdata(plain, xtime);
  const sig = xSignature(idToken, "POST", path, sigTime);
  const body = JSON.stringify({ xdata, xtime });
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "User-Agent": UA,
    "x-api-key": API_KEY,
    Authorization: `Bearer ${idToken}`,
    "x-hv": "v3",
    "x-signature-time": String(sigTime),
    "x-signature": sig,
    "X-Request-Id": crypto.randomUUID(),
    "X-Request-At": javaLikeTimestamp(),
    "X-Version-App": APP_VERSION
  };

  let fetched;
  try {
    fetched = await fetchBoundedJson(`${BASE_API}/${path}`, {
      method: "POST",
      headers,
      body
    });
  } catch (e) {
    if (e.statusCode) throw e;
    throw new MyXLError("Gagal menghubungi server myXL", { code: "NETWORK_ERROR", details: e.message });
  }

  const raw = fetched.json;
  if (!raw || !raw.xdata) {
    throw new MyXLError("Respons API myXL tidak valid", {
      code: "HTTP_ERROR",
      status: fetched.res.status >= 400 && fetched.res.status < 500 ? fetched.res.status : 502,
      details: raw
    });
  }

  let data;
  try {
    data = JSON.parse(decryptXdata(raw.xdata, raw.xtime));
  } catch (e) {
    throw new MyXLError("Gagal mendekripsi respons API", { code: "DECRYPT_FAILED", details: e.message });
  }

  if (data.status && data.status !== "SUCCESS") {
    throw new MyXLError(data.message || "Permintaan ditolak oleh layanan myXL", {
      code: "API_ERROR",
      status: fetched.res.status >= 400 && fetched.res.status < 500 ? fetched.res.status : 400,
      details: data
    });
  }

  return { data, ttfbMs: fetched.ttfbMs };
}

async function buyViaQris(tokens, { packageOptionCode, itemPrice, tokenConfirmation, tokenPayment, tsToSign, paymentFor = "BUY_PACKAGE" }) {
  const path = "payments/api/v8/settlement-multipayment/qris";
  const xtime = Date.now();
  const sigTime = Math.floor(xtime / 1000);
  const payload = {
    akrab: { akrab_members: [], akrab_parent_alias: "", members: [] },
    can_trigger_rating: false,
    total_discount: 0,
    coupon: "",
    payment_for: paymentFor,
    topup_number: "",
    stage_token: "",
    is_enterprise: false,
    autobuy: { is_using_autobuy: false, activated_autobuy_code: "", autobuy_threshold_setting: { label: "", type: "", value: 0 } },
    access_token: tokens.accessToken,
    is_myxl_wallet: false,
    additional_data: {
      original_price: itemPrice,
      is_spend_limit_temporary: false,
      migration_type: "",
      spend_limit_amount: 0,
      is_spend_limit: false,
      tax: 0,
      benefit_type: "",
      quota_bonus: 0,
      cashtag: "",
      is_family_plan: false,
      combo_details: [],
      is_switch_plan: false,
      discount_recurring: 0,
      has_bonus: false,
      discount_promo: 0
    },
    total_amount: itemPrice,
    total_fee: 0,
    is_use_point: false,
    lang: LANG,
    items: [{ item_code: packageOptionCode, item_name: "", item_price: itemPrice, product_type: "", tax: 0 }],
    verification_token: tokenPayment,
    payment_method: "QRIS",
    timestamp: tsToSign
  };

  const plain = JSON.stringify(payload);
  const xdata = encryptXdata(plain, xtime);
  const sig = paymentSignature(tokens.accessToken, sigTime, packageOptionCode, tokenPayment, "QRIS", paymentFor, path);
  const body = JSON.stringify({ xdata, xtime });
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "User-Agent": UA,
    "x-api-key": API_KEY,
    Authorization: `Bearer ${tokens.idToken}`,
    "x-hv": "v3",
    "x-signature-time": String(sigTime),
    "x-signature": sig,
    "X-Request-Id": crypto.randomUUID(),
    "X-Request-At": javaLikeTimestamp(),
    "X-Version-App": APP_VERSION
  };

  let fetched;
  try {
    fetched = await fetchBoundedJson(`${BASE_API}/${path}`, {
      method: "POST",
      headers,
      body
    });
  } catch (e) {
    if (e.statusCode) throw e;
    throw new MyXLError("Gagal memproses pembayaran QRIS", { code: "NETWORK_ERROR", details: e.message });
  }

  const raw = fetched.json;
  if (!raw?.xdata) {
    throw new MyXLError("Respons pembayaran QRIS tidak valid", {
      code: "HTTP_ERROR",
      status: fetched.res.status >= 400 && fetched.res.status < 500 ? fetched.res.status : 502,
      details: raw
    });
  }

  const data = JSON.parse(decryptXdata(raw.xdata, raw.xtime));
  if (data.status !== "SUCCESS") {
    throw new MyXLError(data.message || "Settlement QRIS gagal", {
      code: "SETTLEMENT_FAILED",
      status: 400,
      details: data
    });
  }

  return { data: data.data, ttfbMs: fetched.ttfbMs };
}

function parseTokensObject(rawTokens) {
  if (!rawTokens) return null;
  let parsed = rawTokens;
  if (typeof rawTokens === "string") {
    try {
      parsed = JSON.parse(rawTokens);
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  if (!parsed.accessToken || !parsed.idToken) return null;
  return parsed;
}

async function resolveTokens(input) {
  const direct = parseTokensObject(input?.tokens);
  if (direct) return direct;

  const sessionId = input?.sessionId ? String(input.sessionId).trim() : "";
  const msisdn = input?.msisdn ? String(input.msisdn).trim() : "";
  const stored = await loadSession({ sessionId, msisdn });
  if (stored) return stored;

  return null;
}

function isValidMsisdn(msisdn) {
  return typeof msisdn === "string" && /^628[1-9][0-9]{6,12}$/.test(msisdn.trim());
}

function handleEndpointError(res, routeTag, err) {
  console.error(`[${routeTag}]`, err.code || err.name, err.message);
  const statusCode = err.statusCode || err.status || 500;
  const safeStatus = Number.isInteger(statusCode) && statusCode >= 400 && statusCode < 600 ? statusCode : 500;
  const message =
    safeStatus < 500 && err.message
      ? err.message
      : "Terjadi kesalahan saat memproses permintaan";

  return res.status(safeStatus).json({
    status: false,
    creator: "Vanzz Ryuichi",
    error: message
  });
}

module.exports = function (app) {
  app.all("/api/myxl/auth/request-otp", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const msisdn = input?.msisdn ? String(input.msisdn).trim() : "";

      if (!isValidMsisdn(msisdn)) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'msisdn' wajib berupa nomor XL aktif dengan format 628xxxxxxxxxx"
        });
      }

      const result = await requestOtp(msisdn);
      await saveOtpState(msisdn, {
        msisdn,
        subscriberId: result.subscriberId,
        device: result.device
      });

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: {
          msisdn,
          subscriberId: result.subscriberId,
          device: result.device
        }
      });
    } catch (err) {
      return handleEndpointError(res, "/api/myxl/auth/request-otp", err);
    }
  });

  app.all("/api/myxl/auth/submit-otp", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const msisdn = input?.msisdn ? String(input.msisdn).trim() : "";
      const otp = input?.otp ? String(input.otp).trim() : "";

      if (!isValidMsisdn(msisdn) || !/^[0-9]{4,8}$/.test(otp)) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'msisdn' (628...) dan 'otp' wajib diisi dengan format yang valid"
        });
      }

      const cachedOtp = await getOtpState(msisdn);
      const subscriberId = input?.subscriberId
        ? String(input.subscriberId).trim()
        : cachedOtp?.subscriberId || "";

      let device = input?.device;
      if (typeof device === "string" && device.trim()) {
        try {
          device = JSON.parse(device);
        } catch {
          return res.status(400).json({
            status: false,
            creator: "Vanzz Ryuichi",
            error: "Format parameter 'device' tidak valid"
          });
        }
      }
      if (!device) {
        device = cachedOtp?.device;
      }

      const result = await submitOtp({ msisdn, otp, subscriberId, device });
      const sessionId = crypto.randomUUID();
      const sessionPayload = {
        sessionId,
        msisdn,
        accessToken: result.accessToken,
        idToken: result.idToken,
        refreshToken: result.refreshToken,
        subscriberId: result.subscriberId,
        expiresIn: result.expiresIn,
        device: result.device
      };

      await saveSession(sessionId, sessionPayload);
      await deleteOtpState(msisdn);

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: sessionPayload
      });
    } catch (err) {
      return handleEndpointError(res, "/api/myxl/auth/submit-otp", err);
    }
  });

  app.all("/api/myxl/auth/refresh-token", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const sessionId = input?.sessionId ? String(input.sessionId).trim() : "";
      const msisdn = input?.msisdn ? String(input.msisdn).trim() : "";
      const storedSession = await loadSession({ sessionId, msisdn });

      let rawTokens = input?.tokens;
      if (!rawTokens && input?.refreshToken) {
        rawTokens = {
          refreshToken: String(input.refreshToken),
          subscriberId: input?.subscriberId ? String(input.subscriberId) : "",
          device: input?.device
        };
      }

      let parsed = rawTokens;
      if (typeof parsed === "string") {
        try {
          parsed = JSON.parse(parsed);
        } catch {
          parsed = null;
        }
      }
      if (typeof parsed?.device === "string" && parsed.device.trim()) {
        try {
          parsed.device = JSON.parse(parsed.device);
        } catch {
          parsed.device = undefined;
        }
      }

      const refreshTokenValue = parsed?.refreshToken || storedSession?.refreshToken;
      if (!refreshTokenValue || typeof refreshTokenValue !== "string") {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'refreshToken', 'tokens', 'sessionId', atau 'msisdn' sesi wajib diisi"
        });
      }

      const result = await refreshToken({
        refreshToken: refreshTokenValue,
        subscriberId: parsed?.subscriberId || storedSession?.subscriberId || "",
        device: parsed?.device || storedSession?.device,
        msisdn: msisdn || storedSession?.msisdn
      });

      const activeSessionId = storedSession?.sessionId || sessionId || crypto.randomUUID();
      const updatedSession = {
        sessionId: activeSessionId,
        msisdn: msisdn || storedSession?.msisdn || "",
        accessToken: result.accessToken,
        idToken: result.idToken,
        refreshToken: result.refreshToken,
        subscriberId: result.subscriberId,
        expiresIn: result.expiresIn,
        device: result.device
      };

      await saveSession(activeSessionId, updatedSession);

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: updatedSession
      });
    } catch (err) {
      return handleEndpointError(res, "/api/myxl/auth/refresh-token", err);
    }
  });

  app.all("/api/myxl/account/profile", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const tokens = await resolveTokens(input);
      if (!tokens) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'tokens', 'sessionId', atau 'msisdn' yang sudah login"
        });
      }

      const result = await apiRequest(
        "api/v8/profile",
        { access_token: tokens.accessToken, app_version: APP_VERSION, is_enterprise: false, lang: LANG },
        tokens
      );

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data?.data?.profile ?? result.data?.data ?? result.data
      });
    } catch (err) {
      return handleEndpointError(res, "/api/myxl/account/profile", err);
    }
  });

  app.all("/api/myxl/account/balance", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const tokens = await resolveTokens(input);
      if (!tokens) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'tokens', 'sessionId', atau 'msisdn' yang sudah login"
        });
      }

      const result = await apiRequest("api/v8/packages/balance-and-credit", { is_enterprise: false, lang: LANG }, tokens);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data?.data ?? result.data
      });
    } catch (err) {
      return handleEndpointError(res, "/api/myxl/account/balance", err);
    }
  });

  app.all("/api/myxl/account/quota-details", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const tokens = await resolveTokens(input);
      if (!tokens) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'tokens', 'sessionId', atau 'msisdn' yang sudah login"
        });
      }

      const result = await apiRequest("api/v8/packages/quota-details", { is_enterprise: false, lang: LANG }, tokens);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data?.data ?? result.data
      });
    } catch (err) {
      return handleEndpointError(res, "/api/myxl/account/quota-details", err);
    }
  });

  app.all("/api/myxl/account/quota-summary", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const tokens = await resolveTokens(input);
      if (!tokens) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'tokens', 'sessionId', atau 'msisdn' yang sudah login"
        });
      }

      const result = await apiRequest("api/v8/packages/quota-summary", { is_enterprise: false, lang: LANG }, tokens);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data?.data ?? result.data
      });
    } catch (err) {
      return handleEndpointError(res, "/api/myxl/account/quota-summary", err);
    }
  });

  app.all("/api/myxl/account/transactions", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const tokens = await resolveTokens(input);
      if (!tokens) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'tokens', 'sessionId', atau 'msisdn' yang sudah login"
        });
      }

      const result = await apiRequest("payments/api/v8/transaction-history", { is_enterprise: false, lang: LANG }, tokens);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data?.data ?? result.data
      });
    } catch (err) {
      return handleEndpointError(res, "/api/myxl/account/transactions", err);
    }
  });

  app.all("/api/myxl/account/points", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const tokens = await resolveTokens(input);
      if (!tokens) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'tokens', 'sessionId', atau 'msisdn' yang sudah login"
        });
      }

      const result = await apiRequest("gamification/api/v8/loyalties/tiering/info", { is_enterprise: false, lang: LANG }, tokens);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data?.data ?? result.data
      });
    } catch (err) {
      return handleEndpointError(res, "/api/myxl/account/points", err);
    }
  });

  app.all("/api/myxl/promo/list", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const tokens = await resolveTokens(input);
      if (!tokens) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'tokens', 'sessionId', atau 'msisdn' yang sudah login"
        });
      }

      const result = await apiRequest("misc/api/v9/utility/promotions", { is_enterprise: false, lang: LANG }, tokens);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data?.data ?? result.data
      });
    } catch (err) {
      return handleEndpointError(res, "/api/myxl/promo/list", err);
    }
  });

  app.all("/api/myxl/promo/detail", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const tokens = await resolveTokens(input);
      const code = input?.code ? String(input.code).trim() : "";
      const endDate = input?.endDate ? String(input.endDate).trim() : "";
      const programId = input?.programId ? String(input.programId).trim() : "";

      if (!tokens || !code || !programId) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter sesi ('tokens'/'sessionId'/'msisdn'), 'code', dan 'programId' wajib diisi"
        });
      }

      const result = await apiRequest("misc/api/v9/utility/promo", { code, endDate, programId }, tokens);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data?.data ?? result.data
      });
    } catch (err) {
      return handleEndpointError(res, "/api/myxl/promo/detail", err);
    }
  });

  app.all("/api/myxl/store/segments", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const tokens = await resolveTokens(input);
      if (!tokens) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'tokens', 'sessionId', atau 'msisdn' yang sudah login"
        });
      }

      const result = await apiRequest("api/v8/configs/store/segments", { is_enterprise: false, lang: LANG }, tokens);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data?.data ?? result.data
      });
    } catch (err) {
      return handleEndpointError(res, "/api/myxl/store/segments", err);
    }
  });

  app.all("/api/myxl/package/families", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const tokens = await resolveTokens(input);
      const packageCategoryCode = input?.packageCategoryCode ? String(input.packageCategoryCode).trim() : "";
      const substype = input?.substype ? String(input.substype).trim().toUpperCase() : "PREPAID";

      if (!tokens) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'tokens', 'sessionId', atau 'msisdn' yang sudah login"
        });
      }

      if (!["PREPAID", "POSTPAID"].includes(substype)) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'substype' harus 'PREPAID' atau 'POSTPAID'"
        });
      }

      const result = await apiRequest(
        "api/v8/xl-stores/families",
        {
          is_migration: false,
          is_shareable: false,
          is_shareable_retail: false,
          migration_type: "NONE",
          package_category_code: packageCategoryCode,
          substype,
          is_enterprise: false,
          lang: LANG
        },
        tokens
      );

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data?.data ?? result.data
      });
    } catch (err) {
      return handleEndpointError(res, "/api/myxl/package/families", err);
    }
  });

  app.all("/api/myxl/package/search", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const tokens = await resolveTokens(input);
      const textSearch = input?.query !== undefined ? String(input.query).trim() : input?.textSearch ? String(input.textSearch).trim() : "";
      const substype = input?.substype ? String(input.substype).trim().toUpperCase() : "PREPAID";

      if (!tokens) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'tokens', 'sessionId', atau 'msisdn' yang sudah login"
        });
      }

      if (!["PREPAID", "POSTPAID"].includes(substype)) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'substype' harus 'PREPAID' atau 'POSTPAID'"
        });
      }

      const result = await apiRequest(
        "api/v9/xl-stores/options/search",
        {
          is_enterprise: false,
          filters: [
            { unit: "THOUSAND", id: "FIL_SEL_P", type: "PRICE", items: [] },
            { unit: "GB", id: "FIL_SEL_MQ", type: "DATA_TYPE", items: [] },
            { unit: "PACKAGE_NAME", id: "FIL_PKG_N", type: "PACKAGE_NAME", items: [{ id: "", label: "" }] },
            { unit: "DAY", id: "FIL_SEL_V", type: "VALIDITY", items: [] }
          ],
          substype,
          text_search: textSearch,
          lang: LANG
        },
        tokens
      );

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data?.data ?? result.data
      });
    } catch (err) {
      return handleEndpointError(res, "/api/myxl/package/search", err);
    }
  });

  app.all("/api/myxl/package/family-options", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const tokens = await resolveTokens(input);
      const packageFamilyCode = input?.packageFamilyCode ? String(input.packageFamilyCode).trim() : "";

      if (!tokens || !packageFamilyCode) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter sesi ('tokens'/'sessionId'/'msisdn') dan 'packageFamilyCode' wajib diisi"
        });
      }

      const result = await apiRequest(
        "api/v9/xl-stores/options/list",
        {
          is_show_tagging_tab: true,
          is_dedicated_event: true,
          is_transaction_routine: false,
          migration_type: "NONE",
          package_family_code: packageFamilyCode,
          is_autobuy: false,
          is_enterprise: false,
          is_pdlp: true,
          referral_code: "",
          is_migration: false,
          lang: LANG
        },
        tokens
      );

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data?.data ?? result.data
      });
    } catch (err) {
      return handleEndpointError(res, "/api/myxl/package/family-options", err);
    }
  });

  app.all("/api/myxl/package/detail", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const tokens = await resolveTokens(input);
      const packageOptionCode = input?.packageOptionCode ? String(input.packageOptionCode).trim() : "";
      const packageFamilyCode = input?.packageFamilyCode ? String(input.packageFamilyCode).trim() : "";
      const packageVariantCode = input?.packageVariantCode ? String(input.packageVariantCode).trim() : "";

      if (!tokens || !packageOptionCode) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter sesi ('tokens'/'sessionId'/'msisdn') dan 'packageOptionCode' wajib diisi"
        });
      }

      const result = await apiRequest(
        "api/v8/xl-stores/options/detail",
        {
          is_transaction_routine: false,
          migration_type: "NONE",
          package_family_code: packageFamilyCode,
          family_role_hub: "",
          is_autobuy: false,
          is_enterprise: false,
          is_shareable: false,
          is_migration: false,
          lang: LANG,
          package_option_code: packageOptionCode,
          is_upsell_pdp: false,
          package_variant_code: packageVariantCode
        },
        tokens
      );

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data?.data ?? result.data
      });
    } catch (err) {
      return handleEndpointError(res, "/api/myxl/package/detail", err);
    }
  });

  app.all("/api/myxl/payment/methods", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const tokens = await resolveTokens(input);
      const packageOptionCode = input?.packageOptionCode ? String(input.packageOptionCode).trim() : "";
      const tokenConfirmation = input?.tokenConfirmation ? String(input.tokenConfirmation).trim() : "";

      if (!tokens || !packageOptionCode || !tokenConfirmation) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter sesi ('tokens'/'sessionId'/'msisdn'), 'packageOptionCode', dan 'tokenConfirmation' wajib diisi"
        });
      }

      const result = await apiRequest(
        "payments/api/v8/payment-methods-option",
        {
          payment_type: "PURCHASE",
          is_enterprise: false,
          payment_target: packageOptionCode,
          lang: LANG,
          is_referral: false,
          token_confirmation: tokenConfirmation
        },
        tokens
      );

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data?.data ?? result.data
      });
    } catch (err) {
      return handleEndpointError(res, "/api/myxl/payment/methods", err);
    }
  });

  app.all("/api/myxl/payment/qris-purchase", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const tokens = await resolveTokens(input);
      const packageOptionCode = input?.packageOptionCode ? String(input.packageOptionCode).trim() : "";
      const tokenConfirmation = input?.tokenConfirmation ? String(input.tokenConfirmation).trim() : "";
      const itemPrice = Number(input?.itemPrice);

      if (!tokens || !packageOptionCode || !tokenConfirmation || !Number.isFinite(itemPrice) || itemPrice <= 0) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter sesi ('tokens'/'sessionId'/'msisdn'), 'packageOptionCode', 'tokenConfirmation', dan 'itemPrice' (> 0) wajib diisi"
        });
      }

      const pmResult = await apiRequest(
        "payments/api/v8/payment-methods-option",
        {
          payment_type: "PURCHASE",
          is_enterprise: false,
          payment_target: packageOptionCode,
          lang: LANG,
          is_referral: false,
          token_confirmation: tokenConfirmation
        },
        tokens
      );

      const pmData = pmResult.data?.data ?? pmResult.data ?? {};
      const tokenPayment = pmData.tokenPayment ?? pmData.token_payment;
      const tsToSign = pmData.timestamp ?? Math.floor(Date.now() / 1000);

      if (!tokenPayment) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Token pembayaran QRIS tidak tersedia untuk paket ini"
        });
      }

      const settlementResult = await buyViaQris(tokens, {
        packageOptionCode,
        itemPrice,
        tokenConfirmation,
        tokenPayment,
        tsToSign
      });

      const settlement = settlementResult.data ?? {};
      const transactionId = settlement.transactionId ?? settlement.transaction_code ?? settlement.transactionCode;
      let qrCode = null;

      if (transactionId) {
        const qrisResult = await apiRequest(
          "payments/api/v8/pending-detail",
          { transactionId, isEnterprise: false, lang: LANG, status: "" },
          tokens
        );
        qrCode = qrisResult.data?.data?.qr_code ?? qrisResult.data?.data ?? null;
      }

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: {
          transactionId,
          qrCode,
          settlement
        }
      });
    } catch (err) {
      return handleEndpointError(res, "/api/myxl/payment/qris-purchase", err);
    }
  });

  app.all("/api/myxl/payment/qris-status", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const tokens = await resolveTokens(input);
      const transactionId = input?.transactionId ? String(input.transactionId).trim() : "";

      if (!tokens || !transactionId) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter sesi ('tokens'/'sessionId'/'msisdn') dan 'transactionId' wajib diisi"
        });
      }

      const result = await apiRequest(
        "payments/api/v8/pending-detail",
        { transactionId, isEnterprise: false, lang: LANG, status: "" },
        tokens
      );

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data?.data ?? result.data
      });
    } catch (err) {
      return handleEndpointError(res, "/api/myxl/payment/qris-status", err);
    }
  });
};


/**
Example:
1. Auth & Sesi
/api/myxl/auth/request-otp?msisdn=628xxxxxxxxxx
/api/myxl/auth/submit-otp?msisdn=628xxxxxxxxxx&otp=123456
/api/myxl/auth/refresh-token?sessionId=SESSION_ID

2. Akun, Kuota & Promo
/api/myxl/account/profile?sessionId=SESSION_ID
/api/myxl/account/balance?sessionId=SESSION_ID
/api/myxl/account/quota-details?sessionId=SESSION_ID
/api/myxl/account/quota-summary?sessionId=SESSION_ID
/api/myxl/account/transactions?sessionId=SESSION_ID
/api/myxl/account/points?sessionId=SESSION_ID
/api/myxl/promo/list?sessionId=SESSION_ID
/api/myxl/promo/detail?sessionId=SESSION_ID&code=PROMO_CODE&programId=PROG_ID
/api/myxl/store/segments?sessionId=SESSION_ID

3. Katalog Paket & Pembayaran QRIS
/api/myxl/package/families?sessionId=SESSION_ID&substype=PREPAID
/api/myxl/package/search?sessionId=SESSION_ID&query=kuota&substype=PREPAID
/api/myxl/package/family-options?sessionId=SESSION_ID&packageFamilyCode=FAM_CODE
/api/myxl/package/detail?sessionId=SESSION_ID&packageOptionCode=OPT_CODE
/api/myxl/payment/methods?sessionId=SESSION_ID&packageOptionCode=OPT_CODE&tokenConfirmation=TOKEN_CONF
/api/myxl/payment/qris-purchase?sessionId=SESSION_ID&packageOptionCode=OPT_CODE&tokenConfirmation=TOKEN_CONF&itemPrice=15000
/api/myxl/payment/qris-status?sessionId=SESSION_ID&transactionId=TRX_ID
*/
