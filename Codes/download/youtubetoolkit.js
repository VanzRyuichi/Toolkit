/**
Name: Youtube Downloader
Base: https://youtubetoolkit(.com
©: Vanz Ryuichi
Saluran: https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35
*/

const dns = require("dns").promises;
const net = require("net");

const MAX_BYTES = 50 * 1024 * 1024;
const PAGE_URL = "https://youtubetoolkit.com/tools/video-downloader-1080p";
const ORIGIN = "https://youtubetoolkit.com";
const USER_AGENT =
  "Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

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

function validateYouTubeUrl(rawUrl) {
  const clean = String(rawUrl || "").trim();
  if (!clean) {
    const err = new Error("Parameter 'url' video YouTube wajib diisi");
    err.statusCode = 400;
    throw err;
  }

  let parsed;
  try {
    parsed = new URL(clean);
  } catch {
    const err = new Error("Format URL YouTube tidak valid");
    err.statusCode = 400;
    throw err;
  }

  const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
  const isYoutube =
    host === "youtu.be" ||
    host === "youtube.com" ||
    host === "m.youtube.com" ||
    host === "music.youtube.com";

  if (!["http:", "https:"].includes(parsed.protocol) || !isYoutube) {
    const err = new Error("URL harus berasal dari domain YouTube yang valid");
    err.statusCode = 400;
    throw err;
  }

  return parsed.toString();
}

function mergeCookies(existing, headers) {
  const jar = new Map();
  if (existing) {
    for (const part of String(existing).split(";")) {
      const eq = part.indexOf("=");
      if (eq > 0) jar.set(part.slice(0, eq).trim(), part.slice(eq + 1).trim());
    }
  }
  const setCookies =
    headers && typeof headers.getSetCookie === "function"
      ? headers.getSetCookie()
      : headers && headers.get("set-cookie")
        ? [headers.get("set-cookie")]
        : [];
  for (const raw of setCookies) {
    const first = String(raw).split(";")[0].trim();
    const eq = first.indexOf("=");
    if (eq > 0) jar.set(first.slice(0, eq).trim(), first.slice(eq + 1).trim());
  }
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

async function fetchBounded(rawUrl, init = {}, redirectCount = 0, cookieJar = "") {
  if (redirectCount > 5) {
    const err = new Error("Terlalu banyak pengalihan URL");
    err.statusCode = 400;
    throw err;
  }

  const safeUrl = await validateTargetUrl(rawUrl);
  const startTime = Date.now();
  const baseHeaders = init.headers || {};
  const activeCookies = mergeCookies(cookieJar, null) || baseHeaders.Cookie || "";

  const res = await fetch(safeUrl, {
    ...init,
    redirect: "manual",
    headers: {
      ...baseHeaders,
      ...(activeCookies ? { Cookie: activeCookies } : {})
    }
  });

  const nextCookies = mergeCookies(activeCookies, res.headers);

  if (res.status >= 300 && res.status < 400) {
    const loc = res.headers.get("location");
    if (!loc) {
      return {
        res,
        text: "",
        cookies: nextCookies,
        ttfbMs: Date.now() - startTime
      };
    }
    const nextUrl = new URL(loc, safeUrl).toString();
    return fetchBounded(
      nextUrl,
      { method: "GET", headers: baseHeaders },
      redirectCount + 1,
      nextCookies
    );
  }

  const ttfbMs = Date.now() - startTime;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_BYTES) {
    const err = new Error("Ukuran respons melebihi batas maksimum 50 MB");
    err.statusCode = 413;
    throw err;
  }

  return {
    res,
    text: buf.toString("utf8"),
    cookies: nextCookies,
    ttfbMs
  };
}

function normalizeDownloadMode(query = {}) {
  const rawMode = String(query.mode || "").trim().toLowerCase();
  if (rawMode) return rawMode;

  const type = String(query.type || query.format || "").trim().toLowerCase();
  const quality = String(query.quality || "").trim().toLowerCase().replace(/[^0-9a-z]/g, "");

  if (type === "mp3" || type === "audio") {
    const bitrate = quality.replace(/kbps$/, "") || "128";
    return `audio:${bitrate}`;
  }
  if (type === "mp4" || type === "video") {
    const res = quality.replace(/p$/, "") || "720";
    return `video:${res}`;
  }
  return null;
}

async function initSession() {
  const { res, text, cookies, ttfbMs } = await fetchBounded(PAGE_URL, {
    method: "GET",
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
    }
  });

  if (!res.ok) {
    const err = new Error(`Gagal inisialisasi sesi YouTubeToolkit (HTTP ${res.status})`);
    err.statusCode = 502;
    throw err;
  }

  const cfgMatch = text.match(/(\{"tool":\{[\s\S]*?"routes":\{[^}]+\}\})/);
  if (!cfgMatch) {
    const err = new Error("Gagal membaca konfigurasi sesi dari halaman YouTubeToolkit");
    err.statusCode = 502;
    throw err;
  }

  const config = JSON.parse(cfgMatch[1]);
  const analyzeRoute = config.routes?.analyze
    ? new URL(config.routes.analyze, ORIGIN).toString()
    : null;
  const resolveRoute = config.routes?.resolve
    ? new URL(config.routes.resolve, ORIGIN).toString()
    : null;

  if (!config.csrf || !analyzeRoute) {
    const err = new Error("Token CSRF atau rute API YouTubeToolkit tidak lengkap");
    err.statusCode = 502;
    throw err;
  }

  return {
    csrf: config.csrf,
    downloadApi: config.tool?.download_api || "video_fast",
    routes: {
      analyze: analyzeRoute,
      resolve: resolveRoute
    },
    cookieHeader: cookies,
    ttfbMs
  };
}

async function postJson(url, session, payload) {
  const { res, text, cookies, ttfbMs } = await fetchBounded(
    url,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-CSRF-TOKEN": session.csrf,
        Cookie: session.cookieHeader,
        Origin: ORIGIN,
        Referer: PAGE_URL,
        "User-Agent": USER_AGENT
      },
      body: JSON.stringify(payload)
    },
    0,
    session.cookieHeader
  );

  if (cookies) {
    session.cookieHeader = cookies;
  }

  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }

  if (!res.ok || !parsed) {
    const detail = parsed?.message || parsed?.error || "";
    const err = new Error(
      detail || `Permintaan ke YouTubeToolkit gagal (HTTP ${res.status})`
    );
    err.statusCode = res.status >= 400 && res.status < 500 ? res.status : 502;
    throw err;
  }

  return { json: parsed, ttfbMs };
}

async function scrapeYouTubeToolkit(youtubeUrl, options = {}) {
  const cleanYoutubeUrl = validateYouTubeUrl(youtubeUrl);
  const { mode = null, forceResolve = false } = options;

  let totalTtfbMs = 0;
  const session = await initSession();
  totalTtfbMs += session.ttfbMs || 0;

  const analyzeOut = await postJson(session.routes.analyze, session, {
    url: cleanYoutubeUrl,
    download_api: session.downloadApi
  });
  totalTtfbMs += analyzeOut.ttfbMs || 0;
  const analyzeRes = analyzeOut.json;

  const targetMode = mode || (forceResolve ? analyzeRes?.data?.default_mode || "video:720" : null);

  if (!targetMode || !analyzeRes?.data || !session.routes.resolve) {
    return {
      result: {
        source: PAGE_URL,
        analyze: analyzeRes
      },
      ttfbMs: totalTtfbMs
    };
  }

  const resolveOut = await postJson(session.routes.resolve, session, {
    video_id: analyzeRes.data.video_id,
    download_mode: targetMode,
    download_api: session.downloadApi,
    title: analyzeRes.data.title,
    status_url: null
  });
  totalTtfbMs += resolveOut.ttfbMs || 0;

  return {
    result: {
      source: PAGE_URL,
      mode: targetMode,
      analyze: analyzeRes,
      resolve: resolveOut.json
    },
    ttfbMs: totalTtfbMs
  };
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
  app.get("/api/yttoolkit/analyze", async (req, res) => {
    try {
      const rawUrl = String(req.query?.url || req.query?.v || req.query?.q || "").trim();
      if (!rawUrl) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'url' wajib diisi"
        });
      }

      const { result } = await scrapeYouTubeToolkit(rawUrl, { mode: null, forceResolve: false });

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        query: { url: rawUrl },
        result
      });
    } catch (err) {
      return sendError(
        res,
        "/api/yttoolkit/analyze",
        err,
        "Terjadi kesalahan saat menganalisis video YouTube"
      );
    }
  });

  const downloadHandler = async (req, res) => {
    try {
      const rawUrl = String(req.query?.url || req.query?.v || req.query?.q || "").trim();
      if (!rawUrl) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'url' wajib diisi"
        });
      }

      const mode = normalizeDownloadMode(req.query) || "video:720";
      const { result } = await scrapeYouTubeToolkit(rawUrl, { mode, forceResolve: true });

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        query: { url: rawUrl, mode },
        result
      });
    } catch (err) {
      return sendError(
        res,
        "/api/yttoolkit/download",
        err,
        "Terjadi kesalahan saat mengunduh media YouTube via YouTubeToolkit"
      );
    }
  };

  app.get("/api/yttoolkit/download", downloadHandler);
};

/**
Example:
/api/yttoolkit/download?url=https://youtu.be/NzQctq3dMRQ?si=zFh0r9vH9_R1Yn_v
*/
