/**
 * *Nama* : nekopoi
 * *©* : Vanzz Ryuichi
 * *Manfaat:* Menghilangkan Stress
*/

const dns = require("node:dns").promises;
const net = require("node:net");

const MAX_BYTES = 50 * 1024 * 1024;
const BASE_URL = "https://nekopoi.care/";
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

async function fetchHtmlWithTtfb(rawUrl, maxRedirects = 5) {
  const startTime = Date.now();
  let currentUrl = String(rawUrl);
  let res = null;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const parsed = await validatePublicUrl(currentUrl);
    res = await fetch(parsed.toString(), {
      method: "GET",
      redirect: "manual",
      headers: {
        "User-Agent": DEFAULT_UA,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
        Referer: BASE_URL
      }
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

  const html = buf.toString("utf-8");
  return { html, ttfbMs, finalUrl: currentUrl, status: res.status };
}

function decodeHtmlEntities(str) {
  if (!str) return "";
  return String(str)
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#039;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function stripTags(html) {
  if (!html) return "";
  return decodeHtmlEntities(
    String(html)
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  );
}

function resolveUrl(href, baseUrl) {
  if (!href) return null;
  try {
    return new URL(href, baseUrl || BASE_URL).toString();
  } catch {
    return null;
  }
}

function isChallengeHtml(html) {
  if (!html || typeof html !== "string") return false;
  return (
    html.includes("Just a moment") ||
    html.includes("cf_chl_opt") ||
    html.includes("/cdn-cgi/challenge-platform")
  );
}

function buildLatestUrl(input) {
  if (input === undefined || input === null || input === "") return BASE_URL;

  if (typeof input === "number" && Number.isFinite(input) && input >= 1) {
    const page = Math.floor(input);
    return page === 1 ? BASE_URL : `${BASE_URL}page/${page}/`;
  }

  if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed) return BASE_URL;
    if (/^\d+$/.test(trimmed)) {
      const page = parseInt(trimmed, 10);
      return page <= 1 ? BASE_URL : `${BASE_URL}page/${page}/`;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.hostname === "nekopoi.care" || parsed.hostname.endsWith(".nekopoi.care")) {
        return parsed.toString();
      }
      return null;
    } catch {
      const cleanPath = trimmed.replace(/^\/+/, "");
      try {
        return new URL(cleanPath, BASE_URL).toString();
      } catch {
        return null;
      }
    }
  }

  return null;
}

function resolveEpisodeUrl(input) {
  const raw = typeof input === "string" ? input.trim() : "";
  if (!raw) return null;
  try {
    const parsed = new URL(raw, BASE_URL);
    if (parsed.hostname === "nekopoi.care" || parsed.hostname.endsWith(".nekopoi.care")) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function parseLatestEpisodes(html, pageUrl) {
  const items = [];
  const seenUrls = new Set();

  const blockRegex =
    /<div[^>]*class=["'][^"']*(?:eropost|latest|post|box|item|anime)[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi;
  let match;

  while ((match = blockRegex.exec(html)) !== null) {
    const block = match[1];
    const linkMatch = block.match(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    if (!linkMatch) continue;

    const href = resolveUrl(linkMatch[1], pageUrl);
    if (!href || !href.startsWith("https://nekopoi.care/")) continue;
    if (
      href === BASE_URL ||
      /\/category\/|\/tag\/|\/page\/|\/wp-|\/feed\/|\/cdn-cgi\//i.test(href)
    ) {
      continue;
    }
    if (seenUrls.has(href)) continue;

    const imgMatch = block.match(
      /<img[^>]+(?:data-src|data-lazy-src|src)=["']([^"']+)["'][^>]*(?:alt=["']([^"']*)["'])?/i
    );
    const altMatch = block.match(/<img[^>]+alt=["']([^"']*)["'][^>]*>/i);
    const headingMatch = block.match(
      /<(?:h[1-6]|div|span)[^>]*class=["'][^"']*(?:title|judul|name)[^"']*["'][^>]*>([\s\S]*?)<\/(?:h[1-6]|div|span)>/i
    );

    const rawTitle =
      (headingMatch && headingMatch[1].replace(/<[^>]+>/g, "")) ||
      (altMatch && altMatch[1]) ||
      (imgMatch && imgMatch[2]) ||
      linkMatch[2].replace(/<[^>]+>/g, "") ||
      "";

    const title = decodeHtmlEntities(rawTitle);
    if (!title) continue;

    const thumbnail = imgMatch ? resolveUrl(imgMatch[1], pageUrl) : null;

    seenUrls.add(href);
    items.push({
      title,
      thumbnail,
      url: href
    });
  }

  if (items.length === 0) {
    const anchorRegex =
      /<a[^>]+href=["'](https?:\/\/nekopoi\.care\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    while ((match = anchorRegex.exec(html)) !== null) {
      const href = resolveUrl(match[1], pageUrl);
      if (!href) continue;
      if (
        href === BASE_URL ||
        /\/category\/|\/tag\/|\/page\/\d+|\/wp-|\/feed\/|\/cdn-cgi\//i.test(href)
      ) {
        continue;
      }
      if (seenUrls.has(href)) continue;

      const innerHtml = match[2];
      const imgMatch = innerHtml.match(
        /<img[^>]+(?:data-src|src)=["']([^"']+)["'][^>]*(?:alt=["']([^"']*)["'])?/i
      );
      const textTitle = decodeHtmlEntities(innerHtml.replace(/<[^>]+>/g, ""));
      const altTitle = imgMatch && imgMatch[2] ? decodeHtmlEntities(imgMatch[2]) : "";
      const title = textTitle || altTitle;

      if (!title || title.length < 3) continue;
      const thumbnail = imgMatch ? resolveUrl(imgMatch[1], pageUrl) : null;

      seenUrls.add(href);
      items.push({
        title,
        thumbnail,
        url: href
      });
    }
  }

  return items;
}

function extractMetadata(text) {
  const metadata = {};
  if (!text) return metadata;
  const lines = String(text).split(/\r?\n|<br\s*\/?>|<\/p>|<\/li>/i);
  const labelRegex =
    /^(Original Title|Japanese Title|English Title|Title|Nuclear Code|Code|Actress|Actors?|Producers?|Studio|Genre|Genres|Category|Categories|Duration|Quality|Resolution|Subtitle|Sub|Release|Released|Date|Status|Type|Views)\s*[:：]\s*(.+)$/i;

  for (const rawLine of lines) {
    const clean = stripTags(rawLine);
    if (!clean) continue;
    const m = clean.match(labelRegex);
    if (m) {
      const key = m[1].trim();
      const val = m[2].trim();
      if (key && val && !metadata[key]) {
        metadata[key] = val;
      }
    }
  }
  return metadata;
}

function extractSynopsis(html, metadata) {
  if (metadata && (metadata.Synopsis || metadata.Sinopsis || metadata.Description || metadata.Plot)) {
    return metadata.Synopsis || metadata.Sinopsis || metadata.Description || metadata.Plot;
  }

  const synMatch = html.match(
    /(?:Sinopsis|Synopsis|Description|Plot|Cerita)\s*[:：]?\s*<\/[^>]+>\s*<p[^>]*>([\s\S]*?)<\/p>/i
  );
  if (synMatch && synMatch[1]) {
    const cleaned = stripTags(synMatch[1]);
    if (cleaned.length > 15) return cleaned;
  }

  const metaDesc = html.match(
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["'][^>]*>/i
  );
  if (metaDesc && metaDesc[1]) {
    const cleaned = decodeHtmlEntities(metaDesc[1]);
    if (cleaned) return cleaned;
  }

  return null;
}

function extractReleaseInfo(html, metadata) {
  const release = {};
  if (metadata) {
    if (metadata.Release) release.release = metadata.Release;
    if (metadata.Released) release.released = metadata.Released;
    if (metadata.Date) release.date = metadata.Date;
  }

  const timeMatch = html.match(/<time[^>]*datetime=["']([^"']*)["'][^>]*>([\s\S]*?)<\/time>/i);
  if (timeMatch) {
    release.datetime = decodeHtmlEntities(timeMatch[1]);
    const textTime = stripTags(timeMatch[2]);
    if (textTime) release.publishedText = textTime;
  }

  const dateMeta = html.match(
    /<meta[^>]+property=["']article:published_time["'][^>]+content=["']([^"']*)["'][^>]*>/i
  );
  if (dateMeta && dateMeta[1] && !release.publishedTime) {
    release.publishedTime = decodeHtmlEntities(dateMeta[1]);
  }

  return Object.keys(release).length > 0 ? release : null;
}

function extractDetailPlayers(html, pageUrl) {
  const players = [];
  const streams = [];
  const seenUrls = new Set();

  const iframeRegex = /<iframe[^>]+(?:data-src|src)=["']([^"']+)["'][^>]*>/gi;
  let match;
  while ((match = iframeRegex.exec(html)) !== null) {
    const url = resolveUrl(match[1], pageUrl);
    if (
      !url ||
      /nekopoi\.care|google\.com|facebook\.com|twitter\.com|onesignal|tsyndicate|chatango|jads\.co|cloudflareinsights/i.test(
        url
      )
    ) {
      continue;
    }
    if (!seenUrls.has(url)) {
      seenUrls.add(url);
      let hostname = "";
      try {
        hostname = new URL(url).hostname;
      } catch {}
      const entry = {
        type: "iframe",
        server: hostname || null,
        url
      };
      players.push(entry);
      streams.push(entry);
    }
  }

  const sourceRegex = /<(?:source|video)[^>]+(?:data-src|src)=["']([^"']+)["'][^>]*>/gi;
  while ((match = sourceRegex.exec(html)) !== null) {
    const url = resolveUrl(match[1], pageUrl);
    if (!url || seenUrls.has(url)) continue;
    seenUrls.add(url);
    const entry = {
      type: "video",
      server: null,
      url
    };
    players.push(entry);
    streams.push(entry);
  }

  const linkRegex = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  while ((match = linkRegex.exec(html)) !== null) {
    const url = resolveUrl(match[1], pageUrl);
    if (!url || url.startsWith("https://nekopoi.care") || url.startsWith("http://nekopoi.care")) {
      continue;
    }
    const label = stripTags(match[2]);
    if (
      /stream|watch|nonton|player|mp4|mkv|360p|480p|720p|1080p|embed|mirror|server|gdrive|drive\.google|mega\.nz|mp4upload|dood|streamtape|filemoon|yourupload|pixeldrain|gofile|acefile/i.test(
        url
      ) ||
      /stream|watch|nonton|player|360p|480p|720p|1080p|mirror|server/i.test(label)
    ) {
      if (!seenUrls.has(url)) {
        seenUrls.add(url);
        const entry = {
          type: "link",
          label: label || null,
          url
        };
        players.push(entry);
        streams.push(entry);
      }
    }
  }

  return { players, streams };
}

function parseEpisodeDetail(html, pageUrl) {
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const ogTitleMatch = html.match(
    /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']*)["'][^>]*>/i
  );
  const docTitleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);

  let title =
    (h1Match && stripTags(h1Match[1])) ||
    (ogTitleMatch && decodeHtmlEntities(ogTitleMatch[1])) ||
    (docTitleMatch &&
      stripTags(docTitleMatch[1])
        .replace(/\s*[–—-]\s*NekoPoi\s*$/i, "")
        .trim()) ||
    "";

  const thumbMatch =
    html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']*)["'][^>]*>/i) ||
    html.match(
      /<img[^>]+class=["'][^"']*(?:wp-post-image|thumb|poster|cover)[^"']*["'][^>]+(?:data-src|src)=["']([^"']+)["'][^>]*>/i
    );
  const thumbnail = thumbMatch && thumbMatch[1] ? resolveUrl(thumbMatch[1], pageUrl) : null;

  const contentMatch =
    html.match(
      /<div[^>]*class=["'][^"']*(?:entry-content|post-body|content|single-content|artikel)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i
    ) || html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
  const contentHtml = contentMatch ? contentMatch[1] : html;

  const metadata = extractMetadata(contentHtml);
  if (!title && metadata["Original Title"]) {
    title = metadata["Original Title"];
  }

  const synopsis = extractSynopsis(html, metadata);
  const releaseInfo = extractReleaseInfo(html, metadata);
  const { players, streams } = extractDetailPlayers(html, pageUrl);

  return {
    url: pageUrl,
    title: title || null,
    thumbnail,
    synopsis,
    releaseInfo,
    metadata,
    players,
    streams
  };
}

function isNoiseUrl(url) {
  if (!url) return true;
  return /ad\.a-ads\.com|discordapp\.com\/widget|discord\.com\/widget|facebook\.com|twitter\.com|onesignal|tsyndicate|chatango|jads\.co|cloudflareinsights|wpadmngr|doubleclick|googlesyndication|google-analytics|\/cdn-cgi\//i.test(
    url
  );
}

function extractResolution(text) {
  if (!text) return null;
  const m = String(text).match(/\b(2160p|1440p|1080p|720p|480p|360p|240p|4k|fhd|hd|sd)\b/i);
  return m ? m[1].toUpperCase() : null;
}

function extractServer(url, label) {
  if (label) {
    const bracketMatch = String(label).match(/\[([^\]]+)\]/);
    if (bracketMatch && bracketMatch[1]) {
      return bracketMatch[1].trim();
    }
    const cleanLabel = String(label)
      .replace(
        /\b(mirror|stream|watch|nonton|player|server|2160p|1440p|1080p|720p|480p|360p|240p|4k)\b/gi,
        ""
      )
      .trim();
    if (cleanLabel) return cleanLabel;
  }
  if (url) {
    try {
      const host = new URL(url).hostname.replace(/^www\./i, "");
      if (host && !/nekopoi\.care/i.test(host)) return host;
    } catch {}
  }
  return null;
}

function extractStreamsFromHtml(html, pageUrl) {
  const results = [];
  const seen = new Set();

  function addStream(rawUrl, rawLabel, type) {
    const url = resolveUrl(rawUrl, pageUrl);
    if (!url || isNoiseUrl(url)) return;
    if (url === BASE_URL || /^https?:\/\/(www\.)?nekopoi\.care\/?$/i.test(url)) return;
    if (/\/category\/|\/tag\/|\/page\/|\/wp-content\/|\/wp-includes\/|\/feed\//i.test(url)) {
      return;
    }
    if (seen.has(url)) return;
    seen.add(url);

    const label = rawLabel ? stripTags(rawLabel) : null;
    const resolution = extractResolution(`${label || ""} ${url}`);
    const server = extractServer(url, label);

    results.push({
      url,
      server: server || null,
      resolution: resolution || null,
      label: label || null,
      type: type || "stream"
    });
  }

  const iframeRegex = /<iframe[^>]+(?:data-src|src)=["']([^"']+)["'][^>]*>/gi;
  let match;
  while ((match = iframeRegex.exec(html)) !== null) {
    addStream(match[1], null, "iframe");
  }

  const sourceRegex = /<(?:source|video)[^>]+(?:data-src|src)=["']([^"']+)["'][^>]*>/gi;
  while ((match = sourceRegex.exec(html)) !== null) {
    addStream(match[1], null, "video");
  }

  const linkRegex = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  while ((match = linkRegex.exec(html)) !== null) {
    const href = match[1];
    const label = stripTags(match[2]);
    const resolved = resolveUrl(href, pageUrl);
    if (!resolved) continue;
    if (
      /stream|watch|nonton|player|mp4|m3u8|mkv|360p|480p|720p|1080p|4k|embed|mirror|server|ouo\.io|my3cloud|gdrive|drive\.google|mega\.nz|mp4upload|dood|streamtape|filemoon|yourupload|pixeldrain|gofile|acefile/i.test(
        `${resolved} ${label}`
      )
    ) {
      addStream(resolved, label, "link");
    }
  }

  return results;
}

async function doLatest(input) {
  const targetUrl = buildLatestUrl(input);
  if (!targetUrl) {
    const err = new Error("Parameter 'page' atau 'url' tidak valid");
    err.statusCode = 400;
    throw err;
  }

  const parsed = await validatePublicUrl(targetUrl);
  const { html, ttfbMs, finalUrl, status } = await fetchHtmlWithTtfb(parsed.toString());

  if (status < 200 || status >= 300 || !html) {
    const err = new Error(
      isChallengeHtml(html)
        ? "Halaman dibatasi verifikasi keamanan target"
        : `Gagal mengambil halaman dengan status ${status}`
    );
    err.statusCode = status >= 400 && status < 500 ? status : 502;
    throw err;
  }

  return {
    ttfbMs,
    source: finalUrl,
    items: parseLatestEpisodes(html, finalUrl)
  };
}

async function doDetail(input) {
  const targetUrl = resolveEpisodeUrl(input);
  if (!targetUrl) {
    const err = new Error("Parameter 'url' wajib berupa URL halaman Nekopoi yang valid");
    err.statusCode = 400;
    throw err;
  }

  const parsed = await validatePublicUrl(targetUrl);
  const { html, ttfbMs, finalUrl, status } = await fetchHtmlWithTtfb(parsed.toString());

  if (status < 200 || status >= 300 || !html) {
    const err = new Error(
      isChallengeHtml(html)
        ? "Halaman detail dibatasi verifikasi keamanan target"
        : `Gagal mengambil halaman detail dengan status ${status}`
    );
    err.statusCode = status >= 400 && status < 500 ? status : 502;
    throw err;
  }

  return {
    ttfbMs,
    source: finalUrl,
    detail: parseEpisodeDetail(html, finalUrl)
  };
}

async function doStream(input) {
  const targetUrl = resolveEpisodeUrl(input);
  if (!targetUrl) {
    const err = new Error("Parameter 'url' wajib berupa URL halaman Nekopoi yang valid");
    err.statusCode = 400;
    throw err;
  }

  const parsed = await validatePublicUrl(targetUrl);
  const { html, ttfbMs, finalUrl, status } = await fetchHtmlWithTtfb(parsed.toString());

  if (status < 200 || status >= 300 || !html) {
    const err = new Error(
      isChallengeHtml(html)
        ? "Halaman stream dibatasi verifikasi keamanan target"
        : `Gagal mengambil halaman stream dengan status ${status}`
    );
    err.statusCode = status >= 400 && status < 500 ? status : 502;
    throw err;
  }

  return {
    ttfbMs,
    source: finalUrl,
    streams: extractStreamsFromHtml(html, finalUrl)
  };
}

module.exports = function (app) {
  app.get("/api/nekopoi/latest", async (req, res) => {
    const rawInput =
      typeof req.query.url === "string" && req.query.url.trim()
        ? req.query.url.trim()
        : typeof req.query.page === "string" && req.query.page.trim()
          ? req.query.page.trim()
          : "";
    try {
      const { ttfbMs, source, items } = await doLatest(rawInput);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        ttfb: `${ttfbMs}ms`,
        source,
        total: items.length,
        results: items
      });
    } catch (err) {
      console.error("[/api/nekopoi/latest]", err && err.message ? err.message : String(err));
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

  app.get("/api/nekopoi/detail", async (req, res) => {
    const rawUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
    try {
      const { ttfbMs, source, detail } = await doDetail(rawUrl);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        ttfb: `${ttfbMs}ms`,
        source,
        data: detail
      });
    } catch (err) {
      console.error("[/api/nekopoi/detail]", err && err.message ? err.message : String(err));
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

  app.get("/api/nekopoi/stream", async (req, res) => {
    const rawUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
    try {
      const { ttfbMs, source, streams } = await doStream(rawUrl);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        ttfb: `${ttfbMs}ms`,
        source,
        total: streams.length,
        streams
      });
    } catch (err) {
      console.error("[/api/nekopoi/stream]", err && err.message ? err.message : String(err));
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
/api/nekopoi/latest?page=1

/api/nekopoi/detail?url=https://nekopoi.care/tz-159-setelah-pesta-miras-aku-menyetubuhi-pacarku-dan-saudara-perempuannya-di-atas-sofa/

/api/nekopoi/stream?url=https://nekopoi.care/tz-159-setelah-pesta-miras-aku-menyetubuhi-pacarku-dan-saudara-perempuannya-di-atas-sofa/
*/