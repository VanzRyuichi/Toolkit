/**
Nama : All Downloader
Base: https://dropr.wilz.eu.cc
Creator: Vann Ryuichi
Method: Get
Note: Error Fix Sndri😹
Source: https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35
*/

const axios = require("axios");
const dns = require("dns").promises;
const net = require("net");

const MAX_BYTES = 50 * 1024 * 1024;
const DROPR_BASE_URL = "https://dropr.wilz.eu.cc";
const DEFAULT_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15";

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

async function safeGetJson(rawUrl, redirectCount = 0) {
  if (redirectCount > 5) {
    const err = new Error("Terlalu banyak pengalihan URL");
    err.statusCode = 400;
    throw err;
  }

  const targetUrl = await validateTargetUrl(rawUrl);
  const startTime = Date.now();
  const res = await axios.get(targetUrl, {
    responseType: "arraybuffer",
    headers: {
      "User-Agent": DEFAULT_UA,
      Accept: "application/json, text/plain, */*",
      Referer: `${DROPR_BASE_URL}/`
    },
    maxContentLength: MAX_BYTES,
    maxBodyLength: MAX_BYTES,
    maxRedirects: 0,
    validateStatus: (status) => status >= 100 && status < 600
  });

  if (res.status >= 300 && res.status < 400) {
    const location = res.headers?.location;
    if (!location) {
      const err = new Error("Pengalihan URL tidak memiliki tujuan");
      err.statusCode = 502;
      throw err;
    }
    const nextUrl = new URL(location, targetUrl).toString();
    return safeGetJson(nextUrl, redirectCount + 1);
  }

  const ttfbMs = Date.now() - startTime;
  const buf = Buffer.from(res.data);
  if (buf.length > MAX_BYTES) {
    const err = new Error("Ukuran respons melebihi batas maksimum 50 MB");
    err.statusCode = 413;
    throw err;
  }

  let parsed = null;
  try {
    parsed = JSON.parse(buf.toString("utf8"));
  } catch {
    parsed = null;
  }

  return { res, data: parsed, ttfbMs };
}

function handleError(res, routeTag, err) {
  console.error(`[${routeTag}]`, err.message);
  const statusCode = err.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500;
  const message =
    statusCode < 500 && err.message
      ? err.message
      : "Terjadi kesalahan saat memproses permintaan ke Dropr";

  return res.status(statusCode).json({
    status: false,
    creator: "Vanzz Ryuichi",
    error: message
  });
}

module.exports = function (app) {
  app.get("/api/dropr/download/info", async (req, res) => {
    try {
      const rawUrl = req.query?.url ? String(req.query.url).trim() : "";
      if (!rawUrl) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'url' wajib diisi"
        });
      }

      await validateTargetUrl(rawUrl);

      const endpointUrl = `${DROPR_BASE_URL}/api/info?url=${encodeURIComponent(rawUrl)}`;
      const { res: apiRes, data } = await safeGetJson(endpointUrl);

      if (apiRes.status >= 400 || !data || data.ok !== true) {
        const err = new Error(
          (data && typeof data === "object" && (data.message || data.error)) ||
            "Gagal mengambil informasi media dari URL tersebut"
        );
        err.statusCode = apiRes.status >= 400 && apiRes.status < 500 ? apiRes.status : 502;
        throw err;
      }

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result: data.data ?? data
      });
    } catch (err) {
      return handleError(res, "/api/dropr/download/info", err);
    }
  });

  app.get("/api/dropr/info/platforms", async (req, res) => {
    try {
      const groupFilter = req.query?.group ? String(req.query.group).trim().toLowerCase() : "";
      if (groupFilter && !["social", "music", "tools"].includes(groupFilter)) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'group' harus salah satu dari: social, music, atau tools"
        });
      }

      const endpointUrl = `${DROPR_BASE_URL}/api/platforms`;
      const { res: apiRes, data } = await safeGetJson(endpointUrl);

      if (apiRes.status >= 400 || !data || typeof data !== "object") {
        const err = new Error("Gagal mengambil daftar platform dari Dropr");
        err.statusCode = apiRes.status >= 400 && apiRes.status < 500 ? apiRes.status : 502;
        throw err;
      }

      const platforms = Array.isArray(data.platforms) ? data.platforms : [];
      const filteredPlatforms = groupFilter
        ? platforms.filter((p) => String(p.group || "").toLowerCase() === groupFilter)
        : platforms;

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result: {
          groups: data.groups || {},
          total: filteredPlatforms.length,
          platforms: filteredPlatforms
        }
      });
    } catch (err) {
      return handleError(res, "/api/dropr/info/platforms", err);
    }
  });
};

Example:
/api/dropr/download/info?url=https://vt.tiktok.com/ZSsHDHERR/
/api/dropr/info/platforms
