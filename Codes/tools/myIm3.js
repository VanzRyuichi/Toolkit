/**
Nama: myIM3
Sumber: https://github.com/ayashiiiyo/
Base : https://play.google.com/store/apps/details?id=com.pure.indosat.care
Note: Add Save Session Menggunakan Updtash Redis, Pake Token Mu Sndri, Belom Tes Error Fix Sndri😹
*/

const crypto = require("node:crypto");
const dns = require("dns").promises;
const net = require("net");
const { Redis } = require("@upstash/redis");

const UPSTASH_REDIS_REST_URL = "";
const UPSTASH_REDIS_REST_TOKEN = "";

const REDIS_PREFIX = "im3sesi";
const SESSION_TTL_SECONDS = 60 * 60 * 24;
const OTP_STATE_TTL_SECONDS = 60 * 10;

const MAX_BYTES = 50 * 1024 * 1024;
const BASE_URL = "https://myim3api1.ioh.co.id/api/v2";
const FALLBACK_BASE_URL = "http://myim3-he1.ioh.co.id/api/v2";
const AUTHORIZATION = "642d1cc69d90666962726e";
const SERVICE_KEY = "i4WxFMMLvWqnrvuAyg58";
const CHANNEL = "V2MYIM3";
const APP_VERSION = "82.18.0";
const APP_VERSION_CODE = "560003801";
const AES_KEY = "A9$gT#2vXp!qW7LmZ@e4Ky8Nb3Hj5Uq9";
const AES_IV = "Rx4Cm9Pn2Vf8Kt6B";
const RC4_PASSWORD = "123";
const DEVICE_TOKEN = crypto.randomBytes(8).toString("hex");

const ENDPOINTS = Object.freeze({
  sendOtp: "/otp/send/v1",
  validateOtp: "/otp/validate/v2",
  guestToken: "/token/guest/v1",
  appToken: "/token/app/v1",
  dashboard: "/dashboard/get/v7",
  dashboardStatus: "/dashboard/details/v1",
  activePack: "/dashboard/activepack/v2",
  profile: "/profile/get",
  updateProfile: "/profile/update",
  customerProfile: "/customerprofile/get",
  subscriberType: "/subscriber/gettype/v1",
  userQuota: "/user/quota",
  usageHistory: "/usages/history",
  invoiceList: "/invoice/getlist",
  categories: "/packages/getpackagecategory/v2",
  packageList: "/packages/getpackagelist?catid=",
  packageListV2: "/packages/packagelist?catid=",
  advancePackageList: "/advance/getpackagelist/v3",
  packageDetail: "/packages/getpackage/v1",
  packageBenefit: "/packages/benefitinfo",
  checkEligible: "/packages/checkeligible",
  packageSearch: "/packages/search",
  popularSearch: "/packages/popularsearch",
  offerList: "/offer/getlist",
  offerCategory: "/offer/category?zone=",
  flashSale: "/offer/flashsale?ruleid=FLASHSALE",
  paymentAvailability: "/payment/checkavailability",
  paymentChannels: "/payment/mangechannels/v2",
  paymentDenoms: "/payment/getdenoms/v1",
  esbCheckEligible: "/esb/checkeligible/v5",
  esbEligibleStatus: "/esb/checkeligiblestatus",
  initiatePayment: "/esb/initiatepayment/v5",
  doPayment: "/payment/payment/v6",
  paymentStatus: "/payment/chkstatus/v4",
  packageActivate: "/packages/activate/v2",
  packageDeactivate: "/packages/deactivate",
  esbCancel: "/esb/cancel",
  transactionHistory: "/transaction/history",
  transactionDetail: "/transaction/getbyid/v1",
  walletsBalance: "/wallets/balance",
  voucherEligibility: "/personalization/voucher-eligibility",
  promoVoucher: "/platinum/vouchers/checkeligibility"
});

const ACTIONS = Object.freeze({
  login: "login",
  register: "register",
  addNumber: "addnumber",
  removeNumber: "removenumber",
  switch: "switch",
  editProfile: "editprofile",
  deleteAccount: "deleteaccount",
  buy: "buy",
  store: "store",
  pin: "pin",
  otp: "otp",
  delete: "delete"
});

const RESPONSE_CODES = Object.freeze({
  "0": "success",
  "10001": "auth_failed",
  "10005": "invalid_msisdn",
  "10006": "otp_sent",
  "10011": "verification_unavailable",
  "10012": "invalid_otp",
  "10013": "wrong_otp",
  "10014": "success",
  "10019": "cannot_process",
  "20106": "package_not_found",
  "20188": "empty_category",
  "26000": "success",
  "50001": "not_registered",
  "900026": "invalid_request",
  "90119": "maintenance",
  "160004": "channel_not_eligible"
});

class Im3Error extends Error {
  constructor(message, { code = "IM3_ERROR", status = null, details = null } = {}) {
    super(message);
    this.name = "Im3Error";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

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
    const normalized = msisdn62(msisdn);
    const mapped = await client.get(redisKey(`msisdn:${normalized}`));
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

  if (!parsed || !parsed.token) return null;
  return { sessionId: targetId, ...parsed };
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

async function fetchBoundedText(rawUrl, init = {}) {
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
      return fetchBoundedText(nextUrl, init);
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

  return {
    res,
    text: buf.toString("utf8"),
    ttfbMs
  };
}

function msisdn62(value) {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  return `62${digits}`;
}

function isValidMsisdnInput(value) {
  if (typeof value !== "string" && typeof value !== "number") return false;
  const raw = String(value).trim();
  if (!raw || raw.startsWith("+")) return false;
  const normalized = msisdn62(raw);
  return /^628[1-9][0-9]{6,12}$/.test(normalized);
}

function getValues(value) {
  return [...String(value)].filter((_, index) => index % 2 === 0).join("");
}

function sha512(value) {
  return crypto.createHash("sha512").update(String(value), "utf8").digest("hex");
}

function rc4(value, password = RC4_PASSWORD) {
  const sbox = Array.from({ length: 256 }, (_, index) => index);
  const key = [...password].map((char) => char.charCodeAt(0));
  let j = 0;
  for (let i = 0; i < 256; i += 1) {
    j = (j + sbox[i] + key[i % key.length]) % 256;
    [sbox[i], sbox[j]] = [sbox[j], sbox[i]];
  }
  const bytes = Buffer.from(String(value), "utf8");
  const out = Buffer.alloc(bytes.length);
  let a = 0;
  let b = 0;
  for (let n = 0; n < bytes.length; n += 1) {
    a = (a + 1) % 256;
    b = (b + sbox[a]) % 256;
    [sbox[a], sbox[b]] = [sbox[b], sbox[a]];
    out[n] = bytes[n] ^ sbox[(sbox[a] + sbox[b]) % 256];
  }
  return out.toString("hex");
}

function encryptGcm(plain) {
  const cipher = crypto.createCipheriv("aes-256-gcm", Buffer.from(AES_KEY, "utf8"), Buffer.from(AES_IV, "utf8"));
  const encrypted = Buffer.concat([cipher.update(String(plain), "utf8"), cipher.final()]);
  return Buffer.concat([encrypted, cipher.getAuthTag()]).toString("base64");
}

function decryptGcm(payload) {
  const raw = Buffer.from(String(payload), "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", Buffer.from(AES_KEY, "utf8"), Buffer.from(AES_IV, "utf8"));
  decipher.setAuthTag(raw.subarray(raw.length - 16));
  return Buffer.concat([decipher.update(raw.subarray(0, raw.length - 16)), decipher.final()]).toString("utf8");
}

function buildHeaders(body, { tokenId = DEVICE_TOKEN, childMsisdn = null, network = "WIFI", deviceId = "000000000", deviceName = "google Pixel 7", osVersion = "14", language = "ID", extra = {} } = {}) {
  const reqTime = Date.now();
  const headers = {
    Authorization: AUTHORIZATION,
    "User-Agent": "okhttp/4.12.0",
    "X-IMI-App-OEM": "Google",
    "X-IMI-App-Model": "Pixel 7",
    "X-IMI-App-OS": "Android",
    "X-IMI-CHANNEL": CHANNEL,
    "X-IMI-SERVICEKEY": SERVICE_KEY,
    "X-IMI-App-OSVersion": osVersion,
    "X-IMI-VERSION": APP_VERSION,
    "X-IMI-VERSIONCODE": APP_VERSION_CODE,
    "X-DEVICEID": deviceId,
    "X-DEVICENAME": deviceName,
    "X-IMI-LANGUAGE": language,
    Connection: "close",
    "Content-Type": "application/json",
    "Accept-Encoding": "gzip",
    "X-IMI-UID": String(reqTime),
    "X-IMI-NETWORK": network,
    ...extra
  };
  if (childMsisdn) headers["X-IMI-CHILD-LINENO"] = rc4(childMsisdn);
  if (tokenId) {
    headers["X-IMI-TOKENID"] = tokenId;
    headers["x-imi-oauth"] = sha512(`REQBODY=${body}&SALT=${getValues(String(tokenId).trim())}`);
  }
  headers["X-IMI-HASH"] = sha512(
    `${childMsisdn ? headers["X-IMI-CHILD-LINENO"] : "parent"}$Android$${APP_VERSION}$${tokenId ?? "null"}&SALT=${getValues(String(reqTime))}`
  );
  return headers;
}

async function performSingleRequest(baseUrl, path, body, { method = "POST", ...options } = {}) {
  const payload = body === null || body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body);
  const headers = buildHeaders(payload ?? "", options);
  const fetched = await fetchBoundedText(`${baseUrl}${path}`, {
    method,
    headers,
    body: payload
  });

  const data = (() => {
    try {
      return JSON.parse(fetched.text);
    } catch {
      return { raw: fetched.text };
    }
  })();

  const code = String(data?.code ?? "");
  return {
    ok: fetched.res.ok && ["0", "", "10006", "10014", "26000"].includes(code),
    status: fetched.res.status,
    code,
    label: RESPONSE_CODES[code] || "unknown",
    message: data?.message || null,
    transid: data?.transid || null,
    data: data?.data ?? null,
    raw: data,
    ttfbMs: fetched.ttfbMs
  };
}

async function request(path, body, { baseUrl = BASE_URL, fallbackBaseUrl = FALLBACK_BASE_URL, method = "POST", ...options } = {}) {
  try {
    return await performSingleRequest(baseUrl, path, body, { method, ...options });
  } catch (err) {
    if (err.statusCode) throw err;
    if (fallbackBaseUrl && fallbackBaseUrl !== baseUrl) {
      return performSingleRequest(fallbackBaseUrl, path, body, { method, ...options });
    }
    throw new Im3Error("Gagal menghubungi server myIM3", { code: "NETWORK_ERROR", details: err.message });
  }
}

function packageSummary(item = {}) {
  return {
    pvrCode: item.pvr_code || null,
    name: item.package_name || null,
    subtitle: item.package_subtitle || null,
    keyword: item.keyword || null,
    shortcode: item.shortcode || null,
    tariff: item.tariff ?? item.original_tariff ?? null,
    tariffDisplay: item.tariff_display || null,
    validity: item.commercial_attribute?.duration_month || null,
    benefitType: item.commercial_attribute?.benefit_type || null,
    family: item.commercial_attribute?.family_name || null,
    autoRenew: item.commercial_attribute?.auto_renew || null,
    ribbon: item.package_ribbon || "",
    benefit: item.package_benefit || null,
    raw: item
  };
}

function packageListOf(data) {
  return (Array.isArray(data) ? data : data?.commercial_package || []).map(packageSummary);
}

function channelsOf(data) {
  return (data?.sofAvailability || data?.channels || []).map((channel) => ({
    channelId: channel.channelid || channel.channelId || null,
    name: channel.name || null,
    group: channel.groupname || null,
    paymentGw: channel.paymentgw || null,
    icon: channel.icon || null,
    info: channel.infomessage || null,
    callbackUrl: channel.callbackurl || null,
    webViewUrl: channel.webviewurl && channel.webviewurl !== "null" ? channel.webviewurl : null,
    defaultChannel: channel.default_channel === true,
    raw: channel
  }));
}

function tlv(value) {
  const items = [];
  let index = 0;
  while (index + 4 <= value.length) {
    const tag = value.slice(index, index + 2);
    const length = Number(value.slice(index + 2, index + 4));
    if (!Number.isInteger(length) || index + 4 + length > value.length) break;
    items.push({ tag, length, value: value.slice(index + 4, index + 4 + length) });
    index += 4 + length;
  }
  return items;
}

function parseQris(payload) {
  if (typeof payload !== "string" || payload.length < 8) return null;
  const items = tlv(payload);
  const pick = (tag) => items.find((item) => item.tag === tag)?.value ?? null;
  const accounts = items
    .filter((item) => Number(item.tag) >= 26 && Number(item.tag) <= 51)
    .map((item) => {
      const sub = tlv(item.value);
      const field = (tag) => sub.find((entry) => entry.tag === tag)?.value ?? null;
      return { tag: item.tag, gui: field("00"), merchantId: field("01"), nmid: field("02"), criteria: field("03") };
    });
  const account = accounts.find((entry) => entry.gui && entry.gui.includes("CO.QRIS")) || accounts.find((entry) => entry.nmid) || accounts[0] || null;
  const additional = items.find((item) => item.tag === "62");
  const reference = additional ? tlv(additional.value).find((entry) => entry.tag === "05")?.value ?? null : null;
  const crc = pick("63");
  let expected = null;
  const body = payload.slice(0, payload.length - 4);
  if (crc && body.endsWith("6304")) {
    let value = 0xffff;
    for (const byte of Buffer.from(body, "utf8")) {
      value ^= byte << 8;
      for (let bit = 0; bit < 8; bit += 1) value = value & 0x8000 ? ((value << 1) ^ 0x1021) & 0xffff : (value << 1) & 0xffff;
    }
    expected = value.toString(16).toUpperCase().padStart(4, "0");
  }
  return {
    payload,
    version: pick("00"),
    method: pick("01"),
    merchantName: pick("59"),
    merchantCity: pick("60"),
    country: pick("61"),
    currency: pick("53"),
    amount: pick("54"),
    tipIndicator: pick("55"),
    reference,
    crc,
    crcValid: crc ? crc === expected : null,
    nmid: account?.nmid ?? null,
    merchantId: account?.merchantId ?? null,
    acquirer: account?.gui ?? null,
    accounts,
    dynamic: Boolean(pick("54"))
  };
}

function qrImageUrl(payload, size = 512) {
  return typeof payload === "string" && payload.length
    ? `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=0&data=${encodeURIComponent(payload)}`
    : null;
}

function paymentResultOf(response) {
  const data = response.data ?? response.raw ?? {};
  const pay = data.SendPaymentResp || data.sendPaymentResp || {};
  const payLink = pay.actionData || data.actionData || null;
  return {
    ok: Boolean(payLink),
    code: response.code || null,
    label: RESPONSE_CODES[String(response.code)] || null,
    message: response.message ?? null,
    payLink,
    actionType: pay.actionType || null,
    amount: pay.amount || null,
    nmid: pay.nmid || null,
    uniqueTransactionCode: pay.uniqueTransactionCode || null,
    servicebetransid: pay.servicebetransid || null,
    expiryTime: pay.expiryTime ?? null,
    buttonText: data.buttontext || null,
    pageUrl: data.pageurl || null,
    transid: response.transid || pay.uniqueTransactionCode || null,
    serviceDesc: data.servicedesc || null,
    raw: data
  };
}

function parseSessionObject(rawSession) {
  if (!rawSession) return null;
  let parsed = rawSession;
  if (typeof rawSession === "string") {
    try {
      parsed = JSON.parse(rawSession);
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  if (!parsed.token) return null;
  return {
    token: String(parsed.token),
    deviceToken: parsed.deviceToken ? String(parsed.deviceToken) : DEVICE_TOKEN,
    msisdn: parsed.msisdn ? msisdn62(parsed.msisdn) : ""
  };
}

async function resolveSession(input) {
  const direct = parseSessionObject(input?.session);
  if (direct) return direct;

  if (input?.token) {
    return {
      token: String(input.token).trim(),
      deviceToken: input?.deviceToken ? String(input.deviceToken).trim() : DEVICE_TOKEN,
      msisdn: input?.msisdn ? msisdn62(input.msisdn) : ""
    };
  }

  const sessionId = input?.sessionId ? String(input.sessionId).trim() : "";
  const msisdn = input?.msisdn ? String(input.msisdn).trim() : "";
  const stored = await loadSession({ sessionId, msisdn });
  if (stored) {
    return {
      sessionId: stored.sessionId,
      token: stored.token,
      deviceToken: stored.deviceToken || DEVICE_TOKEN,
      msisdn: stored.msisdn || (msisdn ? msisdn62(msisdn) : "")
    };
  }

  return null;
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
  app.all("/api/im3/auth/request-otp", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const rawMsisdn = input?.msisdn !== undefined ? String(input.msisdn).trim() : "";

      if (!isValidMsisdnInput(rawMsisdn)) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'msisdn' wajib format 628xxxxxxxxxx tanpa tanda +"
        });
      }

      const normalizedMsisdn = msisdn62(rawMsisdn);
      const action = input?.action ? String(input.action).trim() : ACTIONS.register;
      const deviceToken = input?.deviceToken ? String(input.deviceToken).trim() : DEVICE_TOKEN;

      const sent = await request(
        ENDPOINTS.sendOtp,
        { msisdn: normalizedMsisdn, action },
        { tokenId: deviceToken }
      );

      await saveOtpState(normalizedMsisdn, {
        msisdn: normalizedMsisdn,
        transid: sent.transid,
        deviceToken
      });

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: {
          stage: "sendOtp",
          msisdn: normalizedMsisdn,
          transid: sent.transid,
          code: sent.code,
          label: sent.label,
          message: sent.message
        }
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/auth/request-otp", err);
    }
  });

  app.all("/api/im3/auth/validate-otp", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const otp = input?.otp !== undefined ? String(input.otp).trim() : "";
      const rawMsisdn = input?.msisdn !== undefined ? String(input.msisdn).trim() : "";
      const normalizedMsisdn = rawMsisdn && isValidMsisdnInput(rawMsisdn) ? msisdn62(rawMsisdn) : "";
      const cachedOtp = normalizedMsisdn ? await getOtpState(normalizedMsisdn) : null;
      const transid = input?.transid ? String(input.transid).trim() : cachedOtp?.transid || "";
      const deviceToken = input?.deviceToken ? String(input.deviceToken).trim() : cachedOtp?.deviceToken || DEVICE_TOKEN;

      if (!transid || !/^[0-9]{4,8}$/.test(otp)) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'transid' (atau 'msisdn' yang sudah request OTP) dan 'otp' wajib diisi"
        });
      }

      const validated = await request(
        ENDPOINTS.validateOtp,
        encryptGcm(JSON.stringify({ transid, otp })),
        { tokenId: deviceToken }
      );

      const token = validated.data?.tokenid || null;
      if (!validated.ok || !token) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: validated.message || "Validasi OTP gagal"
        });
      }

      const sessionId = crypto.randomUUID();
      const sessionData = {
        sessionId,
        token,
        msisdn: normalizedMsisdn,
        deviceToken
      };

      await saveSession(sessionId, sessionData);
      if (normalizedMsisdn) {
        await deleteOtpState(normalizedMsisdn);
      }

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: {
          stage: "validateOtp",
          sessionId,
          token,
          msisdn: normalizedMsisdn,
          deviceToken,
          code: validated.code,
          label: validated.label,
          message: validated.message
        }
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/auth/validate-otp", err);
    }
  });

  app.all("/api/im3/auth/guest-token", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const token = input?.token ? String(input.token).trim() : "";
      const deviceToken = input?.deviceToken ? String(input.deviceToken).trim() : DEVICE_TOKEN;

      const result = await request(ENDPOINTS.guestToken, { token }, { tokenId: deviceToken });
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data ?? result.raw
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/auth/guest-token", err);
    }
  });

  app.all("/api/im3/account/dashboard", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const session = await resolveSession(input);
      if (!session) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'sessionId', 'msisdn', atau 'token'"
        });
      }

      const result = await request(ENDPOINTS.dashboard, {}, { tokenId: session.token });
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data ?? result.raw
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/account/dashboard", err);
    }
  });

  app.all("/api/im3/account/profile", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const session = await resolveSession(input);
      if (!session) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'sessionId', 'msisdn', atau 'token'"
        });
      }

      const result = await request(ENDPOINTS.profile, {}, { tokenId: session.token });
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data ?? result.raw
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/account/profile", err);
    }
  });

  app.all("/api/im3/account/customer-profile", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const session = await resolveSession(input);
      if (!session) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'sessionId', 'msisdn', atau 'token'"
        });
      }

      const result = await request(ENDPOINTS.customerProfile, {}, { tokenId: session.token });
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data ?? result.raw
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/account/customer-profile", err);
    }
  });

  app.all("/api/im3/account/subscriber-type", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const session = await resolveSession(input);
      if (!session) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'sessionId', 'msisdn', atau 'token'"
        });
      }

      const result = await request(ENDPOINTS.subscriberType, {}, { tokenId: session.token });
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data ?? result.raw
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/account/subscriber-type", err);
    }
  });

  app.all("/api/im3/account/active-packages", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const session = await resolveSession(input);
      if (!session) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'sessionId', 'msisdn', atau 'token'"
        });
      }

      const result = await request(ENDPOINTS.activePack, {}, { tokenId: session.token });
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data ?? result.raw
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/account/active-packages", err);
    }
  });

  app.all("/api/im3/account/usage-history", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const session = await resolveSession(input);
      if (!session) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'sessionId', 'msisdn', atau 'token'"
        });
      }

      const result = await request(ENDPOINTS.usageHistory, {}, { tokenId: session.token });
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data ?? result.raw
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/account/usage-history", err);
    }
  });

  app.all("/api/im3/account/invoices", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const session = await resolveSession(input);
      if (!session) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'sessionId', 'msisdn', atau 'token'"
        });
      }

      const result = await request(ENDPOINTS.invoiceList, {}, { tokenId: session.token });
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data ?? result.raw
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/account/invoices", err);
    }
  });

  app.all("/api/im3/account/transactions", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const session = await resolveSession(input);
      if (!session) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'sessionId', 'msisdn', atau 'token'"
        });
      }

      const result = await request(ENDPOINTS.transactionHistory, {}, { tokenId: session.token });
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data ?? result.raw
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/account/transactions", err);
    }
  });

  app.all("/api/im3/account/wallet", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const session = await resolveSession(input);
      if (!session) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'sessionId', 'msisdn', atau 'token'"
        });
      }

      const result = await request(ENDPOINTS.walletsBalance, {}, { tokenId: session.token });
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data ?? result.raw
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/account/wallet", err);
    }
  });

  app.all("/api/im3/package/categories", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const session = await resolveSession(input);
      if (!session) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'sessionId', 'msisdn', atau 'token'"
        });
      }

      const result = await request(ENDPOINTS.categories, {}, { tokenId: session.token });
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data ?? result.raw
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/package/categories", err);
    }
  });

  app.all("/api/im3/package/list", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const session = await resolveSession(input);
      const catid = input?.catid ? String(input.catid).trim() : "";

      if (!session || !catid) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter sesi ('sessionId'/'msisdn'/'token') dan 'catid' wajib diisi"
        });
      }

      const targetMsisdn = input?.msisdn && isValidMsisdnInput(input.msisdn) ? msisdn62(input.msisdn) : session.msisdn;
      const result = await request(
        `${ENDPOINTS.packageListV2}${encodeURIComponent(catid)}`,
        { msisdn: targetMsisdn ? rc4(targetMsisdn) : "" },
        { tokenId: session.token }
      );

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: {
          packages: packageListOf(result.data),
          raw: result.data ?? result.raw
        }
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/package/list", err);
    }
  });

  app.all("/api/im3/package/advance-list", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const session = await resolveSession(input);
      if (!session) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'sessionId', 'msisdn', atau 'token'"
        });
      }

      const catid = input?.catid ? String(input.catid).trim() : "";
      const targetMsisdn = input?.msisdn && isValidMsisdnInput(input.msisdn) ? msisdn62(input.msisdn) : session.msisdn;
      const path = `${ENDPOINTS.advancePackageList}${catid ? `?catid=${encodeURIComponent(catid)}` : ""}`;
      const result = await request(
        path,
        { msisdn: targetMsisdn ? rc4(targetMsisdn) : "" },
        { tokenId: session.token }
      );

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: {
          packages: packageListOf(result.data),
          raw: result.data ?? result.raw
        }
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/package/advance-list", err);
    }
  });

  app.all("/api/im3/package/search", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const session = await resolveSession(input);
      const keyword = input?.keyword !== undefined ? String(input.keyword).trim() : input?.query ? String(input.query).trim() : "";

      if (!session || !keyword) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter sesi ('sessionId'/'msisdn'/'token') dan 'keyword' wajib diisi"
        });
      }

      const targetMsisdn = input?.msisdn && isValidMsisdnInput(input.msisdn) ? msisdn62(input.msisdn) : session.msisdn;
      const result = await request(
        ENDPOINTS.packageSearch,
        { keyword, msisdn: targetMsisdn ? rc4(targetMsisdn) : "" },
        { tokenId: session.token }
      );

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: {
          packages: packageListOf(result.data),
          raw: result.data ?? result.raw
        }
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/package/search", err);
    }
  });

  app.all("/api/im3/package/popular-search", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const session = await resolveSession(input);
      if (!session) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'sessionId', 'msisdn', atau 'token'"
        });
      }

      const targetMsisdn = input?.msisdn && isValidMsisdnInput(input.msisdn) ? msisdn62(input.msisdn) : session.msisdn;
      const result = await request(
        ENDPOINTS.popularSearch,
        { msisdn: targetMsisdn ? rc4(targetMsisdn) : "" },
        { tokenId: session.token }
      );

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data ?? result.raw
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/package/popular-search", err);
    }
  });

  app.all("/api/im3/package/offers", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const session = await resolveSession(input);
      if (!session) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'sessionId', 'msisdn', atau 'token'"
        });
      }

      const zone = input?.zone ? String(input.zone).trim() : "";
      const targetMsisdn = input?.msisdn && isValidMsisdnInput(input.msisdn) ? msisdn62(input.msisdn) : session.msisdn;
      const endpoint = zone ? `${ENDPOINTS.offerCategory}${encodeURIComponent(zone)}` : ENDPOINTS.offerList;
      const result = await request(
        endpoint,
        { msisdn: targetMsisdn ? rc4(targetMsisdn) : "" },
        { tokenId: session.token }
      );

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data ?? result.raw
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/package/offers", err);
    }
  });

  app.all("/api/im3/package/flash-sale", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const session = await resolveSession(input);
      if (!session) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'sessionId', 'msisdn', atau 'token'"
        });
      }

      const targetMsisdn = input?.msisdn && isValidMsisdnInput(input.msisdn) ? msisdn62(input.msisdn) : session.msisdn;
      const result = await request(
        ENDPOINTS.flashSale,
        { msisdn: targetMsisdn ? rc4(targetMsisdn) : "" },
        { tokenId: session.token }
      );

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data ?? result.raw
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/package/flash-sale", err);
    }
  });

  app.all("/api/im3/package/detail", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const session = await resolveSession(input);
      const pvrCode = input?.pvrCode ? String(input.pvrCode).trim() : "";

      if (!session || !pvrCode) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter sesi ('sessionId'/'msisdn'/'token') dan 'pvrCode' wajib diisi"
        });
      }

      const result = await request(
        ENDPOINTS.packageDetail,
        { PVR_CODE: pvrCode, servicename: "GET PACKAGE" },
        { tokenId: session.token }
      );

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data ?? result.raw
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/package/detail", err);
    }
  });

  app.all("/api/im3/package/benefit", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const session = await resolveSession(input);
      const partnerId = input?.partnerId ? String(input.partnerId).trim() : "";

      if (!session || !partnerId) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter sesi ('sessionId'/'msisdn'/'token') dan 'partnerId' wajib diisi"
        });
      }

      const result = await request(
        ENDPOINTS.packageBenefit,
        { partnerid: partnerId },
        { tokenId: session.token }
      );

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data ?? result.raw
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/package/benefit", err);
    }
  });

  app.all("/api/im3/payment/channels", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const session = await resolveSession(input);
      if (!session) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Sesi tidak ditemukan; kirim 'sessionId', 'msisdn', atau 'token'"
        });
      }

      const channels = input?.channels ? String(input.channels).trim() : "";
      const transtype = input?.transtype ? String(input.transtype).trim().toUpperCase() : "PREPAID";
      const result = await request(
        ENDPOINTS.paymentAvailability,
        { paymentchannels: channels, transtype },
        { tokenId: session.token }
      );

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: {
          channels: channelsOf(result.data ?? result.raw),
          transid: result.transid || null,
          raw: result.data ?? result.raw
        }
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/payment/channels", err);
    }
  });

  app.all("/api/im3/payment/qris-buy", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const session = await resolveSession(input);
      const pvrCode = input?.pvrCode ? String(input.pvrCode).trim() : "";
      const packageName = input?.packageName ? String(input.packageName).trim() : "";
      const keyword = input?.keyword ? String(input.keyword).trim() : "";
      const shortcode = input?.shortcode ? String(input.shortcode).trim() : "123";
      const price = Number(input?.price);
      const channel = input?.channel ? String(input.channel).trim().toUpperCase() : "QRIS";
      const toMSISDN = input?.toMSISDN && isValidMsisdnInput(input.toMSISDN)
        ? msisdn62(input.toMSISDN)
        : session?.msisdn || "";

      if (!session || !pvrCode || !packageName || !keyword || !Number.isFinite(price) || price <= 0 || !toMSISDN) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter sesi, 'pvrCode', 'packageName', 'keyword', 'price' (> 0), dan nomor tujuan wajib diisi"
        });
      }

      const availability = await request(
        ENDPOINTS.paymentAvailability,
        { paymentchannels: channel, transtype: "PREPAID" },
        { tokenId: session.token }
      );
      const channelList = channelsOf(availability.data ?? availability.raw);
      const selected = channelList.find((item) => item.channelId === channel) || channelList[0] || null;
      const availabilityTransid = String(availability.raw?.transid || availability.transid || "");

      const eligibilityBody = {
        discountprice: String(price),
        keyword,
        name: packageName,
        normalprice: String(price),
        offerid: pvrCode,
        operationtype: "buy",
        packagename: packageName,
        paymentchannel: channel,
        shortcode,
        tomsisdn: toMSISDN,
        transid: availabilityTransid,
        transtype: "package",
        walletmsisdn: "",
        vouchercode: ""
      };

      const eligibility = await request(
        ENDPOINTS.esbCheckEligible,
        encryptGcm(JSON.stringify(eligibilityBody)),
        { tokenId: session.token }
      );

      const esbTransid = eligibility.data?.transid || eligibility.raw?.transid || null;
      if (!esbTransid) {
        return res.json({
          status: true,
          creator: "Vanzz Ryuichi",
          data: {
            ok: false,
            stage: "esbCheckEligibility",
            channel,
            gateway: selected?.paymentGw ?? null,
            availabilityTransid,
            reason: eligibility.data?.servicedesc || eligibility.message || "ineligible",
            raw: eligibility.data ?? eligibility.raw
          }
        });
      }

      const statusResp = await request(
        ENDPOINTS.esbEligibleStatus,
        { transid: esbTransid },
        { tokenId: session.token }
      );

      const transid = statusResp.raw?.transid || esbTransid;
      const initiateBody = {
        addonofferid: "",
        balancereceive: 0,
        quota: "",
        validity: "",
        discountprice: String(price),
        due: Number(price),
        duedate: "",
        keyword,
        name: packageName,
        normalprice: String(price),
        offerid: pvrCode,
        operationtype: "buy",
        packvalidity: "",
        packagename: packageName,
        paymentchannel: channel,
        tomsisdn: toMSISDN,
        transid,
        transtype: "package",
        vouchercode: "",
        walletmsisdn: ""
      };

      const initiate = await request(
        ENDPOINTS.initiatePayment,
        encryptGcm(JSON.stringify(initiateBody)),
        { tokenId: session.token }
      );

      const payment = paymentResultOf(initiate);
      const parsedQris = payment.payLink ? parseQris(payment.payLink) : null;
      const qrImage = payment.payLink ? qrImageUrl(payment.payLink, 512) : null;

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: {
          stage: "initiatePayment",
          channel,
          gateway: selected?.paymentGw ?? null,
          availabilityTransid,
          esbTransid,
          transid,
          ...payment,
          parsedQris,
          qrImage,
          reason: payment.ok
            ? null
            : payment.serviceDesc === "Failed_NoSession"
              ? "pending_payment"
              : payment.serviceDesc || payment.message || "no_pay_link"
        }
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/payment/qris-buy", err);
    }
  });

  app.all("/api/im3/payment/status", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const session = await resolveSession(input);
      const transid = input?.transid ? String(input.transid).trim() : "";

      if (!session || !transid) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter sesi ('sessionId'/'msisdn'/'token') dan 'transid' wajib diisi"
        });
      }

      const result = await request(ENDPOINTS.paymentStatus, { transid }, { tokenId: session.token });
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        data: result.data ?? result.raw
      });
    } catch (err) {
      return handleEndpointError(res, "/api/im3/payment/status", err);
    }
  });
};


/**
Example:
1. Auth & Sesi
/api/im3/auth/request-otp?msisdn=628xxxxxxxxxx
/api/im3/auth/validate-otp?msisdn=628xxxxxxxxxx&otp=162133
/api/im3/auth/guest-token

2. Akun, Kuota & Riwayat
/api/im3/account/dashboard?sessionId=SESSION_ID
/api/im3/account/profile?sessionId=SESSION_ID
/api/im3/account/customer-profile?sessionId=SESSION_ID
/api/im3/account/subscriber-type?sessionId=SESSION_ID
/api/im3/account/active-packages?sessionId=SESSION_ID
/api/im3/account/usage-history?sessionId=SESSION_ID
/api/im3/account/invoices?sessionId=SESSION_ID
/api/im3/account/transactions?sessionId=SESSION_ID
/api/im3/account/wallet?sessionId=SESSION_ID

3. Katalog Paket & Pembayaran QRIS
/api/im3/package/categories?sessionId=SESSION_ID
/api/im3/package/list?sessionId=SESSION_ID&catid=OBROL
/api/im3/package/advance-list?sessionId=SESSION_ID&catid=OBROL
/api/im3/package/search?sessionId=SESSION_ID&keyword=obrol
/api/im3/package/popular-search?sessionId=SESSION_ID
/api/im3/package/offers?sessionId=SESSION_ID
/api/im3/package/flash-sale?sessionId=SESSION_ID
/api/im3/package/detail?sessionId=SESSION_ID&pvrCode=VOICEALL30D1_1_LTS
/api/im3/package/benefit?sessionId=SESSION_ID&partnerId=PARTNER_ID
/api/im3/payment/channels?sessionId=SESSION_ID&channels=QRIS&transtype=PREPAID
/api/im3/payment/qris-buy?sessionId=SESSION_ID&pvrCode=VOICEALL30D1_1_LTS&packageName=Obrol&keyword=VOICEALL30D1&shortcode=123&price=25000
/api/im3/payment/status?sessionId=SESSION_ID&transid=TRX_ID
*/