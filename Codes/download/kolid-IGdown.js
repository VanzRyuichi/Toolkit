/**
Name: Instagram Downloader
Base: https://kol.id/
©: Vanz Ryuichi
Saluran: https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35
Note: Error Fix Sndri & Jgn Klaim Buatan Lwu Sndri Jir 😹
*/


const dns = require("node:dns").promises;
const net = require("node:net");

const MAX_BYTES = 50 * 1024 * 1024;
const TARGET_PAGE_URL = "https://kol.id/download-video/instagram";
const DOWNLOADER_ENDPOINT = "https://kol.id/api/v2/downloader/instagram";
const FALLBACK_TOKEN = "PI2e27DCVqq4bTgFzoBf2CI29Zfb45g8zBPH0LKT";
const DEFAULT_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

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

async function validatePublicUrl(rawUrl) {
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

  return parsed;
}

async function fetchWithTtfb(rawUrl, opts = {}, maxRedirects = 4) {
  const startTime = Date.now();
  let currentUrl = String(rawUrl);
  let res = null;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const parsed = await validatePublicUrl(currentUrl);
    res = await fetch(parsed.toString(), {
      ...opts,
      redirect: "manual"
    });

    if ([301, 302, 303, 307, 308].includes(res.status)) {
      if (hop === maxRedirects) {
        const err = new Error("Terlalu banyak pengalihan URL");
        err.statusCode = 400;
        throw err;
      }
      const loc = res.headers.get("location");
      if (!loc) {
        const err = new Error("Lokasi pengalihan tidak valid");
        err.statusCode = 400;
        throw err;
      }
      currentUrl = new URL(loc, parsed.toString()).toString();
      continue;
    }
    break;
  }

  const ttfbMs = Date.now() - startTime;
  const contentLength = Number(res.headers.get("content-length") || 0);
  if (contentLength > MAX_BYTES) {
    const err = new Error("Ukuran respons melebihi batas maksimum 50 MB");
    err.statusCode = 413;
    throw err;
  }

  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_BYTES) {
    const err = new Error("Ukuran respons melebihi batas maksimum 50 MB");
    err.statusCode = 413;
    throw err;
  }

  const text = buf.toString("utf-8");
  let data = text;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }

  return { res, buf, text, data, ttfbMs };
}

function extractSetCookies(headers) {
  const raw = typeof headers.getSetCookie === "function" ? headers.getSetCookie() : [];
  if (!raw.length) {
    const single = headers.get("set-cookie");
    if (single) raw.push(single);
  }
  return raw
    .map((entry) => String(entry).split(";")[0].trim())
    .filter(Boolean)
    .join("; ");
}

function extractCsrfToken(html, fallback) {
  if (typeof html === "string" && html.length > 0) {
    const inputMatch = html.match(
      /name=["']_token["'][^>]*value=["']([^"']+)["']|value=["']([^"']+)["'][^>]*name=["']_token["']/i
    );
    if (inputMatch) {
      const token = inputMatch[1] || inputMatch[2];
      if (token) return token.trim();
    }

    const metaMatch = html.match(
      /name=["']csrf-token["'][^>]*content=["']([^"']+)["']|content=["']([^"']+)["'][^>]*name=["']csrf-token["']/i
    );
    if (metaMatch) {
      const token = metaMatch[1] || metaMatch[2];
      if (token) return token.trim();
    }
  }
  return fallback;
}

function isCloudflareBlock(status, responseData) {
  if (status === 403 || status === 503) return true;
  if (typeof responseData === "string" && /just a moment|cf-browser-verification|challenge-platform/i.test(responseData)) {
    return true;
  }
  return false;
}

function collectMediaUrls(payload) {
  const media = [];
  const seen = new Set();

  function addUrl(rawUrl, kind, label) {
    if (typeof rawUrl !== "string") return;
    const trimmed = rawUrl.trim();
    if (!trimmed || !/^https?:\/\//i.test(trimmed)) return;
    if (seen.has(trimmed)) return;
    seen.add(trimmed);
    media.push({
      url: trimmed,
      type: kind || "media",
      label: label || null
    });
  }

  function walk(node, keyHint) {
    if (!node || typeof node !== "object") return;

    if (Array.isArray(node)) {
      for (const item of node) {
        if (typeof item === "string" && /^https?:\/\//i.test(item)) {
          addUrl(item, keyHint || "media", null);
        } else {
          walk(item, keyHint);
        }
      }
      return;
    }

    const titleHint =
      typeof node.title === "string"
        ? node.title
        : typeof node.quality === "string"
          ? node.quality
          : typeof node.label === "string"
            ? node.label
            : null;

    for (const [k, v] of Object.entries(node)) {
      const lowerKey = k.toLowerCase();
      if (typeof v === "string") {
        const isUrlField =
          lowerKey.includes("url") ||
          lowerKey.includes("download") ||
          lowerKey.includes("video") ||
          lowerKey.includes("image") ||
          lowerKey.includes("thumb") ||
          lowerKey.includes("link") ||
          lowerKey.includes("src");
        if (isUrlField && /^https?:\/\//i.test(v)) {
          const mediaType =
            lowerKey.includes("video") || v.includes(".mp4")
              ? "video"
              : lowerKey.includes("thumb") ||
                  lowerKey.includes("cover") ||
                  lowerKey.includes("image") ||
                  /\.(jpg|jpeg|png|webp)(\?|$)/i.test(v)
                ? "image"
                : "media";
          addUrl(v, mediaType, titleHint || k);
        }
      } else if (v && typeof v === "object") {
        walk(v, k);
      }
    }
  }

  walk(payload, null);
  return media;
}

async function doKolidIgDownload(rawUrl, accTtfb) {
  const postUrl = String(rawUrl || "").trim();
  if (!postUrl) {
    const err = new Error("Parameter 'url' postingan Instagram wajib diisi");
    err.statusCode = 400;
    throw err;
  }

  await validatePublicUrl(postUrl);
  await validatePublicUrl(TARGET_PAGE_URL);
  await validatePublicUrl(DOWNLOADER_ENDPOINT);

  let token = FALLBACK_TOKEN;
  let cookieHeader = "";

  try {
    const pageRes = await fetchWithTtfb(TARGET_PAGE_URL, {
      method: "GET",
      headers: {
        "User-Agent": DEFAULT_UA,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7"
      }
    });
    if (Array.isArray(accTtfb)) accTtfb.push(pageRes.ttfbMs);
    if (pageRes.res.status >= 200 && pageRes.res.status < 300) {
      token = extractCsrfToken(pageRes.text, FALLBACK_TOKEN);
      cookieHeader = extractSetCookies(pageRes.res.headers);
    }
  } catch {}

  const params = new URLSearchParams();
  params.append("_method", "POST");
  params.append("_token", token);
  params.append("url", postUrl);

  const headers = {
    "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
    Accept: "application/json, text/javascript, */*; q=0.01",
    "X-Requested-With": "XMLHttpRequest",
    Origin: "https://kol.id",
    Referer: TARGET_PAGE_URL,
    "User-Agent": DEFAULT_UA
  };
  if (cookieHeader) {
    headers.Cookie = cookieHeader;
  }

  const dlRes = await fetchWithTtfb(DOWNLOADER_ENDPOINT, {
    method: "POST",
    headers,
    body: params.toString()
  });
  if (Array.isArray(accTtfb)) accTtfb.push(dlRes.ttfbMs);

  if (isCloudflareBlock(dlRes.res.status, dlRes.text)) {
    const err = new Error("Permintaan diblokir oleh verifikasi keamanan target");
    err.statusCode = 502;
    throw err;
  }

  if (dlRes.res.status < 200 || dlRes.res.status >= 300) {
    const err = new Error(`Permintaan downloader gagal dengan status HTTP ${dlRes.res.status}`);
    err.statusCode = dlRes.res.status >= 400 && dlRes.res.status < 500 ? dlRes.res.status : 502;
    throw err;
  }

  const media = collectMediaUrls(dlRes.data);

  return {
    source: DOWNLOADER_ENDPOINT,
    input: postUrl,
    data: dlRes.data,
    media,
    result: media
  };
}

module.exports = function (app) {
  app.get("/api/kolid/igdown", async (req, res) => {
    const rawUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
    const ttfbArr = [];

    try {
      const { source, input, data, media, result } = await doKolidIgDownload(rawUrl, ttfbArr);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        source,
        input,
        data,
        media,
        result
      });
    } catch (err) {
      console.error(
        "[/api/kolid/igdown]",
        err && err.message ? err.message : String(err)
      );
      const statusCode =
        err && err.statusCode && err.statusCode >= 400 && err.statusCode < 600
          ? err.statusCode
          : 500;
      const message =
        err && err.statusCode && err.statusCode < 500
          ? err.message
          : "Terjadi kesalahan saat memproses permintaan";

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
/api/kolid/igdown?url=https://www.instagram.com/reel/DhDX_qTgcnH/?jplx=Y2pheXQ1N2Ntcmp4
*/