/**
* Name: Musik Scrape
* Search, Detail, Stream Musik
* Base: https://music.neyhraplayground.my.id
* ©: Vanzz Ryuichi
* Note: Error Fix Sendiri Yak😹
* Saluran: https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35
*/

const axios = require("axios");

const BASE_URL = "https://music.neyhraplayground.my.id";
const SEARCH_ENDPOINT = `${BASE_URL}/api/music/search`;
const DETAIL_ENDPOINT = `${BASE_URL}/api/music/song`;
const PLAY_ENDPOINT = `${BASE_URL}/api/music/play`;
const AUDIO_ENDPOINT = `${BASE_URL}/api/music/audio`;
const MAX_BYTES = 50 * 1024 * 1024;

const DEFAULT_HEADERS = {
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
  Origin: BASE_URL,
  Referer: `${BASE_URL}/`,
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
};

function extractSongId(input) {
  if (typeof input === "string") return input.trim();
  if (input && typeof input === "object") {
    return String(
      input.id ||
        input.videoId ||
        input.video_id ||
        input.trackId ||
        input.track_id ||
        ""
    ).trim();
  }
  return "";
}

function resolveAbsoluteUrl(maybeUrl) {
  if (!maybeUrl || typeof maybeUrl !== "string") return null;
  const trimmed = maybeUrl.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/")) {
    return `${BASE_URL}${trimmed}`;
  }
  return `${BASE_URL}/${trimmed}`;
}

function extractItems(payload) {
  if (!payload || typeof payload !== "object") return [];
  if (Array.isArray(payload)) return payload;

  const candidateKeys = [
    "results",
    "items",
    "tracks",
    "songs",
    "data",
    "list",
    "searchResults"
  ];

  for (const key of candidateKeys) {
    const val = payload[key];
    if (Array.isArray(val)) return val;
    if (val && typeof val === "object") {
      for (const nestedKey of candidateKeys) {
        if (Array.isArray(val[nestedKey])) return val[nestedKey];
      }
    }
  }

  return [];
}

function normalizeTrack(item) {
  if (!item || typeof item !== "object") return null;

  const videoId =
    item.videoId ||
    item.video_id ||
    item.id ||
    item.trackId ||
    item.track_id ||
    null;

  const trackId = item.trackId || item.track_id || item.id || videoId || null;
  const title = item.title || item.name || item.trackName || null;

  let artists = null;
  if (Array.isArray(item.artists)) {
    artists = item.artists
      .map((a) => (typeof a === "string" ? a : a && (a.name || a.title)))
      .filter(Boolean);
  } else if (typeof item.artist === "string") {
    artists = [item.artist];
  } else if (item.artist && typeof item.artist === "object") {
    artists = [item.artist.name || item.artist.title].filter(Boolean);
  }

  const artistName =
    item.artistName ||
    item.artist_name ||
    (artists && artists.length > 0 ? artists.join(", ") : null);

  let thumbnail = null;
  if (typeof item.thumbnail === "string") {
    thumbnail = item.thumbnail;
  } else if (Array.isArray(item.thumbnails) && item.thumbnails.length > 0) {
    const lastThumb = item.thumbnails[item.thumbnails.length - 1];
    thumbnail =
      typeof lastThumb === "string"
        ? lastThumb
        : lastThumb && lastThumb.url
          ? lastThumb.url
          : null;
  } else if (item.thumbnail && typeof item.thumbnail === "object") {
    thumbnail = item.thumbnail.url || null;
  }

  const album =
    typeof item.album === "string"
      ? item.album
      : item.album && typeof item.album === "object"
        ? item.album.name || item.album.title || null
        : null;

  return {
    id: trackId || videoId,
    videoId,
    trackId,
    title,
    artist: artistName,
    artists: artists || (artistName ? [artistName] : []),
    album,
    duration:
      item.duration || item.durationText || item.duration_text || item.length || null,
    thumbnail,
    raw: item
  };
}

function extractDetailObject(payload) {
  if (!payload || typeof payload !== "object") return null;

  const candidateKeys = ["song", "track", "detail", "data", "result", "item"];
  for (const key of candidateKeys) {
    const val = payload[key];
    if (val && typeof val === "object" && !Array.isArray(val)) {
      if (
        val.id ||
        val.videoId ||
        val.video_id ||
        val.trackId ||
        val.track_id ||
        val.title ||
        val.name ||
        val.duration ||
        val.durationSeconds ||
        val.thumbnail ||
        val.thumbnails
      ) {
        return val;
      }
    }
  }

  return payload;
}

function normalizeDetail(raw, fallbackId) {
  const obj = raw && typeof raw === "object" ? raw : {};

  const videoId =
    obj.videoId ||
    obj.video_id ||
    obj.id ||
    obj.trackId ||
    obj.track_id ||
    fallbackId ||
    null;

  const trackId =
    obj.trackId || obj.track_id || obj.id || videoId || fallbackId || null;

  const id = trackId || videoId || fallbackId || null;
  const title = obj.title || obj.name || obj.trackName || null;

  let artists = [];
  if (Array.isArray(obj.artists)) {
    artists = obj.artists
      .map((a) => (typeof a === "string" ? a : a && (a.name || a.title)))
      .filter(Boolean);
  } else if (typeof obj.artist === "string" && obj.artist.trim()) {
    artists = [obj.artist.trim()];
  } else if (obj.artist && typeof obj.artist === "object") {
    const name = obj.artist.name || obj.artist.title;
    if (name) artists = [name];
  }

  const artist =
    obj.artistName ||
    obj.artist_name ||
    (artists.length > 0 ? artists.join(", ") : null);

  let thumbnail = null;
  const thumbnails = [];
  if (typeof obj.thumbnail === "string" && obj.thumbnail) {
    thumbnail = obj.thumbnail;
    thumbnails.push({ url: obj.thumbnail });
  } else if (obj.thumbnail && typeof obj.thumbnail === "object" && obj.thumbnail.url) {
    thumbnail = obj.thumbnail.url;
    thumbnails.push(obj.thumbnail);
  }

  if (Array.isArray(obj.thumbnails)) {
    for (const t of obj.thumbnails) {
      if (typeof t === "string" && t) {
        thumbnails.push({ url: t });
      } else if (t && typeof t === "object" && t.url) {
        thumbnails.push(t);
      }
    }
    if (!thumbnail && thumbnails.length > 0) {
      thumbnail = thumbnails[thumbnails.length - 1].url;
    }
  }

  const album =
    typeof obj.album === "string"
      ? obj.album
      : obj.album && typeof obj.album === "object"
        ? obj.album.name || obj.album.title || null
        : null;

  const durationSeconds =
    typeof obj.durationSeconds === "number"
      ? obj.durationSeconds
      : typeof obj.duration_seconds === "number"
        ? obj.duration_seconds
        : typeof obj.lengthSeconds === "number"
          ? obj.lengthSeconds
          : null;

  const duration =
    obj.duration ||
    obj.durationText ||
    obj.duration_text ||
    obj.length ||
    (durationSeconds !== null ? String(durationSeconds) : null);

  return {
    id,
    videoId,
    trackId,
    title,
    artist,
    artists,
    album,
    duration,
    durationSeconds,
    thumbnail,
    thumbnails,
    url:
      obj.url ||
      (videoId ? `https://music.youtube.com/watch?v=${encodeURIComponent(videoId)}` : null),
    year: obj.year || null,
    plays: obj.plays || obj.views || null,
    explicit: typeof obj.explicit === "boolean" ? obj.explicit : null,
    type: obj.type || null,
    raw: obj
  };
}

function extractStreamCandidates(payload) {
  const urls = [];
  const seen = new Set();
  let mimeType = null;
  let expiresAt = null;
  let bitrate = null;
  let quality = null;

  function addUrl(val) {
    const resolved = resolveAbsoluteUrl(val);
    if (resolved && !seen.has(resolved)) {
      seen.add(resolved);
      urls.push(resolved);
    }
  }

  function scan(obj, depth) {
    if (!obj || depth > 5) return;
    if (typeof obj === "string") {
      if (
        /^https?:\/\//i.test(obj) &&
        (/audio|stream|play|googlevideo|m3u8|mp4|webm|aac|opus|mp3/i.test(obj) ||
          obj.includes("/api/music/"))
      ) {
        addUrl(obj);
      }
      return;
    }
    if (Array.isArray(obj)) {
      for (const entry of obj) {
        scan(entry, depth + 1);
      }
      return;
    }
    if (typeof obj === "object") {
      if (!mimeType && typeof obj.mimeType === "string" && obj.mimeType) {
        mimeType = obj.mimeType;
      } else if (!mimeType && typeof obj.mime_type === "string" && obj.mime_type) {
        mimeType = obj.mime_type;
      } else if (!mimeType && typeof obj.contentType === "string" && obj.contentType) {
        mimeType = obj.contentType;
      }

      if (!expiresAt && (obj.expiresAt || obj.expires_at || obj.exp || obj.expires)) {
        expiresAt = obj.expiresAt || obj.expires_at || obj.exp || obj.expires;
      }

      if (!bitrate && (obj.bitrate || obj.audioBitrate || obj.kbps)) {
        bitrate = obj.bitrate || obj.audioBitrate || obj.kbps;
      }

      if (!quality && typeof obj.quality === "string" && obj.quality) {
        quality = obj.quality;
      }

      const directKeys = [
        "streamUrl",
        "stream_url",
        "audioUrl",
        "audio_url",
        "playUrl",
        "play_url",
        "url",
        "src",
        "link",
        "downloadUrl",
        "download_url"
      ];

      for (const key of directKeys) {
        if (typeof obj[key] === "string" && obj[key].trim()) {
          addUrl(obj[key]);
        }
      }

      for (const [k, v] of Object.entries(obj)) {
        if (v && typeof v === "object") {
          scan(v, depth + 1);
        } else if (
          typeof v === "string" &&
          /url|src|stream|audio|play|link/i.test(k) &&
          v.trim()
        ) {
          addUrl(v);
        }
      }
    }
  }

  scan(payload, 0);

  return {
    urls,
    mimeType,
    expiresAt,
    bitrate,
    quality
  };
}

async function searchMusic(query) {
  const startTime = Date.now();
  const response = await axios.get(SEARCH_ENDPOINT, {
    params: { q: query },
    headers: DEFAULT_HEADERS,
    maxContentLength: MAX_BYTES,
    maxBodyLength: MAX_BYTES,
    maxRedirects: 3,
    validateStatus: () => true
  });
  const ttfbMs = Date.now() - startTime;

  if (response.status < 200 || response.status >= 400) {
    const err = new Error(`Target mengembalikan status HTTP ${response.status}`);
    err.statusCode = 502;
    throw err;
  }

  const rawItems = extractItems(response.data);
  const results = rawItems
    .map(normalizeTrack)
    .filter((item) => item && (item.id || item.videoId || item.trackId));

  return {
    results,
    ttfbMs,
    source: SEARCH_ENDPOINT
  };
}

async function getSongDetail(songId) {
  const startTime = Date.now();
  const response = await axios.get(DETAIL_ENDPOINT, {
    params: { id: songId },
    headers: DEFAULT_HEADERS,
    maxContentLength: MAX_BYTES,
    maxBodyLength: MAX_BYTES,
    maxRedirects: 3,
    validateStatus: () => true
  });
  const ttfbMs = Date.now() - startTime;

  if (response.status < 200 || response.status >= 400) {
    const err = new Error(`Target mengembalikan status HTTP ${response.status}`);
    err.statusCode = 502;
    throw err;
  }

  const extracted = extractDetailObject(response.data);
  const detail = normalizeDetail(extracted, songId);

  return {
    detail,
    ttfbMs,
    source: DETAIL_ENDPOINT
  };
}

async function getSongStream(songId) {
  const playUrl = `${PLAY_ENDPOINT}?id=${encodeURIComponent(songId)}&refresh=1&t=${Date.now()}`;
  const fallbackAudioUrl = `${AUDIO_ENDPOINT}?id=${encodeURIComponent(songId)}`;

  const startTime = Date.now();
  const response = await axios.get(playUrl, {
    headers: {
      ...DEFAULT_HEADERS,
      Range: "bytes=0-1"
    },
    maxContentLength: MAX_BYTES,
    maxBodyLength: MAX_BYTES,
    maxRedirects: 3,
    validateStatus: () => true
  });
  const ttfbMs = Date.now() - startTime;

  const contentType = String(
    (response.headers && response.headers["content-type"]) || ""
  ).toLowerCase();

  const extracted = extractStreamCandidates(response.data);

  let streamUrl = extracted.urls[0] || null;
  if (!streamUrl && !contentType.includes("application/json") && response.status < 400) {
    streamUrl = playUrl;
  }
  if (!streamUrl) {
    streamUrl = fallbackAudioUrl;
  }

  const streamInfo = {
    id: songId,
    videoId: songId,
    trackId: songId,
    streamUrl,
    url: streamUrl,
    playEndpointUrl: playUrl,
    audioEndpointUrl: fallbackAudioUrl,
    candidateUrls: Array.from(
      new Set([streamUrl, ...extracted.urls, fallbackAudioUrl].filter(Boolean))
    ),
    mimeType:
      extracted.mimeType ||
      (contentType && !contentType.includes("application/json")
        ? contentType.split(";")[0].trim()
        : null),
    expiresAt: extracted.expiresAt,
    bitrate: extracted.bitrate,
    quality: extracted.quality,
    raw: response.data
  };

  return {
    streamInfo,
    ttfbMs,
    source: PLAY_ENDPOINT
  };
}

module.exports = function (app) {
  app.get("/api/neyhramusic/search/song", async (req, res) => {
    const rawQuery = req.query.q !== undefined ? req.query.q : req.query.query;

    if (!rawQuery || typeof rawQuery !== "string" || !rawQuery.trim()) {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter 'q' tidak boleh kosong"
      });
    }

    const query = rawQuery.trim();
    if (Buffer.byteLength(query, "utf-8") > MAX_BYTES) {
      return res.status(413).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Ukuran query melebihi batas maksimum 50 MB"
      });
    }

    try {
      const { results, ttfbMs, source } = await searchMusic(query);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        ttfb: `${ttfbMs}ms`,
        source,
        query,
        result: results
      });
    } catch (err) {
      console.error("[/api/neyhramusic/search/song]", err.message);
      const statusCode = err.statusCode || 500;
      const message =
        err.statusCode && err.statusCode < 500
          ? err.message
          : "Terjadi kesalahan saat mencari lagu";

      return res.status(statusCode).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: message
      });
    }
  });

  app.get("/api/neyhramusic/detail/song", async (req, res) => {
    const songId = extractSongId(req.query);

    if (!songId) {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter 'id' lagu tidak boleh kosong"
      });
    }

    if (Buffer.byteLength(songId, "utf-8") > MAX_BYTES) {
      return res.status(413).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Ukuran parameter 'id' melebihi batas maksimum 50 MB"
      });
    }

    try {
      const { detail, ttfbMs, source } = await getSongDetail(songId);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        ttfb: `${ttfbMs}ms`,
        source,
        id: songId,
        result: detail
      });
    } catch (err) {
      console.error("[/api/neyhramusic/detail/song]", err.message);
      const statusCode = err.statusCode || 500;
      const message =
        err.statusCode && err.statusCode < 500
          ? err.message
          : "Terjadi kesalahan saat mengambil detail lagu";

      return res.status(statusCode).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: message
      });
    }
  });

  app.get("/api/neyhramusic/stream/song", async (req, res) => {
    const songId = extractSongId(req.query);

    if (!songId) {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter 'id' lagu tidak boleh kosong"
      });
    }

    if (Buffer.byteLength(songId, "utf-8") > MAX_BYTES) {
      return res.status(413).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Ukuran parameter 'id' melebihi batas maksimum 50 MB"
      });
    }

    try {
      const { streamInfo, ttfbMs, source } = await getSongStream(songId);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        ttfb: `${ttfbMs}ms`,
        source,
        id: songId,
        result: streamInfo
      });
    } catch (err) {
      console.error("[/api/neyhramusic/stream/song]", err.message);
      const statusCode = err.statusCode || 500;
      const message =
        err.statusCode && err.statusCode < 500
          ? err.message
          : "Terjadi kesalahan saat mengambil stream audio lagu";

      return res.status(statusCode).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: message
      });
    }
  });

  app.get("/api/neyhramusic/play/song", async (req, res) => {
    const rawQuery = req.query.q !== undefined ? req.query.q : req.query.query;

    if (!rawQuery || typeof rawQuery !== "string" || !rawQuery.trim()) {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter 'q' tidak boleh kosong"
      });
    }

    const query = rawQuery.trim();
    if (Buffer.byteLength(query, "utf-8") > MAX_BYTES) {
      return res.status(413).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Ukuran query melebihi batas maksimum 50 MB"
      });
    }

    try {
      const searchRes = await searchMusic(query);
      if (!searchRes.results.length) {
        return res.status(404).json({
          status: false,
          creator: "Vanzz Ryuichi",
          ttfb: `${searchRes.ttfbMs}ms`,
          error: "Lagu tidak ditemukan"
        });
      }

      const firstTrack = searchRes.results[0];
      const [detailRes, streamRes] = await Promise.all([
        getSongDetail(firstTrack.id).catch(() => null),
        getSongStream(firstTrack.id).catch(() => null)
      ]);

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        ttfb: `${searchRes.ttfbMs}ms`,
        query,
        result: {
          track: firstTrack,
          detail: detailRes ? detailRes.detail : null,
          stream: streamRes ? streamRes.streamInfo : null
        }
      });
    } catch (err) {
      console.error("[/api/neyhramusic/play/song]", err.message);
      const statusCode = err.statusCode || 500;
      const message =
        err.statusCode && err.statusCode < 500
          ? err.message
          : "Terjadi kesalahan saat memproses permintaan play lagu";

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
/api/neyhramusic/play/song?q=laskar%20pelangi
*/