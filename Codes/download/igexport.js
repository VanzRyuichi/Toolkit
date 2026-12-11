/**
Name: Instagram Download
Base: https://igexport.)com
© : Vanzz Ryuichi
Saluran: https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35
*/

const axios = require("axios");
const dns = require("dns").promises;
const net = require("net");

const MAX_BYTES = 50 * 1024 * 1024;
const TARGET_ORIGIN = "https://igexport.com";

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

async function validateInstagramUrl(rawUrl) {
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

  const isAllowedDomain =
    hostname === "instagram.com" ||
    hostname.endsWith(".instagram.com") ||
    hostname === "instagr.am" ||
    hostname.endsWith(".instagr.am");

  if (!isAllowedDomain) {
    const err = new Error("URL harus berasal dari domain Instagram");
    err.statusCode = 400;
    throw err;
  }

  return parsed.toString();
}

async function scrapeIgExport(rawInput) {
  const startTime = Date.now();
  const isReel = /instagram\.com\/(?:reel|reels)\//i.test(rawInput);
  const apiPath = isReel ? "/api/ig-reels/" : "/api/ig-photo/";
  const endpointUrl = `${TARGET_ORIGIN}${apiPath}`;

  const response = await axios.get(endpointUrl, {
    params: { url: rawInput },
    headers: {
      Accept: "application/json, text/plain, */*",
      Referer: `${TARGET_ORIGIN}/`,
      Origin: TARGET_ORIGIN,
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    },
    maxContentLength: MAX_BYTES,
    maxBodyLength: MAX_BYTES,
    maxRedirects: 3,
    validateStatus: () => true
  });

  const ttfbMs = Date.now() - startTime;

  const isChallengeBody =
    typeof response.data === "string" &&
    (response.data.includes("Just a moment") || response.data.includes("cf-turnstile"));

  if (response.status === 403 || response.status === 503 || isChallengeBody) {
    const err = new Error("Permintaan diblokir oleh proteksi keamanan target (Cloudflare/Turnstile)");
    err.statusCode = 502;
    throw err;
  }

  if (response.status < 200 || response.status >= 300 || !response.data || response.data.ok === false) {
    const err = new Error("Gagal mengambil data media dari server sumber");
    err.statusCode = response.status >= 400 && response.status < 500 ? response.status : 502;
    throw err;
  }

  const payload = response.data;
  const rawItems =
    payload.media && Array.isArray(payload.media.items)
      ? payload.media.items
      : Array.isArray(payload.items)
        ? payload.items
        : Array.isArray(payload.media)
          ? payload.media
          : [];

  const media = rawItems
    .map((item, idx) => {
      const downloadUrl =
        item.url || item.video_url || item.image_url || item.download_url || item.src || "";
      const thumbnailUrl =
        item.thumbnail || item.thumbnail_url || item.cover || item.display_url || null;
      const type =
        item.type ||
        item.media_type ||
        (item.is_video || (downloadUrl && /\.mp4/i.test(downloadUrl)) ? "video" : "image");

      return {
        index: idx,
        type,
        url: downloadUrl,
        thumbnail: thumbnailUrl,
        filename: item.filename || null,
        width: item.width || null,
        height: item.height || null
      };
    })
    .filter((m) => Boolean(m.url));

  if (!media.length) {
    const err = new Error("Media tidak ditemukan atau postingan bersifat privat");
    err.statusCode = 404;
    throw err;
  }

  return {
    shortcode: (payload.media && payload.media.shortcode) || null,
    media,
    ttfbMs
  };
}

module.exports = function (app) {
  app.get("/api/igexport/download/instagram", async (req, res) => {
    const { url } = req.query;

    if (!url || typeof url !== "string" || !url.trim()) {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter 'url' wajib diisi dengan tautan postingan atau reels Instagram"
      });
    }

    try {
      const cleanUrl = await validateInstagramUrl(url.trim());
      const result = await scrapeIgExport(cleanUrl);

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        source: "igexport.com",
        query: cleanUrl,
        ttfb: `${result.ttfbMs}ms`,
        shortcode: result.shortcode,
        result: result.media
      });
    } catch (err) {
      console.error("[/api/igexport/download/instagram]", err.message);
      const statusCode = err.statusCode || 500;
      const message =
        err.statusCode && err.statusCode < 500
          ? err.message
          : err.statusCode === 502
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
/api/igexport/download/instagram?url=https://www.instagram.com/p/Ddr0pHIgJBi/?stkn=MTh1bDd0bnk4djhtdg==
*/
