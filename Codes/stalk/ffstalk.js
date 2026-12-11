/**
Name: Free Fire Stalk
©: Zenpic
Note: Error Fix Sndri😹
*/

const axios = require("axios");
const dns = require("dns").promises;
const net = require("net");

const MAX_BYTES = 50 * 1024 * 1024;
const BASE_URL = "https://adenpedia.my.id/update01/info.php";
const REFERER = "https://adenpedia.my.id/update01/";
const USER_AGENT =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36";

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

const toDate = (ts) => {
  const n = Number(ts);
  if (!n) return null;
  return new Date(n * 1000).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });
};

const cleanGender = (v) => (v ? String(v).replace("Gender_", "") : null);
const cleanLang = (v) => (v ? String(v).replace("Language_", "") : null);
const cleanMode = (v) => (v ? String(v).replace("ModePrefer_", "") : null);
const cleanRankShow = (v) => (v ? String(v).replace("RankShow_", "") : null);

async function fetchJsonBounded(rawUrl, headers = {}, redirectCount = 0) {
  if (redirectCount > 5) {
    const err = new Error("Terlalu banyak pengalihan URL");
    err.statusCode = 400;
    throw err;
  }

  const safeUrl = await validateTargetUrl(rawUrl);
  const startTime = Date.now();

  const res = await axios.get(safeUrl, {
    headers,
    responseType: "arraybuffer",
    maxContentLength: MAX_BYTES,
    maxBodyLength: MAX_BYTES,
    maxRedirects: 0,
    validateStatus: (status) => status >= 100 && status < 600
  });

  if (res.status >= 300 && res.status < 400) {
    const loc = res.headers?.location;
    if (!loc) {
      return { status: res.status, data: null, ttfbMs: Date.now() - startTime };
    }
    const nextUrl = new URL(loc, safeUrl).toString();
    return fetchJsonBounded(nextUrl, headers, redirectCount + 1);
  }

  const ttfbMs = Date.now() - startTime;
  const buf = Buffer.from(res.data || []);
  if (buf.length > MAX_BYTES) {
    const err = new Error("Ukuran respons melebihi batas maksimum 50 MB");
    err.statusCode = 413;
    throw err;
  }

  if (res.status < 200 || res.status >= 300) {
    const err = new Error(`Gagal mengambil data akun Free Fire (HTTP ${res.status})`);
    err.statusCode = res.status >= 400 && res.status < 500 ? res.status : 502;
    throw err;
  }

  let parsed = null;
  try {
    parsed = JSON.parse(buf.toString("utf8"));
  } catch {
    parsed = null;
  }

  return { status: res.status, data: parsed, ttfbMs };
}

async function cekUidFF(uid, options = {}) {
  const id = String(uid || "").trim();

  if (!id) {
    const err = new Error("Parameter 'uid' wajib diisi");
    err.statusCode = 400;
    throw err;
  }

  if (!/^\d{5,15}$/.test(id)) {
    const err = new Error("UID tidak valid, harus berupa angka 5-15 digit");
    err.statusCode = 400;
    throw err;
  }

  const headers = {
    "user-agent": USER_AGENT,
    accept: "*/*",
    "accept-language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
    referer: REFERER,
    "sec-fetch-site": "same-origin",
    "sec-fetch-mode": "cors",
    "sec-fetch-dest": "empty"
  };

  if (options.cookie) {
    headers.cookie = String(options.cookie).trim();
  }

  const targetUrl = new URL(BASE_URL);
  targetUrl.searchParams.set("uid", id);

  const { data, ttfbMs } = await fetchJsonBounded(targetUrl.toString(), headers);

  if (!data || typeof data !== "object" || !data.basicInfo) {
    const err = new Error("UID tidak ditemukan atau respons tidak valid");
    err.statusCode = 404;
    throw err;
  }

  const b = data.basicInfo || {};
  const s = data.socialInfo || {};
  const p = data.profileInfo || {};
  const c = data.creditScoreInfo || {};

  const result = {
    uid: b.accountId ?? id,
    nickname: b.nickname ?? null,
    region: b.region ?? null,
    level: b.level ?? null,
    exp: b.exp ?? null,
    likes: b.liked ?? null,
    rank: b.rank ?? null,
    rankingPoints: b.rankingPoints ?? null,
    maxRank: b.maxRank ?? null,
    csRank: b.csRank ?? null,
    csMaxRank: b.csMaxRank ?? null,
    seasonId: b.seasonId ?? null,
    releaseVersion: b.releaseVersion ?? null,
    badgeId: b.badgeId ?? null,
    headPic: b.headPic ?? null,
    title: b.title ?? null,
    primeLevel: b.primeInfo ? b.primeInfo.primeLevel : null,
    createdAt: toDate(b.createAt),
    lastLoginAt: toDate(b.lastLoginAt),
    gender: cleanGender(s.gender),
    language: cleanLang(s.language),
    modePrefer: cleanMode(s.modePrefer),
    rankShow: cleanRankShow(s.rankShow),
    signature: s.signature || null,
    avatarId: p.avatarId ?? null,
    clothes: p.clothes || [],
    weaponSkins: b.weaponSkinShows || [],
    diamondCost: data.diamondCostRes ? data.diamondCostRes.diamondCost : null,
    creditScore: c.creditScore ?? null,
    guild: data.clanBasicInfo && Object.keys(data.clanBasicInfo).length ? data.clanBasicInfo : null,
    pet: data.petInfo && Object.keys(data.petInfo).length ? data.petInfo : null
  };

  return { result, ttfbMs };
}

module.exports = function (app) {
  const handler = async (req, res) => {
    try {
      const uid = req.query?.uid || req.query?.id || req.query?.q || "";
      const cookie = req.query?.cookie || "";
      const { result } = await cekUidFF(uid, { cookie });

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        query: { uid: String(uid).trim() },
        result
      });
    } catch (err) {
      console.error("[/vsunseeV8/ff/stalk]", err.message);
      const statusCode =
        err.statusCode && Number.isInteger(err.statusCode) && err.statusCode >= 400 && err.statusCode < 600
          ? err.statusCode
          : 500;
      const message =
        statusCode < 500 && err.message
          ? err.message
          : "Terjadi kesalahan saat mengecek profil UID Free Fire";

      return res.status(statusCode).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: message
      });
    }
  };

  app.get("/api/ff/stalk", handler);
  app.get("/api/freefire/stalk", handler);
};


/**
Example:
/api/ff/stalk?uid=728128574
*/