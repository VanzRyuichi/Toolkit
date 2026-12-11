/**
Name: Tiktok Downloader
Base: https://snaptik.fi/
©: Vanz Ryuichi
Saluran: https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35
*/

const axios = require("axios");
const dns = require("dns").promises;
const net = require("net");

const MAX_BYTES = 50 * 1024 * 1024;
const SOURCE = "https://snaptik.fi/";
const API_ENDPOINT = "https://snaptik.fi/api/tiktok";
const DEFAULT_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36";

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

function validateTikTokUrl(rawUrl) {
  const clean = String(rawUrl || "").trim();
  if (!clean) {
    const err = new Error("Parameter 'url' video TikTok wajib diisi");
    err.statusCode = 400;
    throw err;
  }

  let parsed;
  try {
    parsed = new URL(clean);
  } catch {
    const err = new Error("Format URL TikTok tidak valid");
    err.statusCode = 400;
    throw err;
  }

  const host = parsed.hostname.toLowerCase();
  const isTikTok =
    host === "tiktok.com" ||
    host.endsWith(".tiktok.com") ||
    host === "tiktokv.com" ||
    host.endsWith(".tiktokv.com");

  if (!["http:", "https:"].includes(parsed.protocol) || !isTikTok) {
    const err = new Error("URL harus berasal dari domain TikTok yang valid");
    err.statusCode = 400;
    throw err;
  }

  return parsed.toString();
}

function collectMediaUrls(payload, depth = 0) {
  const results = [];
  if (!payload || depth > 6) return results;

  if (typeof payload === "string") {
    if (/^https?:\/\//i.test(payload)) {
      results.push({ type: "media", quality: null, url: payload });
    }
    return results;
  }

  if (Array.isArray(payload)) {
    for (const item of payload) {
      if (typeof item === "string" && /^https?:\/\//i.test(item)) {
        results.push({ type: "media", quality: null, url: item });
      } else if (item && typeof item === "object") {
        const candidateUrl =
          item.url ||
          item.downloadUrl ||
          item.download_url ||
          item.link ||
          item.src ||
          item.play ||
          item.hdplay ||
          item.wmplay ||
          item.music;
        if (typeof candidateUrl === "string" && /^https?:\/\//i.test(candidateUrl)) {
          results.push({
            type: item.type || item.format || item.quality || item.label || "media",
            quality: item.quality || item.label || null,
            url: candidateUrl
          });
        } else {
          results.push(...collectMediaUrls(item, depth + 1));
        }
      }
    }
    return results;
  }

  if (typeof payload === "object") {
    const knownKeys = [
      "downloadUrl",
      "download_url",
      "noWatermark",
      "no_watermark",
      "videoUrl",
      "video_url",
      "play",
      "hdplay",
      "wmplay",
      "audioUrl",
      "audio_url",
      "music",
      "mp3"
    ];
    for (const key of knownKeys) {
      const val = payload[key];
      if (typeof val === "string" && /^https?:\/\//i.test(val)) {
        results.push({
          type: key,
          quality: null,
          url: val
        });
      }
    }
    for (const val of Object.values(payload)) {
      if (val && typeof val === "object") {
        results.push(...collectMediaUrls(val, depth + 1));
      }
    }
  }

  const seen = new Set();
  return results.filter((entry) => {
    if (!entry || !entry.url || seen.has(entry.url)) return false;
    seen.add(entry.url);
    return true;
  });
}

function isBotProtectionPage(status, rawText) {
  if (status === 403 || status === 503) return true;
  if (typeof rawText !== "string") return false;
  return (
    rawText.includes("Just a moment...") ||
    rawText.includes("cf-browser-verification") ||
    rawText.includes("challenge-platform") ||
    rawText.includes("/cdn-cgi/challenge-platform")
  );
}

async function fetchTikTokFromSnaptik(videoUrl, redirectCount = 0) {
  if (redirectCount > 5) {
    const err = new Error("Terlalu banyak pengalihan URL");
    err.statusCode = 400;
    throw err;
  }

  const safeEndpoint = await validateTargetUrl(API_ENDPOINT);
  const startTime = Date.now();

  const response = await axios.post(
    safeEndpoint,
    { url: videoUrl },
    {
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/plain, */*",
        Origin: "https://snaptik.fi",
        Referer: SOURCE,
        "User-Agent": DEFAULT_UA
      },
      responseType: "arraybuffer",
      maxContentLength: MAX_BYTES,
      maxBodyLength: MAX_BYTES,
      maxRedirects: 0,
      validateStatus: (status) => status >= 100 && status < 600
    }
  );

  const ttfbMs = Date.now() - startTime;
  const buf = Buffer.from(response.data || []);
  if (buf.length > MAX_BYTES) {
    const err = new Error("Ukuran respons melebihi batas maksimum 50 MB");
    err.statusCode = 413;
    throw err;
  }

  const rawText = buf.toString("utf8");

  if (isBotProtectionPage(response.status, rawText)) {
    const err = new Error(
      "Server snaptik.fi menolak permintaan langsung karena proteksi anti-bot aktif"
    );
    err.statusCode = 502;
    throw err;
  }

  if (response.status < 200 || response.status >= 300) {
    const err = new Error(`Gagal mengambil data unduhan TikTok (HTTP ${response.status})`);
    err.statusCode = response.status >= 400 && response.status < 500 ? response.status : 502;
    throw err;
  }

  let parsed = null;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = rawText;
  }

  const media = collectMediaUrls(parsed);
  if (!media.length) {
    const err = new Error("Link media TikTok tidak ditemukan pada respons server");
    err.statusCode = 404;
    throw err;
  }

  return {
    result: {
      source: SOURCE,
      input: videoUrl,
      media,
      data: parsed
    },
    ttfbMs
  };
}


module.exports = function (app) {
  app.get("/vsunseeV8/tiktok/v3", async (req, res) => {
    try {
      const rawUrl = req.query?.url || req.query?.link || req.query?.q || "";
      const videoUrl = validateTikTokUrl(rawUrl);

      const { result } = await fetchTikTokFromSnaptik(videoUrl);

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        query: { url: videoUrl },
        result
      });
    } catch (err) {
      console.error("[/vsunseeV8/tiktok/download]", err.message);
      const statusCode =
        err.statusCode && Number.isInteger(err.statusCode) && err.statusCode >= 400 && err.statusCode < 600
          ? err.statusCode
          : 500;
      const message =
        statusCode < 500 && err.message
          ? err.message
          : "Terjadi kesalahan saat mengunduh media TikTok";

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
/api/tiktok/v3?url=https://vt.tiktok.com/ZSGYS3K2m/
*/