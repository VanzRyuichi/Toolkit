/**
* Name: Anime KAI
* Base: https://anikai.org
* Get Latest, Search, Detail
* ©: Vanzz Ryuichi
* Note: Error Fix Sendiri Yak😹
* Saluran: https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35
*/

const dns = require("node:dns").promises;
const net = require("node:net");

const MAX_BYTES = 50 * 1024 * 1024;
const BASE_URL = "https://anikai.org";
const DEFAULT_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const EXCLUDED_EXACT_PATHS = new Set([
  "/",
  "/home",
  "/schedule",
  "/new-releases",
  "/updates",
  "/ongoing",
  "/recent",
  "/completed",
  "/about",
  "/dmca",
  "/contact",
  "/privacy",
  "/privacy-policy",
  "/terms",
  "/terms-of-service",
  "/search",
  "/filter",
  "/az-list"
]);

const EXCLUDED_PREFIXES = [
  "/genre/",
  "/type/",
  "/status/",
  "/year/",
  "/season/",
  "/studio/",
  "/producer/",
  "/tag/",
  "/filter/",
  "/az-list/",
  "/page/",
  "/css/",
  "/img/",
  "/js/",
  "/assets/",
  "/static/",
  "/api/"
];

const JUNK_TITLES = new Set([
  "animekai",
  "home",
  "schedule",
  "new releases",
  "updates",
  "ongoing",
  "recent",
  "completed",
  "watch now",
  "about",
  "dmca",
  "copyright policy",
  "movies",
  "tv series",
  "filter",
  "a-z list",
  "a–z list"
]);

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

function resolveUrl(href, baseUrl = `${BASE_URL}/`) {
  if (!href || typeof href !== "string") return null;
  const trimmed = href.trim();
  if (
    !trimmed ||
    trimmed.startsWith("#") ||
    trimmed.toLowerCase().startsWith("javascript:") ||
    trimmed.toLowerCase().startsWith("mailto:") ||
    trimmed.toLowerCase().startsWith("data:")
  ) {
    return null;
  }
  try {
    return new URL(trimmed, baseUrl).toString();
  } catch {
    return null;
  }
}

function decodeHtmlEntities(str) {
  if (!str) return "";
  return String(str)
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function stripTags(html) {
  if (!html) return "";
  return decodeHtmlEntities(
    String(html)
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/^[a-z0-9_-]+\]:[a-z0-9:[\]_-]+["']?\s*>/i, "")
      .replace(/\b[a-z0-9_-]+\]:[a-z0-9:[\]_-]+["']?\s*>/gi, " ")
  )
    .replace(/\s+/g, " ")
    .trim();
}

function extractAttr(tag, attr) {
  const m = String(tag || "").match(
    new RegExp(`\\b${attr}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>` + "`" + `]+))`, "i")
  );
  return m ? decodeHtmlEntities((m[1] ?? m[2] ?? m[3] ?? "").trim()) : "";
}

async function fetchTextOrJsonWithTtfb(targetUrl, refererUrl, isAjax = false, maxRedirects = 4) {
  const startTime = Date.now();
  let currentUrl = String(targetUrl);
  let res = null;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const parsed = await validatePublicUrl(currentUrl);
    const headers = {
      "User-Agent": DEFAULT_UA,
      Accept: isAjax
        ? "application/json, text/html, */*;q=0.8"
        : "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      Referer: refererUrl || `${BASE_URL}/`
    };
    if (isAjax) {
      headers["X-Requested-With"] = "XMLHttpRequest";
    }

    res = await fetch(parsed.toString(), {
      method: "GET",
      redirect: "manual",
      headers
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

  return {
    status: res.status,
    data,
    text,
    finalUrl: currentUrl,
    ttfbMs
  };
}

function isAnimeOrEpisodePath(pathname) {
  if (!pathname || typeof pathname !== "string") return false;
  const normalized = pathname.replace(/\/+$/, "") || "/";
  if (EXCLUDED_EXACT_PATHS.has(normalized)) return false;

  const lower = normalized.toLowerCase();
  for (const prefix of EXCLUDED_PREFIXES) {
    const bare = prefix.slice(0, -1);
    if (lower === bare || lower.startsWith(`${bare}/`)) {
      return false;
    }
  }

  if (/\/page\/\d+$/i.test(lower)) return false;
  if (/\.(?:css|js|png|jpg|jpeg|webp|gif|svg|ico|woff2?|ttf|map|json|xml|txt)$/i.test(lower)) {
    return false;
  }

  const segments = lower.split("/").filter(Boolean);
  if (segments.length === 0 || segments.length > 4) return false;

  return true;
}

function cleanTitle(rawTitle) {
  if (!rawTitle || typeof rawTitle !== "string") return null;
  let t = decodeHtmlEntities(rawTitle).replace(/\s+/g, " ").trim();
  if (/[<>]/.test(t) && /(?:\b(?:aria-label|class|href|src|data-|svg|size-\[)\b)/i.test(t)) {
    return null;
  }
  t = t.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  if (!t || t.length < 2) return null;
  if (JUNK_TITLES.has(t.toLowerCase())) return null;
  return t;
}

function extractLatestItemsFromHtml(html, baseUrl) {
  const items = [];
  const seenUrls = new Map();
  if (!html || typeof html !== "string") return items;

  for (const match of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const attrs = match[1] || "";
    const inner = match[2] || "";
    const rawHref = extractAttr(`<a ${attrs}>`, "href");
    const fullUrl = resolveUrl(rawHref, baseUrl);
    if (!fullUrl) continue;

    let parsed;
    try {
      parsed = new URL(fullUrl);
    } catch {
      continue;
    }

    if (parsed.hostname !== "anikai.org" && !parsed.hostname.endsWith(".anikai.org")) {
      continue;
    }

    const path = parsed.pathname || "/";
    if (!isAnimeOrEpisodePath(path)) continue;

    const imgMatch = inner.match(/<img\b([^>]*)>/i);
    let hasPoster = false;
    let imgAlt = "";
    if (imgMatch) {
      const rawSrc =
        extractAttr(`<img ${imgMatch[1]}>`, "data-src") ||
        extractAttr(`<img ${imgMatch[1]}>`, "data-lazy-src") ||
        extractAttr(`<img ${imgMatch[1]}>`, "data-original") ||
        extractAttr(`<img ${imgMatch[1]}>`, "src");
      const resolvedPoster = resolveUrl(rawSrc, baseUrl);
      if (resolvedPoster && !/\/img\/logo/i.test(resolvedPoster)) {
        hasPoster = true;
      }
      imgAlt = extractAttr(`<img ${imgMatch[1]}>`, "alt");
    }

    const attrTitle =
      extractAttr(`<a ${attrs}>`, "title") ||
      extractAttr(`<a ${attrs}>`, "data-title") ||
      extractAttr(`<a ${attrs}>`, "aria-label");

    const headingMatch = inner.match(
      /<(?:h[1-6]|div|span|p)\b[^>]*>([\s\S]*?)<\/(?:h[1-6]|div|span|p)>/i
    );
    const headingText = headingMatch ? stripTags(headingMatch[1]) : "";
    const innerText = stripTags(inner);

    const title =
      cleanTitle(attrTitle) ||
      cleanTitle(headingText) ||
      cleanTitle(imgAlt) ||
      cleanTitle(innerText);

    if (!title) continue;

    const slug = path.replace(/^\/+|\/+$/g, "") || null;
    const normalizedUrl = `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}/`;

    const existingIdx = seenUrls.get(normalizedUrl);
    if (existingIdx !== undefined) {
      const existing = items[existingIdx];
      if (title.length > existing.title.length && !existing.title.includes(title)) {
        existing.title = title;
      }
      continue;
    }

    const segs = path.split("/").filter(Boolean);
    const looksLikeAnimeLink =
      hasPoster || segs.length >= 2 || /-(?:episode|ep)-\d+|watch|anime/i.test(path);

    if (!looksLikeAnimeLink) continue;

    seenUrls.set(normalizedUrl, items.length);
    items.push({
      title,
      url: normalizedUrl,
      slug
    });
  }

  return items;
}

function extractItemsFromJsonPayload(payload, baseUrl) {
  const items = [];
  const seen = new Set();

  function walk(node) {
    if (!node) return;
    if (Array.isArray(node)) {
      for (const el of node) walk(el);
      return;
    }
    if (typeof node !== "object") return;

    const rawTitle = node.title || node.name || node.anime_title || node.english_title || null;
    const rawUrl = node.url || node.link || node.href || node.slug || null;

    const title = cleanTitle(typeof rawTitle === "string" ? rawTitle : "");
    const resolved =
      typeof rawUrl === "string"
        ? resolveUrl(
            rawUrl.startsWith("/") || rawUrl.startsWith("http") ? rawUrl : `/${rawUrl}/`,
            baseUrl
          )
        : null;

    if (title && resolved) {
      try {
        const parsed = new URL(resolved);
        if (
          (parsed.hostname === "anikai.org" || parsed.hostname.endsWith(".anikai.org")) &&
          isAnimeOrEpisodePath(parsed.pathname)
        ) {
          const normalizedUrl = `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}/`;
          if (!seen.has(normalizedUrl)) {
            seen.add(normalizedUrl);
            items.push({
              title,
              url: normalizedUrl,
              slug: parsed.pathname.replace(/^\/+|\/+$/g, "") || null
            });
          }
        }
      } catch {}
    }

    for (const val of Object.values(node)) {
      if (val && typeof val === "object") walk(val);
    }
  }

  walk(payload);
  return items;
}

async function tryFetchLatestFallbackEndpoints(baseUrl, pageNum, accTtfb) {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const candidateUrls = [
    `${cleanBase}/home/`,
    `${cleanBase}/updates/`,
    `${cleanBase}/recent/`,
    `${cleanBase}/new-releases/`,
    `${cleanBase}/ajax/home/latest-updates?page=${pageNum}`,
    `${cleanBase}/api/latest?page=${pageNum}`
  ];

  for (const candidate of candidateUrls) {
    try {
      const r = await fetchTextOrJsonWithTtfb(candidate, `${BASE_URL}/`, false);
      if (Array.isArray(accTtfb)) accTtfb.push(r.ttfbMs);
      if (r.status >= 200 && r.status < 400) {
        if (r.data && typeof r.data === "object") {
          const parsedJson = extractItemsFromJsonPayload(r.data, candidate);
          if (parsedJson.length > 0) {
            return { items: parsedJson, url: candidate, status: r.status };
          }
        } else if (typeof r.text === "string" && r.text.trim()) {
          const parsedHtml = extractLatestItemsFromHtml(r.text, candidate);
          if (parsedHtml.length > 0) {
            return { items: parsedHtml, url: candidate, status: r.status };
          }
        }
      }
    } catch {}
  }

  return null;
}

function normalizeSearchKeyword(rawInput) {
  let text = "";

  if (typeof rawInput === "string") {
    text = rawInput.trim();
  } else if (rawInput && typeof rawInput === "object") {
    text = String(
      rawInput.query ||
        rawInput.keyword ||
        rawInput.q ||
        rawInput.title ||
        rawInput.url ||
        ""
    ).trim();
  }

  if (!text) return "";

  if (/^https?:\/\//i.test(text)) {
    try {
      const parsed = new URL(text);
      const segments = parsed.pathname
        .split("/")
        .map((s) => decodeURIComponent(s).trim())
        .filter(Boolean);

      const candidateSlug =
        segments.length > 0 ? segments[segments.length - 1] : parsed.hostname;

      const cleanedSlug = candidateSlug
        .replace(/\.(html?|php|aspx?)$/i, "")
        .replace(/[-_]+(episode|ep|eps|season|s)\s*[-_]?\d+.*$/i, "")
        .replace(
          /[-_]+(subtitle|sub|sub-indo|subtitle-indonesia|indo|english|eng|dub|raw).*$/i,
          ""
        )
        .replace(/[-_]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();

      if (cleanedSlug && !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(cleanedSlug)) {
        return cleanedSlug;
      }
    } catch {}
  }

  return text
    .replace(/^https?:\/\/[^\s/]+/i, "")
    .replace(/[-_]+(episode|ep|eps)\s*[-_]?\d+.*$/i, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractAnimeItems(html) {
  const results = [];
  const seen = new Set();
  if (typeof html !== "string" || !html) return results;

  const mainMatch =
    html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) ||
    html.match(
      /<div\b[^>]*(?:id|class)=["'][^"']*(?:search|filter|result|list|catalog|grid|anime)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i
    );
  const searchScopeHtml = mainMatch && mainMatch[1] ? mainMatch[1] : html;

  const excludedPrefixes = [
    "/",
    "/filter",
    "/az-list",
    "/genre",
    "/genres",
    "/type",
    "/types",
    "/status",
    "/year",
    "/years",
    "/season",
    "/seasons",
    "/css",
    "/js",
    "/img",
    "/images",
    "/assets",
    "/static",
    "/api",
    "/dmca",
    "/privacy",
    "/terms",
    "/contact",
    "/login",
    "/register",
    "/user",
    "/profile"
  ];

  const baseOrigin = new URL(BASE_URL).origin;
  const anchorRegex =
    /<a\b[^>]*\bhref\s*=\s*(?:"([^"'#]+)"|'([^"'#]+)'|([^\s"'#<>]+))[^>]*>([\s\S]*?)<\/a>/gi;
  let match;

  while ((match = anchorRegex.exec(searchScopeHtml)) !== null) {
    const rawHref = (match[1] || match[2] || match[3] || "").trim();
    const innerHtml = match[4] || "";

    if (
      !rawHref ||
      rawHref.toLowerCase().startsWith("javascript:") ||
      rawHref.toLowerCase().startsWith("mailto:")
    ) {
      continue;
    }

    let parsedUrl;
    try {
      parsedUrl = new URL(rawHref, `${BASE_URL}/`);
    } catch {
      continue;
    }

    if (parsedUrl.origin !== baseOrigin) continue;

    const pathname = parsedUrl.pathname.replace(/\/+$/, "/") || "/";
    if (pathname === "/") continue;

    const isExcluded = excludedPrefixes.some((prefix) => {
      if (prefix === "/") return pathname === "/";
      return pathname === prefix || pathname.startsWith(`${prefix}/`);
    });
    if (isExcluded) continue;

    const isExplicitDetail = /^\/(anime|watch|series|movie|detail|info)\/[^/]+\/?$/i.test(
      pathname
    );
    const isSingleSegmentSlug = /^\/[^/?#]+\/?$/i.test(pathname);
    if (!isExplicitDetail && !isSingleSegmentSlug) continue;

    const fullUrl = `${parsedUrl.origin}${pathname}`;
    if (seen.has(fullUrl)) continue;

    const tagStr = match[0];
    const titleAttrMatch = tagStr.match(
      /\b(?:title|data-title|data-jname|aria-label)\s*=\s*(?:"([^"]+)"|'([^']+)')/i
    );
    const altAttrMatch = innerHtml.match(/\balt\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
    const imgMatch = innerHtml.match(
      /<img\b[^>]*\b(?:data-src|data-lazy-src|src)\s*=\s*(?:"([^"]+)"|'([^']+)')/i
    );

    const strippedText = innerHtml
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    const rawTitle =
      (titleAttrMatch && (titleAttrMatch[1] || titleAttrMatch[2])) ||
      (altAttrMatch && (altAttrMatch[1] || altAttrMatch[2])) ||
      strippedText;

    const title = decodeHtmlEntities(rawTitle).replace(/\s+/g, " ").trim();
    if (!title || title.length < 2) continue;

    const slug = pathname.replace(/^\/|\/$/g, "");
    if (!slug) continue;

    seen.add(fullUrl);
    const item = { title, url: fullUrl, slug };

    const rawImg = imgMatch && (imgMatch[1] || imgMatch[2]);
    if (rawImg) {
      try {
        item.thumbnail = new URL(rawImg, `${BASE_URL}/`).href;
      } catch {}
    }

    results.push(item);
  }

  return results;
}

function normalizeTargetUrl(input) {
  let raw = "";
  if (typeof input === "string") {
    raw = input.trim();
  } else if (input && typeof input === "object") {
    raw = String(input.url || input.link || input.episodeUrl || input.slug || "").trim();
  }
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith("/")) return `${BASE_URL}${raw}`;
  return `${BASE_URL}/${raw.replace(/^\/+/, "")}`;
}

function extractGenres(html) {
  const genres = [];
  const seenGenres = new Set();
  if (typeof html !== "string" || !html) return genres;

  const genreHrefRegex =
    /<a\b[^>]*\bhref\s*=\s*(?:"([^"]*(?:\/genres?\/)[^"]+)"|'([^']*(?:\/genres?\/)[^']+)')[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = genreHrefRegex.exec(html)) !== null) {
    const gName = stripTags(m[3]);
    if (gName && gName.length <= 40 && !seenGenres.has(gName.toLowerCase())) {
      seenGenres.add(gName.toLowerCase());
      genres.push(gName);
    }
  }

  if (genres.length === 0) {
    const blockMatch = html.match(
      /(?:Genres?|Genre)\s*:?\s*<\/(?:span|div|dt|strong|b|p|label)>\s*<(?:div|dd|p|span|ul)[^>]*>([\s\S]*?)<\/(?:div|dd|p|span|ul)>/i
    );
    if (blockMatch && blockMatch[1]) {
      const innerAnchors = blockMatch[1].match(/<a\b[^>]*>([\s\S]*?)<\/a>/gi) || [];
      if (innerAnchors.length > 0) {
        for (const aTag of innerAnchors) {
          const gName = stripTags(aTag);
          if (gName && gName.length <= 40 && !seenGenres.has(gName.toLowerCase())) {
            seenGenres.add(gName.toLowerCase());
            genres.push(gName);
          }
        }
      } else {
        const parts = stripTags(blockMatch[1])
          .split(/[,|•/]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        for (const part of parts) {
          if (part.length <= 40 && !seenGenres.has(part.toLowerCase())) {
            seenGenres.add(part.toLowerCase());
            genres.push(part);
          }
        }
      }
    }
  }

  return genres;
}

function extractDescription(html) {
  if (typeof html !== "string" || !html) return "";
  const candidates = [];

  const synopsisMatch = html.match(
    /<(?:div|p|section)\b[^>]*(?:class|id)\s*=\s*(?:"[^"]*(?:synopsis|description|desc|summary|plot|story)[^"]*"|'[^']*(?:synopsis|description|desc|summary|plot|story)[^']*')[^>]*>([\s\S]*?)<\/(?:div|p|section)>/i
  );
  if (synopsisMatch && synopsisMatch[1]) {
    candidates.push(stripTags(synopsisMatch[1]));
  }

  const ogDescMatch =
    html.match(
      /<meta\b[^>]*\bproperty\s*=\s*(?:"og:description"|'og:description')[^>]*\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i
    ) ||
    html.match(
      /<meta\b[^>]*\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*\bproperty\s*=\s*(?:"og:description"|'og:description')/i
    ) ||
    html.match(
      /<meta\b[^>]*\bname\s*=\s*(?:"description"|'description')[^>]*\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i
    );
  if (ogDescMatch) {
    candidates.push(stripTags(ogDescMatch[1] || ogDescMatch[2] || ""));
  }

  for (const cand of candidates) {
    if (cand && cand.length >= 15) return cand;
  }
  return candidates[0] || "";
}

function buildEpisodeUrl(parsedPage, pagePath, rawHref, epParam) {
  if (rawHref) {
    const cleanedHref = decodeHtmlEntities(String(rawHref).trim());
    if (cleanedHref && !cleanedHref.startsWith("javascript:") && !cleanedHref.startsWith("#")) {
      try {
        const epUrl = new URL(cleanedHref, parsedPage.href);
        if (epUrl.origin === parsedPage.origin) {
          const normPathname = epUrl.pathname.replace(/\/+$/, "");
          if (normPathname !== pagePath || epUrl.search) {
            return `${epUrl.origin}${normPathname}/${epUrl.search}`;
          }
        }
      } catch {}
    }
  }

  if (epParam !== undefined && epParam !== null && String(epParam).trim() !== "") {
    const val = encodeURIComponent(String(epParam).trim());
    return `${parsedPage.origin}${pagePath}/?ep=${val}`;
  }

  return "";
}

function extractEpisodesFromHtml(html, pageUrl, baseSlug, pagePath, parsedPage) {
  const episodes = [];
  const seenUrls = new Set();
  if (typeof html !== "string" || !html) return episodes;

  function addEpisode(rawHref, rawLabel, attrNum) {
    const numFromAttr = attrNum ? String(attrNum).trim() : "";
    const labelText = stripTags(rawLabel);

    let epUrlObj = null;
    if (rawHref) {
      const cleanedHref = decodeHtmlEntities(String(rawHref).trim());
      if (cleanedHref && !cleanedHref.startsWith("javascript:") && !cleanedHref.startsWith("#")) {
        try {
          epUrlObj = new URL(cleanedHref, pageUrl);
        } catch {
          epUrlObj = null;
        }
      }
    }

    if (epUrlObj && epUrlObj.origin !== parsedPage.origin) return;

    const normPathname = epUrlObj ? epUrlObj.pathname.replace(/\/+$/, "") : "";
    if (
      normPathname &&
      (normPathname === "/" ||
        normPathname.startsWith("/filter") ||
        normPathname.startsWith("/az-list") ||
        normPathname.startsWith("/genre") ||
        normPathname.startsWith("/genres") ||
        normPathname.startsWith("/type") ||
        normPathname.startsWith("/status") ||
        normPathname.startsWith("/year") ||
        normPathname.startsWith("/css") ||
        normPathname.startsWith("/js") ||
        normPathname.startsWith("/img"))
    ) {
      return;
    }

    const numFromPath = epUrlObj
      ? epUrlObj.searchParams.get("ep") ||
        epUrlObj.searchParams.get("episode") ||
        (normPathname.match(/(?:\/ep-|\/episode-|-ep-|-episode-|\/)(\d+(?:\.\d+)?)$/i) || [])[1] ||
        ""
      : "";

    const numFromText =
      (labelText.match(/(?:episode|ep\.?)\s*(\d+(?:\.\d+)?)/i) ||
        labelText.match(/^(\d+(?:\.\d+)?)$/) ||
        [])[1] || "";

    const episodeNumber = numFromAttr || numFromPath || numFromText || "";
    const isSameWatchBase =
      epUrlObj &&
      baseSlug &&
      (normPathname === `/watch/${baseSlug}` ||
        normPathname.startsWith(`/watch/${baseSlug}/`) ||
        normPathname.startsWith(`/watch/${baseSlug}-`));
    const hasEpisodePattern =
      epUrlObj &&
      (/\/watch\/[^/]+\/[^/]+/i.test(normPathname) ||
        /[?&](?:ep|episode)=/i.test(epUrlObj.search) ||
        /episode-\d+/i.test(normPathname));

    if (!(isSameWatchBase || hasEpisodePattern || numFromAttr || numFromText)) return;

    const fullEpUrl = buildEpisodeUrl(parsedPage, pagePath, rawHref, episodeNumber);
    if (!fullEpUrl) return;

    const targetNorm = new URL(fullEpUrl).pathname.replace(/\/+$/, "");
    const targetSearch = new URL(fullEpUrl).search;
    if (targetNorm === pagePath && !targetSearch) return;
    if (seenUrls.has(fullEpUrl)) return;
    seenUrls.add(fullEpUrl);

    episodes.push({
      episode: episodeNumber ? Number(episodeNumber) || episodeNumber : episodes.length + 1,
      title:
        labelText ||
        (episodeNumber ? `Episode ${episodeNumber}` : `Episode ${episodes.length + 1}`),
      url: fullEpUrl
    });
  }

  const anchorRegex = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let aMatch;
  while ((aMatch = anchorRegex.exec(html)) !== null) {
    const attrs = aMatch[1] || "";
    const inner = aMatch[2] || "";
    const hrefMatch = attrs.match(/\bhref\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"'<>]+))/i);
    const dataNumMatch = attrs.match(
      /\bdata-(?:num|ep|episode|number|id|slug)\s*=\s*(?:"([^"]+)"|'([^']+)')/i
    );
    addEpisode(
      hrefMatch ? hrefMatch[1] || hrefMatch[2] || hrefMatch[3] : "",
      inner,
      dataNumMatch ? dataNumMatch[1] || dataNumMatch[2] : ""
    );
  }

  const dataEpRegex =
    /<(?:li|button|div|span|option)\b([^>]*)>([\s\S]*?)<\/(?:li|button|div|span|option)>/gi;
  let dMatch;
  while ((dMatch = dataEpRegex.exec(html)) !== null) {
    const attrs = dMatch[1] || "";
    const inner = dMatch[2] || "";
    const urlAttrMatch = attrs.match(/\bdata-(?:url|href|link)\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
    const numAttrMatch = attrs.match(
      /\bdata-(?:ep|episode|num|number)\s*=\s*(?:"([^"]+)"|'([^']+)')/i
    );
    const rawUrl = urlAttrMatch ? urlAttrMatch[1] || urlAttrMatch[2] : "";
    const rawNum = numAttrMatch ? numAttrMatch[1] || numAttrMatch[2] : "";
    if (rawUrl || rawNum) addEpisode(rawUrl, inner, rawNum);
  }

  const scriptRegex = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let sMatch;
  while ((sMatch = scriptRegex.exec(html)) !== null) {
    const scriptBody = sMatch[1] || "";
    if (baseSlug) {
      const escapedSlug = baseSlug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const urlMatches =
        scriptBody.match(
          new RegExp(`(?:https?:\\/\\/anikai\\.org)?\\/watch\\/${escapedSlug}[^"'\\s<>]*`, "gi")
        ) || [];
      for (const u of urlMatches) addEpisode(u, "", "");
    }

    const epObjRegex =
      /["']?(?:episode|ep|number)["']?\s*[:=]\s*["']?(\d+(?:\.\d+)?)["']?/gi;
    let eMatch;
    const foundNums = new Set();
    while ((eMatch = epObjRegex.exec(scriptBody)) !== null) {
      const n = eMatch[1];
      if (!foundNums.has(n) && Number(n) > 0 && Number(n) <= 5000) {
        foundNums.add(n);
        addEpisode(`${pagePath}/?ep=${encodeURIComponent(n)}`, `Episode ${n}`, n);
      }
    }
  }

  return episodes;
}

function findAjaxEpisodeEndpoints(html, pageUrl, baseSlug) {
  const endpoints = [];
  const seen = new Set();
  if (typeof html !== "string" || !html) return endpoints;

  const numericIdMatch = baseSlug.match(/-(\d+)$/);
  const animeId = numericIdMatch ? numericIdMatch[1] : "";
  const candidatePaths = [];

  const pathRegex =
    /(?:["'`])(\/(?:ajax|api|episode|episodes|eplist|ep-list|watch)[^"'`\s?]*)(?:\?[^"'`\s]*)?(?:["'`])/gi;
  let pMatch;
  while ((pMatch = pathRegex.exec(html)) !== null) {
    candidatePaths.push(pMatch[1]);
  }

  if (animeId) {
    candidatePaths.push(
      `/ajax/episodes/list?id=${encodeURIComponent(animeId)}`,
      `/ajax/episode/list?id=${encodeURIComponent(animeId)}`,
      `/api/episodes?id=${encodeURIComponent(animeId)}`,
      `/api/episode/list?id=${encodeURIComponent(animeId)}`
    );
  }

  for (const relPath of candidatePaths) {
    try {
      const baseEpUrl = new URL(relPath, pageUrl);
      if (
        animeId &&
        !baseEpUrl.searchParams.has("id") &&
        !baseEpUrl.searchParams.has("anime_id") &&
        !baseEpUrl.searchParams.has("ani_id")
      ) {
        baseEpUrl.searchParams.set("id", animeId);
      }
      if (!seen.has(baseEpUrl.href)) {
        seen.add(baseEpUrl.href);
        endpoints.push(baseEpUrl.href);
      }
    } catch {}
  }

  return endpoints;
}

async function fetchEpisodesFromAjax(
  ajaxUrls,
  refererUrl,
  pageUrl,
  baseSlug,
  pagePath,
  parsedPage,
  accTtfb
) {
  const collected = [];
  const seenUrls = new Set();

  for (const ajaxUrl of ajaxUrls.slice(0, 8)) {
    try {
      const resp = await fetchTextOrJsonWithTtfb(ajaxUrl, refererUrl, true);
      if (Array.isArray(accTtfb)) accTtfb.push(resp.ttfbMs);
      if (resp.status >= 400 || !resp.data) continue;

      let htmlChunk = "";
      if (typeof resp.data === "string") {
        htmlChunk = resp.data;
      } else if (typeof resp.data === "object") {
        htmlChunk =
          resp.data.html ||
          resp.data.data ||
          resp.data.result ||
          resp.data.content ||
          JSON.stringify(resp.data);
      }

      const eps = extractEpisodesFromHtml(htmlChunk, pageUrl, baseSlug, pagePath, parsedPage);
      for (const ep of eps) {
        if (!seenUrls.has(ep.url)) {
          seenUrls.add(ep.url);
          collected.push(ep);
        }
      }
      if (collected.length > 0) break;
    } catch {}
  }

  return collected;
}

function extractEpisodeCountHint(html) {
  if (typeof html !== "string" || !html) return 0;
  const patterns = [
    /(?:total\s*)?episodes?\s*[:\-–—]?\s*(\d{1,4})\b/i,
    /\b(\d{1,4})\s*(?:eps?|episodes?)\b/i,
    /"totalEpisodes"\s*[:=]\s*(\d{1,4})/i,
    /"episodesCount"\s*[:=]\s*(\d{1,4})/i
  ];
  for (const pat of patterns) {
    const m = html.match(pat);
    if (m && m[1]) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > 1 && n <= 3000) return n;
    }
  }
  return 0;
}

function synthesizeEpisodesFromCount(count, parsedPage, pagePath) {
  const episodes = [];
  const safeCount = Math.min(Math.max(Number(count) || 0, 0), 2000);
  for (let i = 1; i <= safeCount; i += 1) {
    episodes.push({
      episode: i,
      title: `Episode ${i}`,
      url: `${parsedPage.origin}${pagePath}/?ep=${i}`
    });
  }
  return episodes;
}

async function doLatest(rawPage) {
  const parsedPage = Number(rawPage);
  const pageNum = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;
  const targetUrl = pageNum > 1 ? `${BASE_URL}/page/${pageNum}/` : `${BASE_URL}/`;
  await validatePublicUrl(targetUrl);

  const ttfbArr = [];
  const pageResult = await fetchTextOrJsonWithTtfb(targetUrl, `${BASE_URL}/`, false);
  ttfbArr.push(pageResult.ttfbMs);

  let { status, text, finalUrl, data: rawData } = pageResult;
  if (status < 200 || status >= 400 || typeof text !== "string" || !text.trim()) {
    const err = new Error(`Gagal memuat halaman latest (status ${status})`);
    err.statusCode = status >= 400 && status < 500 ? status : 502;
    throw err;
  }

  let items =
    typeof rawData === "object" && rawData !== null
      ? extractItemsFromJsonPayload(rawData, finalUrl)
      : extractLatestItemsFromHtml(text, finalUrl);

  if (items.length === 0) {
    const fallback = await tryFetchLatestFallbackEndpoints(BASE_URL, pageNum, ttfbArr);
    if (fallback && fallback.items.length > 0) {
      items = fallback.items;
      finalUrl = fallback.url;
      status = fallback.status;
    }
  }

  return {
    source: BASE_URL,
    input: pageNum,
    data: {
      page: pageNum,
      url: finalUrl,
      total: items.length,
      items
    },
    result: items
  };
}

async function doSearch(rawInput) {
  const query = normalizeSearchKeyword(rawInput);
  if (!query) {
    const err = new Error("Parameter 'keyword' atau 'q' wajib diisi");
    err.statusCode = 400;
    throw err;
  }

  const searchUrl = `${BASE_URL}/filter/?keyword=${encodeURIComponent(query)}`;
  await validatePublicUrl(searchUrl);

  const res = await fetchTextOrJsonWithTtfb(searchUrl, `${BASE_URL}/`, false);
  if (res.status >= 400 && !res.text) {
    const err = new Error(`Gagal memuat hasil pencarian (status ${res.status})`);
    err.statusCode = res.status >= 400 && res.status < 500 ? res.status : 502;
    throw err;
  }

  const items = extractAnimeItems(res.text);
  return {
    source: BASE_URL,
    input: query,
    data: items,
    result: items
  };
}

async function doDetail(rawInput) {
  const targetUrl = normalizeTargetUrl(rawInput);
  if (!targetUrl) {
    const err = new Error("Parameter 'url' wajib diisi");
    err.statusCode = 400;
    throw err;
  }

  const parsedPage = await validatePublicUrl(targetUrl);
  const ttfbArr = [];
  const res = await fetchTextOrJsonWithTtfb(parsedPage.href, `${BASE_URL}/`, false);
  ttfbArr.push(res.ttfbMs);

  if (res.status >= 400 && !res.text) {
    const err = new Error(`Gagal memuat halaman detail (status ${res.status})`);
    err.statusCode = res.status >= 400 && res.status < 500 ? res.status : 502;
    throw err;
  }

  const html = res.text;
  const pagePath = parsedPage.pathname.replace(/\/+$/, "");
  const baseSlug = pagePath.replace(/^\/watch\//i, "").replace(/^\/+/, "");

  const h1Match = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const ogTitleMatch = html.match(
    /<meta\b[^>]*\bproperty\s*=\s*(?:"og:title"|'og:title')[^>]*\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i
  );
  const titleTagMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);

  const title =
    (h1Match && stripTags(h1Match[1])) ||
    (ogTitleMatch &&
      decodeHtmlEntities(ogTitleMatch[1] || ogTitleMatch[2] || "")
        .replace(/\s*[|\-–—]\s*AnimeKai.*$/i, "")
        .trim()) ||
    (titleTagMatch &&
      stripTags(titleTagMatch[1])
        .replace(/\s*[|\-–—]\s*AnimeKai.*$/i, "")
        .trim()) ||
    baseSlug;

  const description = extractDescription(html);

  const ogImageMatch = html.match(
    /<meta\b[^>]*\bproperty\s*=\s*(?:"og:image"|'og:image')[^>]*\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i
  );
  let poster = "";
  if (ogImageMatch && (ogImageMatch[1] || ogImageMatch[2])) {
    const rawPoster = ogImageMatch[1] || ogImageMatch[2];
    try {
      poster = new URL(rawPoster, `${BASE_URL}/`).href;
    } catch {
      poster = rawPoster;
    }
  }

  const genres = extractGenres(html);
  let episodes = extractEpisodesFromHtml(html, parsedPage.href, baseSlug, pagePath, parsedPage);

  if (episodes.length === 0) {
    const ajaxUrls = findAjaxEpisodeEndpoints(html, parsedPage.href, baseSlug);
    if (ajaxUrls.length > 0) {
      episodes = await fetchEpisodesFromAjax(
        ajaxUrls,
        parsedPage.href,
        parsedPage.href,
        baseSlug,
        pagePath,
        parsedPage,
        ttfbArr
      );
    }
  }

  if (episodes.length === 0) {
    const hintedCount = extractEpisodeCountHint(html);
    if (hintedCount > 1) {
      episodes = synthesizeEpisodesFromCount(hintedCount, parsedPage, pagePath);
    }
  }

  if (episodes.length === 0 && /^\/watch\/[^/]+$/i.test(pagePath)) {
    episodes.push({
      episode: 1,
      title: title || "Episode 1",
      url: `${parsedPage.origin}${pagePath}/`
    });
  }

  const detail = {
    title,
    slug: baseSlug,
    url: parsedPage.href,
    poster,
    description,
    genres,
    totalEpisodes: episodes.length,
    episodes
  };

  return {
    source: BASE_URL,
    input: parsedPage.href,
    data: detail,
    result: detail.episodes
  };
}

module.exports = function (app) {
  app.get("/api/anikai/latest", async (req, res) => {
    const page = typeof req.query.page === "string" ? req.query.page.trim() : "1";
    try {
      const { source, input, data, result } = await doLatest(page);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        source,
        input,
        data,
        result
      });
    } catch (err) {
      console.error("[/api/anikai/latest]", err && err.message ? err.message : String(err));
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

  app.get("/api/anikai/search", async (req, res) => {
    const keyword =
      typeof req.query.keyword === "string" && req.query.keyword.trim()
        ? req.query.keyword.trim()
        : typeof req.query.q === "string"
          ? req.query.q.trim()
          : "";
    try {
      const { source, input, data, result } = await doSearch(keyword);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        source,
        input,
        data,
        result
      });
    } catch (err) {
      console.error("[/api/anikai/search]", err && err.message ? err.message : String(err));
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

  app.get("/api/anikai/detail", async (req, res) => {
    const url = typeof req.query.url === "string" ? req.query.url.trim() : "";
    try {
      const { source, input, data, result } = await doDetail(url);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        source,
        input,
        data,
        result
      });
    } catch (err) {
      console.error("[/api/anikai/detail]", err && err.message ? err.message : String(err));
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
/api/anikai/latest?page=1

/api/anikai/search?keyword=Frieren

/api/anikai/detail?url=https://anikai.org/watch/renegade-immortal-456/
*/
