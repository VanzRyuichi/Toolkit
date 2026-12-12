/**
Name: Yt Music Downloader
Base: https://riimusic.)my.id
©: Vanz Ryuichi
Saluran: https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35
*/

const axios = require("axios");
const dns = require("dns").promises;
const net = require("net");

const MAX_BYTES = 50 * 1024 * 1024;
const BASE_URL = "https://riimusic.my.id";
const SESSION_ENDPOINT = `${BASE_URL}/api/session`;
const SEARCH_ENDPOINT = `${BASE_URL}/api/search`;
const RESOLVE_ENDPOINT = `${BASE_URL}/api/ytm/resolve`;
const STREAM_PREFIX = `${BASE_URL}/api/ytm/stream/`;
const FILE_ENDPOINT = `${BASE_URL}/api/ytm/file`;
const DEFAULT_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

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

function mergeCookies(existing, setCookieHeader) {
  const jar = new Map();
  if (existing) {
    for (const part of String(existing).split(";")) {
      const eq = part.indexOf("=");
      if (eq > 0) jar.set(part.slice(0, eq).trim(), part.slice(eq + 1).trim());
    }
  }
  const list = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];
  for (const raw of list) {
    const first = String(raw).split(";")[0].trim();
    const eq = first.indexOf("=");
    if (eq > 0) jar.set(first.slice(0, eq).trim(), first.slice(eq + 1).trim());
  }
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

function isBotProtectionPage(status, rawText) {
  if (status === 403 || status === 503) return true;
  if (typeof rawText !== "string") return false;
  return (
    rawText.includes("Just a moment...") ||
    rawText.includes("cf-browser-verification") ||
    rawText.includes("/cdn-cgi/challenge-platform")
  );
}

async function getBounded(rawUrl, { params, headers = {}, cookieJar = "" } = {}, redirectCount = 0) {
  if (redirectCount > 5) {
    const err = new Error("Terlalu banyak pengalihan URL");
    err.statusCode = 400;
    throw err;
  }

  const urlObj = new URL(String(rawUrl || "").trim());
  if (params && typeof params === "object") {
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null) {
        urlObj.searchParams.set(k, String(v));
      }
    }
  }

  const safeUrl = await validateTargetUrl(urlObj.toString());
  const startTime = Date.now();
  const activeCookies = mergeCookies(cookieJar, headers.Cookie || headers.cookie || "");

  const res = await axios.get(safeUrl, {
    headers: {
      "User-Agent": DEFAULT_UA,
      Accept: "application/json, text/plain, */*",
      Referer: `${BASE_URL}/`,
      Origin: BASE_URL,
      ...headers,
      ...(activeCookies ? { Cookie: activeCookies } : {})
    },
    responseType: "arraybuffer",
    maxContentLength: MAX_BYTES,
    maxBodyLength: MAX_BYTES,
    maxRedirects: 0,
    validateStatus: (status) => status >= 100 && status < 600
  });

  const nextCookies = mergeCookies(activeCookies, res.headers?.["set-cookie"]);

  if (res.status >= 300 && res.status < 400) {
    const loc = res.headers?.location;
    if (!loc) {
      return {
        status: res.status,
        text: "",
        data: null,
        headers: res.headers,
        cookies: nextCookies,
        finalUrl: safeUrl,
        ttfbMs: Date.now() - startTime
      };
    }
    const nextUrl = new URL(loc, safeUrl).toString();
    return getBounded({ url: nextUrl, headers, cookieJar: nextCookies }, redirectCount + 1);
  }

  const ttfbMs = Date.now() - startTime;
  const buf = Buffer.from(res.data || []);
  if (buf.length > MAX_BYTES) {
    const err = new Error("Ukuran respons melebihi batas maksimum 50 MB");
    err.statusCode = 413;
    throw err;
  }

  const text = buf.toString("utf8");
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }

  return {
    status: res.status,
    text,
    data,
    headers: res.headers,
    cookies: nextCookies,
    finalUrl: safeUrl,
    ttfbMs
  };
}

async function fetchSessionState() {
  try {
    const res = await getBounded(SESSION_ENDPOINT);
    if (res.status >= 200 && res.status < 300 && res.data && typeof res.data === "object") {
      const token = res.data.token || res.data.data?.token || "";
      return { token, cookies: res.cookies || "", ttfbMs: res.ttfbMs || 0 };
    }
    return { token: "", cookies: res.cookies || "", ttfbMs: res.ttfbMs || 0 };
  } catch {
    return { token: "", cookies: "", ttfbMs: 0 };
  }
}

function extractItems(payload) {
  if (!payload || typeof payload !== "object") return [];
  if (Array.isArray(payload)) return payload;

  const candidates = [
    payload.tracks,
    payload.items,
    payload.results,
    payload.songs,
    payload.result?.songs,
    payload.result?.tracks,
    payload.result?.items,
    payload.result?.results,
    payload.data?.tracks,
    payload.data?.items,
    payload.data?.results,
    payload.data?.songs,
    payload.data?.result?.songs,
    payload.data?.result?.tracks,
    payload.data?.result?.items,
    payload.data?.result?.results,
    Array.isArray(payload.data) ? payload.data : null
  ];

  for (const list of candidates) {
    if (Array.isArray(list) && list.length > 0) return list;
  }
  for (const list of candidates) {
    if (Array.isArray(list)) return list;
  }
  return [];
}

function normalizeTrackItem(item) {
  const row = item && typeof item === "object" ? item : {};
  const id =
    row.id ??
    row.videoId ??
    row.video_id ??
    row.trackId ??
    row.track_id ??
    row.slug ??
    null;

  const title = row.title ?? row.name ?? row.trackName ?? "";
  const artist =
    typeof row.artist === "string"
      ? row.artist
      : (row.artist && (row.artist.name || row.artist.title)) ||
        row.artists ||
        row.author ||
        row.subtitle ||
        "";
  const album =
    typeof row.album === "string"
      ? row.album
      : (row.album && (row.album.name || row.album.title)) || "";
  const duration = row.duration ?? row.length ?? row.durationText ?? null;
  const thumbnail =
    row.thumbnail ??
    row.thumb ??
    row.cover ??
    row.artwork ??
    row.image ??
    (Array.isArray(row.thumbnails) && row.thumbnails.length > 0
      ? row.thumbnails[row.thumbnails.length - 1].url || row.thumbnails[0].url
      : null);

  return {
    id,
    videoId: row.videoId ?? row.video_id ?? (typeof id === "string" ? id : null),
    slug: row.slug ?? null,
    url: row.url ?? (typeof id === "string" ? `https://music.youtube.com/watch?v=${id}` : null),
    title,
    artist,
    album,
    duration,
    thumbnail
  };
}

function extractVideoId(input) {
  const trimmed = String(input || "").trim();
  if (!trimmed) return "";
  const match = trimmed.match(/(?:v=|\/embed\/|\/shorts\/|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  if (match && match[1]) return match[1];
  return trimmed;
}

function collectAudioCandidates(payload, videoId, format) {
  const streamUrlDefault = `${STREAM_PREFIX}${encodeURIComponent(videoId)}`;
  const fileParams = format ? { id: videoId, format } : { id: videoId };
  const fileUrlDefault = `${FILE_ENDPOINT}?${new URLSearchParams(fileParams).toString()}`;

  let streamUrl = null;
  let downloadUrl = null;
  let audioFormat = format || null;
  let quality = null;

  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const entry of node) walk(entry);
      return;
    }

    for (const [k, v] of Object.entries(node)) {
      if (typeof v === "string" && v.trim()) {
        const val = v.trim();
        const lowerKey = k.toLowerCase();
        const fullUrl = val.startsWith("http")
          ? val
          : val.startsWith("/")
            ? `${BASE_URL}${val}`
            : null;

        if (
          fullUrl &&
          !streamUrl &&
          (lowerKey.includes("stream") || lowerKey.includes("audio_url") || lowerKey.includes("url"))
        ) {
          streamUrl = fullUrl;
        }
        if (
          fullUrl &&
          !downloadUrl &&
          (lowerKey.includes("download") || lowerKey.includes("file") || lowerKey.includes("dl"))
        ) {
          downloadUrl = fullUrl;
        }
        if (
          !audioFormat &&
          (lowerKey === "format" || lowerKey === "ext" || lowerKey === "mime" || lowerKey === "mimetype")
        ) {
          audioFormat = val;
        }
        if (!quality && (lowerKey === "quality" || lowerKey === "bitrate" || lowerKey === "abr")) {
          quality = val;
        }
      } else if (v && typeof v === "object") {
        walk(v);
      }
    }
  };

  walk(payload);

  return {
    streamUrl: streamUrl || streamUrlDefault,
    downloadUrl: downloadUrl || fileUrlDefault,
    format: audioFormat,
    quality
  };
}

async function searchTracks(query, tab = "") {
  const session = await fetchSessionState();
  let totalTtfbMs = session.ttfbMs || 0;

  const params = tab ? { q: query, tab } : { q: query };
  const res = await getBounded(SEARCH_ENDPOINT, {
    params,
    headers: session.token ? { "X-Rii-Token": session.token } : {},
    cookieJar: session.cookies
  });
  totalTtfbMs += res.ttfbMs || 0;

  if (isBotProtectionPage(res.status, res.text)) {
    const err = new Error("Server riimusic.my.id menolak permintaan langsung karena proteksi anti-bot aktif");
    err.statusCode = 502;
    throw err;
  }

  if (res.status < 200 || res.status >= 300) {
    const err = new Error(`Pencarian RiiMusic gagal (HTTP ${res.status})`);
    err.statusCode = res.status >= 400 && res.status < 500 ? res.status : 502;
    throw err;
  }

  const items = extractItems(res.data).map(normalizeTrackItem);
  return {
    result: {
      query,
      total: items.length,
      items
    },
    ttfbMs: totalTtfbMs
  };
}

async function resolveTrackDownload(rawInput, format = "") {
  const videoId = extractVideoId(rawInput);
  if (!videoId) {
    const err = new Error("Parameter 'id' atau 'url' lagu wajib diisi");
    err.statusCode = 400;
    throw err;
  }

  const session = await fetchSessionState();
  let totalTtfbMs = session.ttfbMs || 0;
  const authHeaders = session.token ? { "X-Rii-Token": session.token } : {};

  const resolveParams = format ? { id: videoId, format } : { id: videoId };
  const resolveRes = await getBounded(RESOLVE_ENDPOINT, {
    params: resolveParams,
    headers: authHeaders,
    cookieJar: session.cookies
  });
  totalTtfbMs += resolveRes.ttfbMs || 0;

  if (isBotProtectionPage(resolveRes.status, resolveRes.text)) {
    const err = new Error("Server riimusic.my.id menolak permintaan langsung karena proteksi anti-bot aktif");
    err.statusCode = 502;
    throw err;
  }

  const streamEndpoint = `${STREAM_PREFIX}${encodeURIComponent(videoId)}`;
  const fileParams = format ? { id: videoId, format } : { id: videoId };
  const fileEndpointUrl = `${FILE_ENDPOINT}?${new URLSearchParams(fileParams).toString()}`;

  const resolveOk = resolveRes.status >= 200 && resolveRes.status < 300;
  const extracted = collectAudioCandidates(resolveOk ? resolveRes.data : null, videoId, format);

  const [streamProbe, fileProbe] = await Promise.all([
    getBounded(streamEndpoint, {
      headers: { ...authHeaders, Accept: "*/*", Range: "bytes=0-1" },
      cookieJar: resolveRes.cookies || session.cookies
    }).catch(() => null),
    getBounded(fileEndpointUrl, {
      headers: { ...authHeaders, Accept: "*/*", Range: "bytes=0-1" },
      cookieJar: resolveRes.cookies || session.cookies
    }).catch(() => null)
  ]);

  if (streamProbe) totalTtfbMs += streamProbe.ttfbMs || 0;
  if (fileProbe) totalTtfbMs += fileProbe.ttfbMs || 0;

  const streamOk = streamProbe && streamProbe.status >= 200 && streamProbe.status < 400;
  const fileOk = fileProbe && fileProbe.status >= 200 && fileProbe.status < 400;

  if (!resolveOk && !streamOk && !fileOk) {
    const err = new Error(`Gagal mengambil tautan unduhan audio untuk ID '${videoId}'`);
    err.statusCode = resolveRes.status >= 400 && resolveRes.status < 500 ? resolveRes.status : 502;
    throw err;
  }

  const detectedFormat =
    extracted.format ||
    streamProbe?.headers?.["content-type"] ||
    fileProbe?.headers?.["content-type"] ||
    null;

  return {
    result: {
      id: videoId,
      videoId,
      streamUrl: (streamOk && streamProbe.finalUrl) || extracted.streamUrl,
      downloadUrl: (fileOk && fileProbe.finalUrl) || extracted.downloadUrl,
      format: detectedFormat,
      quality: extracted.quality,
      ...(resolveOk && resolveRes.data && typeof resolveRes.data === "object"
        ? { resolveData: resolveRes.data }
        : {})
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
  app.get("/api/riimusic/search", async (req, res) => {
    try {
      const q = String(req.query?.q || req.query?.query || req.query?.keyword || "").trim();
      if (!q) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'q' wajib diisi"
        });
      }

      const tab = String(req.query?.tab || "").trim();
      const { result } = await searchTracks(q, tab);

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        query: { q, ...(tab ? { tab } : {}) },
        result
      });
    } catch (err) {
      return sendError(
        res,
        "/api/riimusic/search",
        err,
        "Terjadi kesalahan saat mencari lagu di RiiMusic"
      );
    }
  });

  app.get("/api/riimusic/download", async (req, res) => {
    try {
      const rawInput = String(
        req.query?.id || req.query?.videoId || req.query?.url || req.query?.q || ""
      ).trim();

      if (!rawInput) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'id' atau 'url' lagu wajib diisi"
        });
      }

      const format = String(req.query?.format || req.query?.quality || "").trim();
      const { result } = await resolveTrackDownload(rawInput, format);

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        query: { id: rawInput, ...(format ? { format } : {}) },
        result
      });
    } catch (err) {
      return sendError(
        res,
        "/api/riimusic/download",
        err,
        "Terjadi kesalahan saat mengambil audio dari RiiMusic"
      );
    }
  });

  app.get("/api/riimusic/play", async (req, res) => {
    try {
      const q = String(req.query?.q || req.query?.query || "").trim();
      if (!q) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'q' judul lagu wajib diisi"
        });
      }

      const format = String(req.query?.format || req.query?.quality || "").trim();
      const { result: searchData } = await searchTracks(q);
      if (!searchData.items.length) {
        return res.status(404).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Lagu tidak ditemukan"
        });
      }

      const firstTrack = searchData.items[0];
      const trackId = firstTrack.videoId || firstTrack.id || firstTrack.url;
      const { result: audioData } = await resolveTrackDownload(trackId, format);

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        query: { q, ...(format ? { format } : {}) },
        result: {
          track: firstTrack,
          audio: audioData
        }
      });
    } catch (err) {
      return sendError(
        res,
        "/api/riimusic/play",
        err,
        "Terjadi kesalahan saat mencari dan memutar audio RiiMusic"
      );
    }
  });
};

/**
/api/riimusic/search?q=laskar+pelangi
/api/riimusic/download?id=OthSgKuDi8I
/api/riimusic/play?q=laskar+pelangi
*/
