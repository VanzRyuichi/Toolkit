/**
 * Name:  OTP Orca
 * Mencakup semua fungsi: Auth/Profile, OTP (Services, Prices, Order, List, Check, Cancel),
 * SMM (Catalog, Services, Search, Order, List, Refill, Cancel),
 * Gmail OTP (Stock, Order, List, Cancel), & Deposit (Bonus, List, Detail, Create, Cancel).
 * Author: Vamz Spectre
 * Note: Ku Tambahin Untuk Simpan Token Login, Token & url , updtash isi sndri😹
 */

const crypto = require("node:crypto");
const dns = require("dns").promises;
const net = require("net");
const { Redis } = require("@upstash/redis");

const UPSTASH_REDIS_REST_URL = "";
const UPSTASH_REDIS_REST_TOKEN = "";

const REDIS_PREFIX = "orcasesi";
const AUTH_CACHE_TTL_SECONDS = 60 * 60 * 6;
const SESSION_CACHE_TTL_SECONDS = 60 * 60 * 24;

const MAX_BYTES = 50 * 1024 * 1024;
const BASE_URL = "https://otporca.store";
const SUPA_URL = "https://gayecmgwxqmaucuyafjq.supabase.co";
const SUPA_KEY = "sb_publishable_YZ0vFoci-__TmvfAZFm2HA_4maHI5xD";

const FN = {
  OTP_SERVICES: "68063b34939d44e8940ffd706e765350465a514df5183b471c2da4e2cd48026a",
  OTP_PRICES: "eabfbc862b81f243b601e6739052a1b8708aaa55d6ca92fd122349a7e70517a2",
  OTP_ORDER: "1bdd523346d347dad489cfba0dbad7fd61e7ada9aec2d86cc48a34c80e75f9e4",
  OTP_ORDERS: "e004c3669ad9314e0f13dd8e45194bd1d7a95f814599b1d8484097691817695f",
  OTP_CANCEL: "2bbe9e062809ab7361e9ace2079b0052af7212dbfab8df54ca57e30f2804ac8e",
  OTP_FINISH: "9f20eeef7949ab25efbfab2ec09f31be9569f400a824704dd45534226e1fbf50",
  SMM_CATALOG: "b227758d807f7a371dd14c830bd2dcb3380b1fd3dd592310802d34b956e6e534",
  SMM_SERVICES: "fdfd22bf453564e34d344542d8fd0358f9732db382ec19a3708c48e108e70d2f",
  SMM_ORDER: "61e14a2901c646190c86dd35902f65f2685af6403b967df8938ac5f8fc2cd00a",
  SMM_ORDERS: "3b98628bd33c18c7683dc7f0c007f71b46b59506ba7219f231bf6b99cca7e54e",
  SMM_REFILL: "ffe21187c1b1e772cb467167fc19857d17024525188fa98fe4736632d4b62110",
  SMM_CANCEL: "44fe56d4cdcd565ba46904101b085fb0fb4d713060ad42e91450280d7b232302",
  GMAIL_STOCK: "409cc7902b0cf6806157bd03ef977935274fac031ab6756923a26a5d588ea9b1",
  GMAIL_ORDERS: "c10aba27015a6c45f87a670e9e183f502d5a6124a9a986c90b3f5894aa6f7fac",
  GMAIL_ORDER: "06d3334166b76bb4fab046bc8c5385716f35e8672e7ab52e210920c8decb261a",
  GMAIL_CANCEL: "61c17e377392c4365e3a4c6ef73b4ae3e1b21219a15d3c9770338249e9bbb20d",
  DEPOSIT_BONUS: "dd47545638e9d00b8f239da4a37a0165f09fe197496f289c4c38c203bf83f4fe",
  DEPOSITS: "ea20e098028e471f971a98e41cce31bdc6550377dacb7f7ba68f156c247097f6",
  DEPOSIT_DETAIL: "ba8decd8b74b488134cf2fcbce03c89c763d86ce0ba9ef523a663220eb1ffac2",
  DEPOSIT_CREATE: "e2ab0779b64b7840e0ca835aee574db71e510dd52951250a502dc5b98daabf08",
  DEPOSIT_CANCEL: "5400165667507a4ce36edc51aa92c443cfc1bee6fe4dd670777bb1a89152a12e"
};

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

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

function parseRedisValue(raw) {
  if (!raw) return null;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  }
  return raw;
}

function getAccountCacheKey(email) {
  const hash = crypto.createHash("sha256").update(String(email).trim().toLowerCase()).digest("hex");
  return redisKey(`auth:${hash}`);
}

async function getCachedAuth(email) {
  if (!email) return null;
  const client = getRedisClient();
  if (!client) return null;
  const raw = await client.get(getAccountCacheKey(email));
  const parsed = parseRedisValue(raw);
  if (!parsed || typeof parsed !== "object" || !parsed.accessToken) return null;
  return parsed;
}

async function setCachedAuth(email, payload) {
  if (!email || !payload?.accessToken) return;
  const client = getRedisClient();
  if (!client) return;
  await client.set(getAccountCacheKey(email), JSON.stringify(payload), { ex: AUTH_CACHE_TTL_SECONDS });
}

async function clearCachedAuth(email) {
  if (!email) return;
  const client = getRedisClient();
  if (!client) return;
  await client.del(getAccountCacheKey(email));
}

async function saveSessionById(sessionId, sessionPayload) {
  const client = getRedisClient();
  if (!client || !sessionId) return;
  await client.set(redisKey(`session:${sessionId}`), JSON.stringify(sessionPayload), {
    ex: SESSION_CACHE_TTL_SECONDS
  });
}

async function getSessionById(sessionId) {
  if (!sessionId) return null;
  const client = getRedisClient();
  if (!client) return null;
  const raw = await client.get(redisKey(`session:${String(sessionId).trim()}`));
  const parsed = parseRedisValue(raw);
  if (!parsed || typeof parsed !== "object" || !parsed.accessToken) return null;
  return parsed;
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

async function fetchBoundedResponse(rawUrl, init = {}, redirectCount = 0) {
  if (redirectCount > 5) {
    const err = new Error("Terlalu banyak pengalihan URL");
    err.statusCode = 400;
    throw err;
  }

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
      return fetchBoundedResponse(nextUrl, init, redirectCount + 1);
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

function decodeSeroval(node, refs = new Map()) {
  if (node === null || typeof node !== "object") return node;
  if (node.t === 4) return refs.get(node.i);
  if (node.t === 0 || node.t === 1) return node.s;
  if (node.t === 2) {
    if (node.s === 0) return null;
    if (node.s === 1) return undefined;
    if (node.s === 2) return true;
    if (node.s === 3) return false;
    return node.s;
  }
  if (node.t === 9) {
    const arr = [];
    if (node.i !== undefined) refs.set(node.i, arr);
    for (const item of node.a || []) arr.push(decodeSeroval(item, refs));
    return arr;
  }
  if (node.t === 10 || node.t === 11) {
    const obj = {};
    if (node.i !== undefined) refs.set(node.i, obj);
    const keys = node.p?.k || [];
    const vals = node.p?.v || [];
    for (let idx = 0; idx < keys.length; idx++) {
      obj[keys[idx]] = decodeSeroval(vals[idx], refs);
    }
    return obj;
  }
  return node.s !== undefined ? node.s : node;
}

function encodeSerovalNode(val, state = { nextId: 0 }) {
  if (val === null) return { t: 2, s: 0 };
  if (val === undefined) return { t: 2, s: 1 };
  if (val === true) return { t: 2, s: 2 };
  if (val === false) return { t: 2, s: 3 };
  if (typeof val === "number") return { t: 0, s: val };
  if (typeof val === "string") return { t: 1, s: val };
  if (Array.isArray(val)) {
    const id = state.nextId++;
    return { t: 9, i: id, a: val.map((item) => encodeSerovalNode(item, state)), o: 0 };
  }
  if (typeof val === "object") {
    const id = state.nextId++;
    const keys = Object.keys(val).filter((k) => val[k] !== undefined);
    const vals = keys.map((k) => encodeSerovalNode(val[k], state));
    return { t: 10, i: id, p: { k: keys, v: vals }, o: 0 };
  }
  return { t: 1, s: String(val) };
}

function encodeSerovalRoot(dataObj) {
  return JSON.stringify({
    t: encodeSerovalNode({ data: dataObj }),
    f: 63,
    m: []
  });
}

class OtpOrcaClient {
  constructor(email = "", password = "", accessToken = "", sessionId = "") {
    this.email = email ? String(email).trim() : "";
    this.password = password ? String(password) : "";
    this.accessToken = accessToken ? String(accessToken).trim() : null;
    this.sessionId = sessionId ? String(sessionId).trim() : "";
    this.user = null;
    this.cookieStr = "";
    this.siteMeta = null;
    this.lastTtfbMs = 0;
  }

  async persistAuthCache() {
    if (!this.accessToken) return;
    const payload = {
      sessionId: this.sessionId || crypto.randomUUID(),
      email: this.email || "",
      accessToken: this.accessToken,
      user: this.user || null,
      cookieStr: this.cookieStr || "",
      siteMeta: this.siteMeta || null
    };
    this.sessionId = payload.sessionId;
    if (this.email) {
      await setCachedAuth(this.email, payload);
    }
    await saveSessionById(this.sessionId, payload);
  }

  async initSession(forceRefresh = false) {
    if (!forceRefresh && this.siteMeta && this.cookieStr) return this.siteMeta;
    const fetched = await fetchBoundedResponse(`${BASE_URL}/dashboard`, {
      headers: { "User-Agent": UA }
    });
    this.lastTtfbMs += fetched.ttfbMs;
    const html = fetched.text;
    const setCookies = fetched.res.headers.getSetCookie ? fetched.res.headers.getSetCookie() : [];
    const freshCookie = setCookies.map((c) => c.split(";")[0]).join("; ");
    if (freshCookie) {
      this.cookieStr = freshCookie;
    }
    this.siteMeta = {
      site_name: html.match(/siteName:"([^"]*)"/)?.[1] || "OTP Orca",
      announcement: html.match(/announcement:"([^"]*)"/)?.[1] || null
    };
    if (this.accessToken) {
      await this.persistAuthCache();
    }
    return this.siteMeta;
  }

  async register(email, password, displayName = "Vamx User", referralCode = "") {
    const cleanEmail = email ? String(email).trim() : "";
    const cleanPass = password ? String(password) : "";
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanPass.length < 6) {
      const err = new Error("Parameter 'email' valid dan 'password' (minimal 6 karakter) wajib diisi");
      err.statusCode = 400;
      throw err;
    }

    const userMeta = { display_name: String(displayName || "Vamx User").trim() };
    if (referralCode) userMeta.referral_code = String(referralCode).trim();

    const fetched = await fetchBoundedResponse(`${SUPA_URL}/auth/v1/signup`, {
      method: "POST",
      headers: {
        apikey: SUPA_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        email: cleanEmail,
        password: cleanPass,
        data: userMeta
      })
    });
    this.lastTtfbMs += fetched.ttfbMs;

    const data = JSON.parse(fetched.text);
    if (!fetched.res.ok || data.error_code) {
      const err = new Error(data.msg || data.error_description || data.message || "Register otporca.store gagal");
      err.statusCode = fetched.res.status >= 400 && fetched.res.status < 500 ? fetched.res.status : 400;
      throw err;
    }

    return {
      registered: true,
      user_id: data.id || data.user?.id || null,
      email: data.email || data.user?.email || cleanEmail,
      confirmation_sent_at: data.confirmation_sent_at || null,
      note: "Cek inbox/spam email untuk klik link konfirmasi sebelum login."
    };
  }

  async login(forceFresh = false) {
    if (!forceFresh && this.accessToken) {
      if (!this.cookieStr || !this.siteMeta) {
        await this.initSession();
      }
      return this.accessToken;
    }

    if (!forceFresh && this.sessionId) {
      const savedById = await getSessionById(this.sessionId);
      if (savedById?.accessToken) {
        this.accessToken = savedById.accessToken;
        this.user = savedById.user || null;
        this.cookieStr = savedById.cookieStr || this.cookieStr;
        this.siteMeta = savedById.siteMeta || this.siteMeta;
        if (!this.email && savedById.email) this.email = savedById.email;
        if (!this.cookieStr || !this.siteMeta) {
          await this.initSession();
        }
        return this.accessToken;
      }
    }

    if (!forceFresh && this.email) {
      const cached = await getCachedAuth(this.email);
      if (cached?.accessToken) {
        this.accessToken = cached.accessToken;
        this.sessionId = cached.sessionId || this.sessionId;
        this.user = cached.user || null;
        this.cookieStr = cached.cookieStr || this.cookieStr;
        this.siteMeta = cached.siteMeta || this.siteMeta;
        if (!this.cookieStr || !this.siteMeta) {
          await this.initSession();
        }
        return this.accessToken;
      }
    }

    if (!this.email || !this.password) {
      const err = new Error("Parameter 'email' dan 'password' (atau 'sessionId'/'accessToken') wajib diisi");
      err.statusCode = 400;
      throw err;
    }

    await this.initSession(forceFresh);
    const fetched = await fetchBoundedResponse(`${SUPA_URL}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: {
        apikey: SUPA_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ email: this.email, password: this.password })
    });
    this.lastTtfbMs += fetched.ttfbMs;

    const data = JSON.parse(fetched.text);
    if (!fetched.res.ok || !data.access_token) {
      const err = new Error(data.error_description || data.msg || "Login akun OTP Orca gagal");
      err.statusCode = fetched.res.status >= 400 && fetched.res.status < 500 ? fetched.res.status : 401;
      throw err;
    }

    this.accessToken = data.access_token;
    this.user = data.user || null;
    await this.persistAuthCache();
    return this.accessToken;
  }

  async callServerFn(fnHash, method = "GET", dataObj = null, retried = false) {
    await this.login(false);

    let url = `${BASE_URL}/_serverFn/${fnHash}`;
    const headers = {
      "User-Agent": UA,
      Accept: "application/json",
      "x-tsr-serverfn": "true",
      Authorization: `Bearer ${this.accessToken}`,
      Cookie: this.cookieStr,
      Referer: `${BASE_URL}/dashboard`
    };
    const fetchOpts = { method, headers };

    if (method === "GET" && dataObj) {
      url += `?payload=${encodeURIComponent(encodeSerovalRoot(dataObj))}`;
    } else if (method === "POST") {
      headers["Content-Type"] = "application/json";
      fetchOpts.body = encodeSerovalRoot(dataObj || {});
    }

    const fetched = await fetchBoundedResponse(url, fetchOpts);
    this.lastTtfbMs += fetched.ttfbMs;

    if (!retried && this.email && this.password && (fetched.res.status === 401 || fetched.res.status === 403)) {
      await clearCachedAuth(this.email);
      this.accessToken = null;
      await this.login(true);
      return this.callServerFn(fnHash, method, dataObj, true);
    }

    const json = JSON.parse(fetched.text);
    const decoded = decodeSeroval(json);
    if (decoded?.error) {
      const msg = decoded.error.message || "Permintaan ditolak oleh server OTP Orca";
      if (!retried && this.email && this.password && /auth|token|jwt|session|unauthorized/i.test(msg)) {
        await clearCachedAuth(this.email);
        this.accessToken = null;
        await this.login(true);
        return this.callServerFn(fnHash, method, dataObj, true);
      }
      const err = new Error(msg);
      err.statusCode = 400;
      throw err;
    }
    return decoded?.result;
  }

  async getPublicCatalog() {
    const meta = await this.initSession();
    const homeFetched = await fetchBoundedResponse(`${BASE_URL}/`, {
      headers: { "User-Agent": UA }
    });
    this.lastTtfbMs += homeFetched.ttfbMs;
    const homeHtml = homeFetched.text;
    const services = [];
    const cardRegex =
      /<a\s+class="app-card"[^>]*>[\s\S]*?<img\s+src="([^"]+)"[^>]*>[\s\S]*?<span>([^<]+)<\/span><\/a>/g;
    for (const m of homeHtml.matchAll(cardRegex)) {
      services.push({ name: m[2].trim(), icon: m[1].replace(/&amp;/g, "&") });
    }
    return {
      ...meta,
      payment_methods: ["QRIS", "Crypto"],
      total_services: services.length,
      services
    };
  }

  async getProfile() {
    await this.login(false);
    let userId = this.user?.id;
    if (!userId && this.accessToken) {
      const uFetched = await fetchBoundedResponse(`${SUPA_URL}/auth/v1/user`, {
        headers: {
          apikey: SUPA_KEY,
          Authorization: `Bearer ${this.accessToken}`
        }
      });
      this.lastTtfbMs += uFetched.ttfbMs;
      const uData = JSON.parse(uFetched.text);
      userId = uData?.id || null;
      if (uData?.id) {
        this.user = uData;
        await this.persistAuthCache();
      }
    }

    if (!userId) {
      const err = new Error("Data pengguna tidak ditemukan");
      err.statusCode = 401;
      throw err;
    }

    const fetched = await fetchBoundedResponse(
      `${SUPA_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=*`,
      {
        headers: {
          apikey: SUPA_KEY,
          Authorization: `Bearer ${this.accessToken}`
        }
      }
    );
    this.lastTtfbMs += fetched.ttfbMs;
    const rows = JSON.parse(fetched.text);
    if (!fetched.res.ok) {
      const err = new Error(rows?.message || "Gagal mengambil profil");
      err.statusCode = 400;
      throw err;
    }
    return Array.isArray(rows) ? rows[0] || null : rows;
  }

  getOtpServices(provider = "") {
    return this.callServerFn(FN.OTP_SERVICES, "GET", provider ? { provider } : null);
  }

  getOtpPrices(service = "wa", provider = "") {
    const payload = provider ? { provider, service } : { service };
    return this.callServerFn(FN.OTP_PRICES, "GET", payload);
  }

  orderOtp({ provider = "", service, country, option }) {
    const payload = { service, country: Number(country) };
    if (provider) payload.provider = provider;
    if (option !== undefined && option !== null && option !== "") payload.option = Number(option);
    return this.callServerFn(FN.OTP_ORDER, "POST", payload);
  }

  getOtpOrders() {
    return this.callServerFn(FN.OTP_ORDERS, "GET");
  }

  cancelOtpOrder(id) {
    return this.callServerFn(FN.OTP_CANCEL, "POST", { id });
  }

  finishOtpOrder(id) {
    return this.callServerFn(FN.OTP_FINISH, "POST", { id });
  }

  getSmmCatalog() {
    return this.callServerFn(FN.SMM_CATALOG, "GET");
  }

  getSmmServices(category) {
    return this.callServerFn(FN.SMM_SERVICES, "GET", { category });
  }

  searchSmm(q) {
    return this.callServerFn(FN.SMM_SERVICES, "GET", { q });
  }

  orderSmm(payload) {
    return this.callServerFn(FN.SMM_ORDER, "POST", payload);
  }

  getSmmOrders() {
    return this.callServerFn(FN.SMM_ORDERS, "GET");
  }

  refillSmmOrder(id) {
    return this.callServerFn(FN.SMM_REFILL, "POST", { id });
  }

  cancelSmmOrder(id) {
    return this.callServerFn(FN.SMM_CANCEL, "POST", { id });
  }

  getGmailStock() {
    return this.callServerFn(FN.GMAIL_STOCK, "GET");
  }

  getGmailOrders() {
    return this.callServerFn(FN.GMAIL_ORDERS, "GET");
  }

  orderGmail({ requestId = crypto.randomUUID(), quotedPrice }) {
    return this.callServerFn(FN.GMAIL_ORDER, "POST", {
      requestId,
      quotedPrice: Number(quotedPrice)
    });
  }

  cancelGmailOrder(id) {
    return this.callServerFn(FN.GMAIL_CANCEL, "POST", { id });
  }

  getDepositBonusSettings() {
    return this.callServerFn(FN.DEPOSIT_BONUS, "GET");
  }

  getDeposits() {
    return this.callServerFn(FN.DEPOSITS, "GET");
  }

  getDepositDetail(id) {
    return this.callServerFn(FN.DEPOSIT_DETAIL, "GET", { id });
  }

  createDeposit(amount) {
    return this.callServerFn(FN.DEPOSIT_CREATE, "POST", { amount: Number(amount) });
  }

  cancelDeposit(id) {
    return this.callServerFn(FN.DEPOSIT_CANCEL, "POST", { id });
  }
}

function buildClientFromInput(input) {
  const email = input?.email ? String(input.email).trim() : "";
  const password = input?.password !== undefined ? String(input.password) : "";
  const accessToken = input?.accessToken ? String(input.accessToken).trim() : "";
  const sessionId = input?.sessionId ? String(input.sessionId).trim() : "";
  return new OtpOrcaClient(email, password, accessToken, sessionId);
}

function parseJsonObjectParam(rawVal, fieldName) {
  if (!rawVal) return null;
  if (typeof rawVal === "object" && !Array.isArray(rawVal)) return rawVal;
  if (typeof rawVal === "string") {
    try {
      const parsed = JSON.parse(rawVal);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed;
      }
    } catch {
      const err = new Error(`Parameter '${fieldName}' harus berupa format JSON objek yang valid`);
      err.statusCode = 400;
      throw err;
    }
  }
  const err = new Error(`Parameter '${fieldName}' tidak valid`);
  err.statusCode = 400;
  throw err;
}

function handleError(res, routeTag, err) {
  console.error(`[${routeTag}]`, err.message);
  const statusCode = err.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500;
  const message =
    statusCode < 500 && err.message
      ? err.message
      : "Terjadi kesalahan saat memproses permintaan ke OTP Orca";

  return res.status(statusCode).json({
    status: false,
    creator: "Vanzz Ryuichi",
    error: message
  });
}

module.exports = function (app) {
  app.get("/api/otporca/public/catalog", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const data = await client.getPublicCatalog();
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/public/catalog", err);
    }
  });

  app.get("/api/otporca/auth/register", async (req, res) => {
    try {
      const { email, password, name, referralCode } = req.query;
      const client = new OtpOrcaClient();
      const data = await client.register(
        email,
        password,
        name ? String(name).trim() : "Vamx User",
        referralCode ? String(referralCode).trim() : ""
      );
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/auth/register", err);
    }
  });

  app.get("/api/otporca/account/profile", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const data = await client.getProfile();
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/account/profile", err);
    }
  });

  app.get("/api/otporca/otp/services", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const provider = req.query?.provider ? String(req.query.provider).trim() : "";
      const data = await client.getOtpServices(provider);
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/otp/services", err);
    }
  });

  app.get("/api/otporca/otp/prices", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const service = req.query?.service ? String(req.query.service).trim() : "wa";
      const provider = req.query?.provider ? String(req.query.provider).trim() : "";
      const data = await client.getOtpPrices(service, provider);
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/otp/prices", err);
    }
  });

  app.get("/api/otporca/otp/order", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const service = req.query?.service ? String(req.query.service).trim() : "";
      const country = Number(req.query?.country);
      const option = req.query?.option !== undefined && req.query?.option !== "" ? Number(req.query.option) : undefined;
      const provider = req.query?.provider ? String(req.query.provider).trim() : "";

      if (!service || !Number.isFinite(country) || country <= 0) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'service' dan 'country' wajib diisi"
        });
      }

      const data = await client.orderOtp({ provider, service, country, option });
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/otp/order", err);
    }
  });

  app.get("/api/otporca/otp/orders", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const data = await client.getOtpOrders();
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/otp/orders", err);
    }
  });

  app.get("/api/otporca/otp/finish", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const orderId = req.query?.orderId ? String(req.query.orderId).trim() : req.query?.id ? String(req.query.id).trim() : "";
      if (!orderId) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'orderId' wajib diisi"
        });
      }
      const data = await client.finishOtpOrder(orderId);
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/otp/finish", err);
    }
  });

  app.get("/api/otporca/otp/cancel", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const orderId = req.query?.orderId ? String(req.query.orderId).trim() : req.query?.id ? String(req.query.id).trim() : "";
      if (!orderId) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'orderId' wajib diisi"
        });
      }
      const data = await client.cancelOtpOrder(orderId);
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/otp/cancel", err);
    }
  });

  app.get("/api/otporca/smm/catalog", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const data = await client.getSmmCatalog();
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/smm/catalog", err);
    }
  });

  app.get("/api/otporca/smm/services", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const category = req.query?.category ? String(req.query.category).trim() : "";
      if (!category) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'category' wajib diisi"
        });
      }
      const data = await client.getSmmServices(category);
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/smm/services", err);
    }
  });

  app.get("/api/otporca/smm/search", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const query = req.query?.q ? String(req.query.q).trim() : req.query?.query ? String(req.query.query).trim() : "";
      if (!query || query.length < 3) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'q' wajib diisi minimal 3 karakter"
        });
      }
      const data = await client.searchSmm(query);
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/smm/search", err);
    }
  });

  app.get("/api/otporca/smm/order", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      let payload;
      if (req.query?.payload) {
        payload = parseJsonObjectParam(req.query.payload, "payload");
      } else {
        const serviceId = req.query?.serviceId ? String(req.query.serviceId).trim() : "";
        const link = req.query?.link ? String(req.query.link).trim() : "";
        const quantity = req.query?.quantity !== undefined ? Number(req.query.quantity) : undefined;
        if (!serviceId) {
          return res.status(400).json({
            status: false,
            creator: "Vanzz Ryuichi",
            error: "Parameter 'payload' (JSON) atau 'serviceId' wajib diisi"
          });
        }
        payload = { serviceId };
        if (link) payload.link = link;
        if (quantity !== undefined && Number.isFinite(quantity)) payload.quantity = quantity;
      }
      const data = await client.orderSmm(payload);
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/smm/order", err);
    }
  });

  app.get("/api/otporca/smm/orders", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const data = await client.getSmmOrders();
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/smm/orders", err);
    }
  });

  app.get("/api/otporca/smm/refill", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const orderId = req.query?.orderId ? String(req.query.orderId).trim() : req.query?.id ? String(req.query.id).trim() : "";
      if (!orderId) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'orderId' wajib diisi"
        });
      }
      const data = await client.refillSmmOrder(orderId);
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/smm/refill", err);
    }
  });

  app.get("/api/otporca/smm/cancel", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const orderId = req.query?.orderId ? String(req.query.orderId).trim() : req.query?.id ? String(req.query.id).trim() : "";
      if (!orderId) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'orderId' wajib diisi"
        });
      }
      const data = await client.cancelSmmOrder(orderId);
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/smm/cancel", err);
    }
  });

  app.get("/api/otporca/gmail/stock", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const data = await client.getGmailStock();
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/gmail/stock", err);
    }
  });

  app.get("/api/otporca/gmail/orders", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const data = await client.getGmailOrders();
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/gmail/orders", err);
    }
  });

  app.get("/api/otporca/gmail/order", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const quotedPrice = Number(req.query?.quotedPrice);
      const requestId = req.query?.requestId ? String(req.query.requestId).trim() : crypto.randomUUID();
      if (!Number.isFinite(quotedPrice) || quotedPrice <= 0) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'quotedPrice' (> 0) wajib diisi"
        });
      }
      const data = await client.orderGmail({ requestId, quotedPrice });
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/gmail/order", err);
    }
  });

  app.get("/api/otporca/gmail/cancel", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const orderId = req.query?.orderId ? String(req.query.orderId).trim() : req.query?.id ? String(req.query.id).trim() : "";
      if (!orderId) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'orderId' wajib diisi"
        });
      }
      const data = await client.cancelGmailOrder(orderId);
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/gmail/cancel", err);
    }
  });

  app.get("/api/otporca/deposit/bonus", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const data = await client.getDepositBonusSettings();
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/deposit/bonus", err);
    }
  });

  app.get("/api/otporca/deposit/list", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const data = await client.getDeposits();
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/deposit/list", err);
    }
  });

  app.get("/api/otporca/deposit/detail", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const depositId = req.query?.depositId ? String(req.query.depositId).trim() : req.query?.id ? String(req.query.id).trim() : "";
      if (!depositId) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'depositId' wajib diisi"
        });
      }
      const data = await client.getDepositDetail(depositId);
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/deposit/detail", err);
    }
  });

  app.get("/api/otporca/deposit/create", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const amount = Number(req.query?.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'amount' (> 0) wajib diisi"
        });
      }
      const data = await client.createDeposit(amount);
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/deposit/create", err);
    }
  });

  app.get("/api/otporca/deposit/cancel", async (req, res) => {
    try {
      const client = buildClientFromInput(req.query);
      const depositId = req.query?.depositId ? String(req.query.depositId).trim() : req.query?.id ? String(req.query.id).trim() : "";
      if (!depositId) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'depositId' wajib diisi"
        });
      }
      const data = await client.cancelDeposit(depositId);
      return res.json({ status: true, creator: "Vanzz Ryuichi", data });
    } catch (err) {
      return handleError(res, "/api/otporca/deposit/cancel", err);
    }
  });
};

/**
Example:
/api/otporca/public/catalog?
/api/otporca/auth/register?email=user@example.com&password=secret&name=User
/api/otporca/account/profile?email=user@example.com&password=secret
/api/otporca/otp/services?email=user@example.com&password=secret
/api/otporca/otp/prices?email=user@example.com&password=secret&service=wa
/api/otporca/otp/order?email=user@example.com&password=secret&service=wa&country=6
/api/otporca/otp/orders?email=user@example.com&password=secret
/api/otporca/otp/finish?email=user@example.com&password=secret&orderId=ORDER_ID
/api/otporca/otp/cancel?email=user@example.com&password=secret&orderId=ORDER_ID
/api/otporca/smm/catalog?email=user@example.com&password=secret
/api/otporca/smm/services?email=user@example.com&password=secret&category=CAT_ID
/api/otporca/smm/search?email=user@example.com&password=secret&q=followers
/api/otporca/smm/order?email=user@example.com&password=secret&serviceId=101&link=https://example.com&quantity=100
/api/otporca/smm/orders?email=user@example.com&password=secret
/api/otporca/smm/refill?email=user@example.com&password=secret&orderId=ORDER_ID
/api/otporca/smm/cancel?email=user@example.com&password=secret&orderId=ORDER_ID
/api/otporca/gmail/stock?email=user@example.com&password=secret
/api/otporca/gmail/orders?email=user@example.com&password=secret
/api/otporca/gmail/order?email=user@example.com&password=secret&quotedPrice=5000
/api/otporca/gmail/cancel?email=user@example.com&password=secret&orderId=ORDER_ID
/api/otporca/deposit/bonus?email=user@example.com&password=secret
/api/otporca/deposit/list?email=user@example.com&password=secret
/api/otporca/deposit/detail?email=user@example.com&password=secret&depositId=DEP_ID
/api/otporca/deposit/create?email=user@example.com&password=secret&amount=10000
/api/otporca/deposit/cancel?email=user@example.com&password=secret&depositId=DEP_ID
*/
