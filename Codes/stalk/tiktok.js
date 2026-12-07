/**
 * TikTok Stalk
 * Base: tiktok(.)com
 * Saluran: https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35
 * Note: error fix sendiri 😹
 */

const axios = require("axios");
const path = require("node:path");
const dns = require("dns").promises;
const net = require("net");

const MAX_BYTES = 50 * 1024 * 1024;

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

function normalizeUsername(input) {
  if (!input || typeof input !== "string") return "";
  let cleaned = input.trim();
  const urlMatch = cleaned.match(/tiktok\.com\/@([^/?#]+)/i);
  if (urlMatch && urlMatch[1]) {
    cleaned = urlMatch[1];
  }
  return cleaned.replace(/^@+/, "").trim();
}

function pickAvatarUrl(userObj) {
  if (!userObj || typeof userObj !== "object") return null;
  return (
    userObj.avatarLarger ||
    userObj.avatarMedium ||
    userObj.avatarThumb ||
    null
  );
}

function extractRehydrationJson(html) {
  if (typeof html !== "string" || !html) return null;

  const rehydrationMatch = html.match(
    /<script[^>]*id=["']__UNIVERSAL_DATA_FOR_REHYDRATION__["'][^>]*>([\s\S]*?)<\/script>/i
  );
  if (rehydrationMatch && rehydrationMatch[1]) {
    try {
      return JSON.parse(rehydrationMatch[1].trim());
    } catch (_) {}
  }

  const sigiMatch = html.match(
    /<script[^>]*id=["']SIGI_STATE["'][^>]*>([\s\S]*?)<\/script>/i
  );
  if (sigiMatch && sigiMatch[1]) {
    try {
      return JSON.parse(sigiMatch[1].trim());
    } catch (_) {}
  }

  const inlineJsonMatch = html.match(
    /window\[['"]_SSR_HYDRATED_DATA['"]\]\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/i
  );
  if (inlineJsonMatch && inlineJsonMatch[1]) {
    try {
      return JSON.parse(inlineJsonMatch[1].trim());
    } catch (_) {}
  }

  return null;
}

function decodeHtmlEntities(str) {
  if (typeof str !== "string") return str;
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function extractProfileFromHtml(html, username) {
  const parsed = extractRehydrationJson(html);
  const scope =
    parsed && parsed.__DEFAULT_SCOPE__ && typeof parsed.__DEFAULT_SCOPE__ === "object"
      ? parsed.__DEFAULT_SCOPE__
      : null;

  const userDetail =
    scope && scope["webapp.user-detail"] && typeof scope["webapp.user-detail"] === "object"
      ? scope["webapp.user-detail"]
      : null;

  const userInfo =
    userDetail && userDetail.userInfo && typeof userDetail.userInfo === "object"
      ? userDetail.userInfo
      : null;

  const user = userInfo && userInfo.user ? userInfo.user : null;
  const stats = userInfo && userInfo.stats ? userInfo.stats : null;

  if (user || stats) {
    return {
      username: (user && user.uniqueId) || username,
      user_id: user && user.id ? String(user.id) : null,
      sec_uid: user && user.secUid ? String(user.secUid) : null,
      nickname: user && typeof user.nickname === "string" ? user.nickname : null,
      bio: user && typeof user.signature === "string" ? user.signature : null,
      avatar_url: pickAvatarUrl(user),
      verified: Boolean(user && user.verified),
      followers_count:
        stats && typeof stats.followerCount === "number" ? stats.followerCount : null,
      following_count:
        stats && typeof stats.followingCount === "number" ? stats.followingCount : null,
      likes_count:
        stats && typeof stats.heartCount === "number" ? stats.heartCount : null,
      video_count:
        stats && typeof stats.videoCount === "number" ? stats.videoCount : null
    };
  }

  const sigiUserModule =
    parsed && parsed.UserModule && typeof parsed.UserModule === "object"
      ? parsed.UserModule
      : null;
  if (sigiUserModule && sigiUserModule.users && sigiUserModule.stats) {
    const key =
      Object.keys(sigiUserModule.users).find(
        (k) => k.toLowerCase() === username.toLowerCase()
      ) || Object.keys(sigiUserModule.users)[0];

    const u = key ? sigiUserModule.users[key] : null;
    const s = key ? sigiUserModule.stats[key] : null;

    if (u || s) {
      return {
        username: (u && u.uniqueId) || username,
        user_id: u && u.id ? String(u.id) : null,
        sec_uid: u && u.secUid ? String(u.secUid) : null,
        nickname: u && typeof u.nickname === "string" ? u.nickname : null,
        bio: u && typeof u.signature === "string" ? u.signature : null,
        avatar_url: pickAvatarUrl(u),
        verified: Boolean(u && u.verified),
        followers_count:
          s && typeof s.followerCount === "number" ? s.followerCount : null,
        following_count:
          s && typeof s.followingCount === "number" ? s.followingCount : null,
        likes_count: s && typeof s.heartCount === "number" ? s.heartCount : null,
        video_count: s && typeof s.videoCount === "number" ? s.videoCount : null
      };
    }
  }

  const ogTitleMatch =
    typeof html === "string"
      ? html.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']*)["']/i)
      : null;
  const ogDescMatch =
    typeof html === "string"
      ? html.match(/<meta[^>]*property=["']og:description["'][^>]*content=["']([^"']*)["']/i)
      : null;
  const ogImageMatch =
    typeof html === "string"
      ? html.match(/<meta[^>]*property=["']og:image["'][^>]*content=["']([^"']*)["']/i)
      : null;

  const nickname =
    ogTitleMatch && ogTitleMatch[1] ? decodeHtmlEntities(ogTitleMatch[1].trim()) : null;
  const bio =
    ogDescMatch && ogDescMatch[1] ? decodeHtmlEntities(ogDescMatch[1].trim()) : null;
  const avatarUrl =
    ogImageMatch && ogImageMatch[1] ? decodeHtmlEntities(ogImageMatch[1].trim()) : null;

  if (nickname || bio || avatarUrl) {
    return {
      username,
      user_id: null,
      sec_uid: null,
      nickname,
      bio,
      avatar_url: avatarUrl,
      verified: false,
      followers_count: null,
      following_count: null,
      likes_count: null,
      video_count: null
    };
  }

  return null;
}

function extractProfileFromApiJson(payload, username) {
  if (!payload || typeof payload !== "object") return null;

  const userInfo =
    payload.userInfo && typeof payload.userInfo === "object"
      ? payload.userInfo
      : payload.data && payload.data.userInfo && typeof payload.data.userInfo === "object"
      ? payload.data.userInfo
      : null;

  if (!userInfo) return null;

  const user = userInfo.user && typeof userInfo.user === "object" ? userInfo.user : null;
  const stats = userInfo.stats && typeof userInfo.stats === "object" ? userInfo.stats : null;

  if (!user && !stats) return null;

  return {
    username: (user && user.uniqueId) || username,
    user_id: user && user.id ? String(user.id) : null,
    sec_uid: user && user.secUid ? String(user.secUid) : null,
    nickname: user && typeof user.nickname === "string" ? user.nickname : null,
    bio: user && typeof user.signature === "string" ? user.signature : null,
    avatar_url: pickAvatarUrl(user),
    verified: Boolean(user && user.verified),
    followers_count:
      stats && typeof stats.followerCount === "number" ? stats.followerCount : null,
    following_count:
      stats && typeof stats.followingCount === "number" ? stats.followingCount : null,
    likes_count:
      stats && typeof stats.heartCount === "number" ? stats.heartCount : null,
    video_count:
      stats && typeof stats.videoCount === "number" ? stats.videoCount : null
  };
}

function buildCookieHeader(setCookieHeaders) {
  if (!Array.isArray(setCookieHeaders) || setCookieHeaders.length === 0) {
    return "";
  }
  const cookieMap = new Map();
  for (const raw of setCookieHeaders) {
    if (typeof raw === "string") {
      const pair = raw.split(";")[0].trim();
      const eqIdx = pair.indexOf("=");
      if (eqIdx > 0) {
        const name = pair.slice(0, eqIdx).trim();
        const value = pair.slice(eqIdx + 1).trim();
        cookieMap.set(name, value);
      }
    }
  }
  return Array.from(cookieMap.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

function isWafChallengeHtml(html) {
  if (typeof html !== "string" || !html) return false;
  return (
    html.includes("slardar-config") ||
    html.includes("SlardarWAF") ||
    html.includes("waf-aiso") ||
    html.includes("_waf_challenge")
  );
}

async function fetchWithHeaders(url, headers, params, redirectCount = 0) {
  if (redirectCount > 5) {
    const err = new Error("Terlalu banyak pengalihan URL");
    err.statusCode = 400;
    throw err;
  }

  const targetUrl = await validateTargetUrl(url);
  const startTime = Date.now();
  const res = await axios.get(targetUrl, {
    params,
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
      return { res, data: null, ttfbMs: Date.now() - startTime };
    }
    const nextUrl = new URL(loc, targetUrl).toString();
    return fetchWithHeaders(nextUrl, headers, undefined, redirectCount + 1);
  }

  const ttfbMs = Date.now() - startTime;
  const buf = Buffer.from(res.data || []);
  if (buf.length > MAX_BYTES) {
    const err = new Error("Ukuran respons melebihi batas maksimum 50 MB");
    err.statusCode = 413;
    throw err;
  }

  const text = buf.toString("utf8");
  let parsedData = text;
  try {
    parsedData = JSON.parse(text);
  } catch (_) {}

  return { res, data: parsedData, ttfbMs };
}

function formatCleanResult({ source, input, status, data }) {
  return {
    ok: true,
    source,
    input,
    status,
    profile: {
      username: data.username || null,
      nickname: data.nickname || null,
      user_id: data.user_id || null,
      sec_uid: data.sec_uid || null,
      verified: Boolean(data.verified),
      bio: data.bio || null,
      avatar_url: data.avatar_url || null
    },
    stats: {
      followers: data.followers_count ?? null,
      following: data.following_count ?? null,
      likes: data.likes_count ?? null,
      videos: data.video_count ?? null
    }
  };
}

async function scrape(input) {
  const username = normalizeUsername(input);
  const profileUrl = `https://www.tiktok.com/@${encodeURIComponent(username)}`;

  if (!username || !/^[A-Za-z0-9_.]{1,24}$/.test(username)) {
    const err = new Error("Username TikTok tidak valid atau kosong");
    err.statusCode = 400;
    throw err;
  }

  let totalTtfbMs = 0;

  const desktopUa =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  const mobileUa =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

  const pageResponse = await fetchWithHeaders(profileUrl, {
    "User-Agent": desktopUa,
    Accept:
      "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9,id;q=0.8",
    "Cache-Control": "no-cache",
    Pragma: "no-cache",
    "Sec-Fetch-Dest": "document",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Site": "none",
    "Sec-Fetch-User": "?1",
    "Upgrade-Insecure-Requests": "1"
  });
  totalTtfbMs += pageResponse.ttfbMs || 0;

  const html = typeof pageResponse.data === "string" ? pageResponse.data : "";
  const htmlProfile = extractProfileFromHtml(html, username);

  if (
    htmlProfile &&
    (htmlProfile.user_id ||
      htmlProfile.sec_uid ||
      htmlProfile.nickname ||
      htmlProfile.followers_count !== null)
  ) {
    return {
      result: formatCleanResult({
        source: profileUrl,
        input,
        status: pageResponse.res.status,
        data: htmlProfile
      }),
      ttfbMs: totalTtfbMs
    };
  }

  const cookieString = buildCookieHeader(
    pageResponse.res?.headers ? pageResponse.res.headers["set-cookie"] : null
  );

  const apiHeaders = {
    "User-Agent": desktopUa,
    Accept: "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9,id;q=0.8",
    Referer: profileUrl,
    Origin: "https://www.tiktok.com",
    "Sec-Fetch-Dest": "empty",
    "Sec-Fetch-Mode": "cors",
    "Sec-Fetch-Site": "same-origin"
  };
  if (cookieString) {
    apiHeaders.Cookie = cookieString;
  }

  const apiResponse = await fetchWithHeaders(
    "https://www.tiktok.com/api/user/detail/",
    apiHeaders,
    {
      uniqueId: username,
      secUid: ""
    }
  );
  totalTtfbMs += apiResponse.ttfbMs || 0;

  const apiProfile = extractProfileFromApiJson(apiResponse.data, username);
  if (
    apiProfile &&
    (apiProfile.user_id ||
      apiProfile.sec_uid ||
      apiProfile.nickname ||
      apiProfile.followers_count !== null)
  ) {
    return {
      result: formatCleanResult({
        source: profileUrl,
        input,
        status: apiResponse.res.status,
        data: apiProfile
      }),
      ttfbMs: totalTtfbMs
    };
  }

  const mobileResponse = await fetchWithHeaders(profileUrl, {
    "User-Agent": mobileUa,
    Accept:
      "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9,id;q=0.8",
    "Cache-Control": "no-cache"
  });
  totalTtfbMs += mobileResponse.ttfbMs || 0;

  const mobileHtml =
    typeof mobileResponse.data === "string" ? mobileResponse.data : "";
  const mobileProfile = extractProfileFromHtml(mobileHtml, username);

  if (
    mobileProfile &&
    (mobileProfile.user_id ||
      mobileProfile.sec_uid ||
      mobileProfile.nickname ||
      mobileProfile.followers_count !== null)
  ) {
    return {
      result: formatCleanResult({
        source: profileUrl,
        input,
        status: mobileResponse.res.status,
        data: mobileProfile
      }),
      ttfbMs: totalTtfbMs
    };
  }

  const bestPartial = htmlProfile || mobileProfile || apiProfile;
  const hasAnyRealData = Boolean(
    bestPartial &&
      (bestPartial.user_id ||
        bestPartial.sec_uid ||
        bestPartial.nickname ||
        bestPartial.bio ||
        bestPartial.avatar_url ||
        bestPartial.followers_count !== null ||
        bestPartial.following_count !== null ||
        bestPartial.likes_count !== null ||
        bestPartial.video_count !== null)
  );

  if (hasAnyRealData) {
    return {
      result: formatCleanResult({
        source: profileUrl,
        input,
        status: pageResponse.res.status,
        data: bestPartial
      }),
      ttfbMs: totalTtfbMs
    };
  }

  const wafBlocked = isWafChallengeHtml(html) || isWafChallengeHtml(mobileHtml);
  const err = new Error(
    wafBlocked
      ? "Data profil tidak ditemukan; respons TikTok terhalang challenge pada permintaan langsung"
      : "Data profil tidak ditemukan pada respons halaman maupun endpoint profil TikTok"
  );
  err.statusCode = 404;
  throw err;
}

module.exports = function (app) {
  app.get("/api/tiktok/stalk", async (req, res) => {
    try {
      const rawInput = req.query?.username || req.query?.user || req.query?.q || req.query?.url || "";
      const username = normalizeUsername(String(rawInput || ""));

      if (!username || !/^[A-Za-z0-9_.]{1,24}$/.test(username)) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'username' wajib diisi dengan username atau URL TikTok yang valid"
        });
      }

      const { result } = await scrape(username);

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result
      });
    } catch (err) {
      console.error("[/api/tiktok/stalk]", err.message);
      const statusCode =
        err.statusCode && Number.isInteger(err.statusCode) && err.statusCode >= 400 && err.statusCode < 600
          ? err.statusCode
          : 500;
      const message =
        statusCode < 500 && err.message
          ? err.message
          : "Terjadi kesalahan saat mengambil data profil TikTok";

      return res.status(statusCode).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: message
      });
    }
  });
};

/**
Example:
/api/tiktok/stalk?username=vann_rzzz
*/