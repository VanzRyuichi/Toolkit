/**
* Name: Oktzz Komix Scraper
* Base: https://oktzz.xyz/
* Get Latest, Search, Detail
* ©: Vanzz Ryuichi
* Note: Error Fix Sendiri Yak😹
* Saluran: https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35
*/

const dns = require("node:dns").promises;
const net = require("node:net");

const MAX_BYTES = 50 * 1024 * 1024;
const BASE_URL = "https://oktzz.xyz/";
const SEARCH_BASE_URL = "https://oktzz.xyz/search";
const UA =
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

async function fetchHtmlWithTtfb(rawUrl, referer = BASE_URL, maxRedirects = 4) {
  const startTime = Date.now();
  let currentUrl = String(rawUrl);
  let res = null;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const parsed = await validatePublicUrl(currentUrl);
    res = await fetch(parsed.toString(), {
      method: "GET",
      redirect: "manual",
      headers: {
        "User-Agent": UA,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
        Referer: referer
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
  return {
    status: res.status,
    html,
    resolvedUrl: currentUrl,
    ttfbMs
  };
}

function decodeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)));
}

function stripTags(html) {
  if (!html) return "";
  return decodeHtml(
    String(html)
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();
}

function extractAttr(tag, attr) {
  const m = String(tag || "").match(
    new RegExp(`\\b${attr}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>` + "`" + `]+))`, "i")
  );
  return m ? decodeHtml((m[1] ?? m[2] ?? m[3] ?? "").trim()) : "";
}

function resolveUrl(href, baseUrl = BASE_URL) {
  if (!href || typeof href !== "string") return null;
  const trimmed = href.trim();
  if (
    !trimmed ||
    trimmed.toLowerCase().startsWith("javascript:") ||
    trimmed.toLowerCase().startsWith("mailto:") ||
    trimmed.startsWith("#")
  ) {
    return null;
  }
  try {
    return new URL(trimmed, baseUrl).toString();
  } catch {
    return null;
  }
}

function isDetailCandidate(urlStr, baseOrigin) {
  if (!urlStr) return false;
  try {
    const u = new URL(urlStr);
    if (u.origin !== baseOrigin) return false;
    const p = u.pathname.replace(/\/+$/, "") || "/";
    const excluded = new Set([
      "/",
      "/novel",
      "/bookmark",
      "/history",
      "/status",
      "/login",
      "/tos",
      "/search",
      "/api/auth/google"
    ]);
    if (excluded.has(p)) return false;
    if (p.startsWith("/_astro") || p.startsWith("/fonts") || p.startsWith("/api/")) return false;
    return /^\/[a-zA-Z0-9_-]+(\/[a-zA-Z0-9._-]+)*$/.test(p);
  } catch {
    return false;
  }
}

function extractCardItems(html, pageUrl) {
  const baseOrigin = new URL(pageUrl).origin;
  const seen = new Set();
  const items = [];

  for (const m of String(html || "").matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const attrs = m[1] || "";
    const inner = m[2] || "";
    const rawHref = extractAttr(`<a ${attrs}>`, "href");
    const fullUrl = resolveUrl(rawHref, pageUrl);
    if (!fullUrl || !isDetailCandidate(fullUrl, baseOrigin) || seen.has(fullUrl)) continue;

    const imgMatch = inner.match(/<img\b([^>]*)>/i);
    const imgSrc = imgMatch
      ? extractAttr(`<img ${imgMatch[1]}>`, "src") ||
        extractAttr(`<img ${imgMatch[1]}>`, "data-src") ||
        extractAttr(`<img ${imgMatch[1]}>`, "data-lazy-src")
      : "";
    const cover = imgSrc ? resolveUrl(imgSrc, pageUrl) : null;

    const headingMatch = inner.match(
      /<(?:h[1-6]|div|span|p)\b[^>]*>([\s\S]*?)<\/(?:h[1-6]|div|span|p)>/i
    );
    const title =
      (headingMatch ? stripTags(headingMatch[1]) : "") ||
      extractAttr(`<a ${attrs}>`, "title") ||
      (imgMatch ? extractAttr(`<img ${imgMatch[1]}>`, "alt") : "") ||
      stripTags(inner) ||
      null;

    const parsedUrl = new URL(fullUrl);
    const slug = parsedUrl.pathname.replace(/^\/+|\/+$/g, "") || null;

    seen.add(fullUrl);
    items.push({
      title,
      slug,
      url: fullUrl,
      cover
    });
  }

  return items;
}

function extractJsonLd(html) {
  const blocks = [];
  for (const m of String(html || "").matchAll(
    /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  )) {
    const txt = (m[1] || "").trim();
    if (!txt) continue;
    try {
      const parsed = JSON.parse(txt);
      if (Array.isArray(parsed)) blocks.push(...parsed);
      else blocks.push(parsed);
    } catch {}
  }
  return blocks;
}

function extractMetaContent(html, attrName, attrValue) {
  const re1 = new RegExp(
    `<meta\\b[^>]*\\b${attrName}\\s*=\\s*["']${attrValue}["'][^>]*\\bcontent\\s*=\\s*["']([^"']*)["'][^>]*>`,
    "i"
  );
  const re2 = new RegExp(
    `<meta\\b[^>]*\\bcontent\\s*=\\s*["']([^"']*)["'][^>]*\\b${attrName}\\s*=\\s*["']${attrValue}["'][^>]*>`,
    "i"
  );
  const m = String(html || "").match(re1) || String(html || "").match(re2);
  return m ? decodeHtml(m[1]).trim() : "";
}

function extractChapters(html, pageUrl) {
  const chapters = [];
  const seen = new Set();
  const pagePath = new URL(pageUrl).pathname.replace(/\/+$/, "");

  for (const m of String(html || "").matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const fullUrl = resolveUrl(extractAttr(`<a ${m[1]}>`, "href"), pageUrl);
    if (!fullUrl || seen.has(fullUrl)) continue;
    const text = stripTags(m[2]);

    let u;
    try {
      u = new URL(fullUrl);
    } catch {
      continue;
    }

    const p = u.pathname.replace(/\/+$/, "");
    const isChapterPath =
      p !== pagePath &&
      p.startsWith(pagePath) &&
      /chapter|ch[-_.]?\d+|episode|ep[-_.]?\d+|vol/i.test(p);
    const isChapterText = /^(chapter|ch\.?|episode|ep\.?)\s*\d+/i.test(text);

    if (isChapterPath || isChapterText) {
      seen.add(fullUrl);
      chapters.push({
        title: text || p.split("/").pop() || null,
        url: fullUrl
      });
    }
  }

  return chapters;
}

function extractDetail(html, pageUrl) {
  const ldBlocks = extractJsonLd(html);
  const ldMain =
    ldBlocks.find((b) => b && typeof b === "object" && (b.name || b.headline || b.image)) || {};

  const ogTitle = extractMetaContent(html, "property", "og:title");
  const titleTag = stripTags(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "");
  const h1Match = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const h1Title = h1Match ? stripTags(h1Match[1]) : "";

  const title =
    h1Title ||
    ldMain.name ||
    ldMain.headline ||
    ogTitle.replace(/\s*[-–|]\s*Oktz\.?$/i, "").trim() ||
    titleTag.replace(/\s*[-–|]\s*Oktz\.?$/i, "").trim() ||
    null;

  const metaDesc = extractMetaContent(html, "name", "description");
  const ogDesc = extractMetaContent(html, "property", "og:description");

  let synopsis = null;
  for (const pm of html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const cand = stripTags(pm[1]);
    if (cand.length > 30 && !/^belum ada isi\.?$/i.test(cand)) {
      synopsis = cand;
      break;
    }
  }
  if (!synopsis) {
    const cleanMeta = [metaDesc, ogDesc].find(
      (d) => d && !/^belum ada isi\.?(\s*belum ada isi\.?)?$/i.test(d)
    );
    synopsis =
      cleanMeta ||
      (typeof ldMain.description === "string" && ldMain.description.trim()) ||
      null;
  }

  let cover = null;
  const ldImg =
    typeof ldMain.image === "string"
      ? ldMain.image
      : Array.isArray(ldMain.image)
        ? ldMain.image[0]
        : null;
  const ogImg = extractMetaContent(html, "property", "og:image");
  for (const im of html.matchAll(/<img\b([^>]*)>/gi)) {
    const src =
      extractAttr(`<img ${im[1]}>`, "src") ||
      extractAttr(`<img ${im[1]}>`, "data-src") ||
      extractAttr(`<img ${im[1]}>`, "data-lazy-src");
    if (src && !/logo|avatar|icon/i.test(src)) {
      cover = resolveUrl(src, pageUrl);
      break;
    }
  }
  if (!cover && (ldImg || ogImg)) {
    cover = resolveUrl(ldImg || ogImg, pageUrl);
  }

  const genres = [];
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = extractAttr(`<a ${m[1]}>`, "href");
    const g = stripTags(m[2]);
    if (/genre|tag/i.test(href) && g && g.length < 40 && !genres.includes(g)) {
      genres.push(g);
    }
  }

  const chapters = extractChapters(html, pageUrl);
  const slug = new URL(pageUrl).pathname.replace(/^\/+|\/+$/g, "") || null;

  return {
    title,
    slug,
    url: pageUrl,
    cover,
    synopsis,
    genres,
    chapters
  };
}

async function doLatest(rawUrl, accTtfb) {
  const targetUrl =
    typeof rawUrl === "string" && rawUrl.trim() ? rawUrl.trim() : BASE_URL;
  const parsed = await validatePublicUrl(targetUrl);
  const fetched = await fetchHtmlWithTtfb(parsed.toString(), parsed.toString());
  if (Array.isArray(accTtfb)) accTtfb.push(fetched.ttfbMs);

  if (fetched.status < 200 || fetched.status >= 300 || !fetched.html) {
    const err = new Error(`Gagal memuat halaman utama (status ${fetched.status})`);
    err.statusCode = fetched.status >= 400 && fetched.status < 500 ? fetched.status : 502;
    throw err;
  }

  const items = extractCardItems(fetched.html, fetched.resolvedUrl);
  const media = items.map((it) => it.cover).filter(Boolean);

  return {
    source: fetched.resolvedUrl,
    input: parsed.toString(),
    data: items,
    result: items,
    media
  };
}

async function doSearch(rawQuery, accTtfb) {
  const qVal = String(rawQuery || "").trim();
  if (!qVal) {
    const err = new Error("Parameter 'q' wajib diisi");
    err.statusCode = 400;
    throw err;
  }

  const searchUrl = new URL(SEARCH_BASE_URL);
  searchUrl.searchParams.set("q", qVal);
  const parsed = await validatePublicUrl(searchUrl.toString());
  const fetched = await fetchHtmlWithTtfb(parsed.toString(), BASE_URL);
  if (Array.isArray(accTtfb)) accTtfb.push(fetched.ttfbMs);

  if (fetched.status < 200 || fetched.status >= 300 || !fetched.html) {
    const err = new Error(`Gagal memuat hasil pencarian (status ${fetched.status})`);
    err.statusCode = fetched.status >= 400 && fetched.status < 500 ? fetched.status : 502;
    throw err;
  }

  const items = extractCardItems(fetched.html, fetched.resolvedUrl);
  const media = items.map((it) => it.cover).filter(Boolean);

  return {
    source: fetched.resolvedUrl,
    input: qVal,
    data: items,
    result: items,
    media
  };
}

async function doDetail(rawInput, accTtfb) {
  const candidate = String(rawInput || "").trim();
  if (!candidate) {
    const err = new Error("Parameter 'url' wajib diisi");
    err.statusCode = 400;
    throw err;
  }

  const parsed = await validatePublicUrl(candidate);
  const fetched = await fetchHtmlWithTtfb(parsed.toString(), BASE_URL);
  if (Array.isArray(accTtfb)) accTtfb.push(fetched.ttfbMs);

  if (fetched.status < 200 || fetched.status >= 300 || !fetched.html) {
    const err = new Error(`Gagal memuat halaman detail (status ${fetched.status})`);
    err.statusCode = fetched.status >= 400 && fetched.status < 500 ? fetched.status : 502;
    throw err;
  }

  const detail = extractDetail(fetched.html, fetched.resolvedUrl);
  const media = detail.cover ? [detail.cover] : [];

  return {
    source: fetched.resolvedUrl,
    input: parsed.toString(),
    data: detail,
    result: detail,
    media
  };
}

module.exports = function (app) {
  app.get("/api/oktzz/latest", async (req, res) => {
    const url = typeof req.query.url === "string" ? req.query.url.trim() : "";
    const ttfbArr = [];
    try {
      const { source, input, data, result, media } = await doLatest(url, ttfbArr);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        source,
        input,
        data,
        result,
        media
      });
    } catch (err) {
      console.error("[/api/oktzz/latest]", err && err.message ? err.message : String(err));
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

  app.get("/api/oktzz/search", async (req, res) => {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const ttfbArr = [];
    try {
      const { source, input, data, result, media } = await doSearch(q, ttfbArr);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        source,
        input,
        data,
        result,
        media
      });
    } catch (err) {
      console.error("[/api/oktzz/search]", err && err.message ? err.message : String(err));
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

  app.get("/api/oktzz/detail", async (req, res) => {
    const url = typeof req.query.url === "string" ? req.query.url.trim() : "";
    const ttfbArr = [];
    try {
      const { source, input, data, result, media } = await doDetail(url, ttfbArr);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        source,
        input,
        data,
        result,
        media
      });
    } catch (err) {
      console.error("[/api/oktzz/detail]", err && err.message ? err.message : String(err));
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
/api/oktzz/detail?apikey=VanzBaik&url=https://oktzz.xyz/manhwa/rats-of-the-gutter
/api/oktzz/search?apikey=VanzBaik&q=Rats+of+the+Gutter
/api/oktzz/detail?apikey=VanzBaik&url=https://oktzz.xyz/manhwa/rats-of-the-gutter
*/
