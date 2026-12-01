/**
Nama: AmFinder
Saluran: https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35
Note: Error Fix Sndri😹
*/


const axios = require("axios");
const dns = require("dns").promises;
const net = require("net");

const MAX_BYTES = 50 * 1024 * 1024;
const SOURCE = "https://tiktok.com/";

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,application/json,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9,id;q=0.8",
  Referer: "https://www.tiktok.com/",
  "Upgrade-Insecure-Requests": "1"
};

const ALIGHT_LINK_REGEX =
  /https?:\/\/alightcreative\.com\/am\/share\/u\/[^\s"'<>)\]]+/gi;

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

async function safeRequest(config, redirectCount = 0) {
  if (redirectCount > 5) {
    const err = new Error("Terlalu banyak pengalihan URL");
    err.statusCode = 400;
    throw err;
  }

  const targetUrl = await validateTargetUrl(config.url);
  const startTime = Date.now();
  const res = await axios({
    ...config,
    url: targetUrl,
    maxContentLength: MAX_BYTES,
    maxBodyLength: MAX_BYTES,
    maxRedirects: 0,
    validateStatus: (status) => status >= 100 && status < 600
  });

  if (res.status >= 300 && res.status < 400) {
    const location = res.headers?.location;
    if (!location) {
      return { res, ttfbMs: Date.now() - startTime, finalUrl: targetUrl };
    }
    const nextUrl = new URL(location, targetUrl).toString();
    return safeRequest({ ...config, url: nextUrl }, redirectCount + 1);
  }

  const ttfbMs = Date.now() - startTime;
  return { res, ttfbMs, finalUrl: targetUrl };
}

function normalizeInputUrl(rawInput) {
  if (typeof rawInput === "string") {
    return rawInput.trim();
  }
  if (rawInput && typeof rawInput === "object") {
    const candidate =
      rawInput.url || rawInput.videoUrl || rawInput.link || rawInput.input || "";
    return typeof candidate === "string" ? candidate.trim() : "";
  }
  return "";
}

function isValidHttpUrl(str) {
  if (typeof str !== "string" || !str.trim()) {
    return false;
  }
  try {
    const u = new URL(str.trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch (_) {
    return false;
  }
}

function decodeEscapedUrl(raw) {
  if (typeof raw !== "string") {
    return null;
  }
  let cleaned = raw.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  cleaned = cleaned
    .replace(/\\u002F/gi, "/")
    .replace(/\\u003A/gi, ":")
    .replace(/\\u003F/gi, "?")
    .replace(/\\u0026/gi, "&")
    .replace(/\\u003D/gi, "=")
    .replace(/\\\//g, "/")
    .replace(/&amp;/gi, "&")
    .trim();

  if (!/^https?:\/\//i.test(cleaned)) {
    return null;
  }
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch (_) {
    return null;
  }
}

function normalizeResolvedVideoUrl(candidate, baseUrl = "https://www.tikwm.com") {
  if (typeof candidate !== "string" || !candidate.trim()) {
    return null;
  }
  const decoded = decodeEscapedUrl(candidate);
  if (decoded) {
    return decoded;
  }
  const trimmed = candidate.trim();
  if (trimmed.startsWith("/")) {
    try {
      return new URL(trimmed, baseUrl).toString();
    } catch (_) {
      return null;
    }
  }
  return null;
}

function cleanAlightUrl(rawUrl) {
  if (typeof rawUrl !== "string") {
    return null;
  }
  const cleaned = rawUrl.trim().replace(/[.,!?;:'"’”)\]]+$/g, "");
  try {
    const u = new URL(cleaned);
    if (
      u.hostname.toLowerCase() === "alightcreative.com" &&
      /^\/am\/share\/u\/[^/]+/i.test(u.pathname)
    ) {
      return `https://alightcreative.com${u.pathname}${u.search}`;
    }
  } catch (_) {
    return null;
  }
  return null;
}

function extractAlightUrlsFromText(text) {
  if (
    typeof text !== "string" ||
    !text ||
    !text.includes("alightcreative.com")
  ) {
    return [];
  }
  const decoded = text
    .replace(/\\u002F/gi, "/")
    .replace(/\\u003A/gi, ":")
    .replace(/\\u003F/gi, "?")
    .replace(/\\u0026/gi, "&")
    .replace(/\\u003D/gi, "=")
    .replace(/&amp;/gi, "&");

  const matches = decoded.match(ALIGHT_LINK_REGEX) || [];
  const results = [];
  for (const m of matches) {
    const normalized = cleanAlightUrl(m);
    if (normalized && !results.includes(normalized)) {
      results.push(normalized);
    }
  }
  return results;
}

function extractVideoIdFromUrl(urlStr) {
  if (typeof urlStr !== "string") {
    return null;
  }
  const match = urlStr.match(/\/(?:video|photo)\/(\d+)/);
  if (match && match[1]) {
    return match[1];
  }
  const queryMatch = urlStr.match(/[?&](?:item_id|aweme_id|video_id)=(\d+)/);
  return queryMatch && queryMatch[1] ? queryMatch[1] : null;
}

function addLinkEntries(out, seenUrls, urls, meta) {
  for (const url of urls) {
    if (!url || seenUrls.has(url)) {
      continue;
    }
    seenUrls.add(url);
    out.push({
      url,
      sourceType: meta.sourceType,
      commentId: meta.commentId || null,
      author: meta.author || null
    });
  }
}

function scanObjectForCaptionLinks(
  node,
  out,
  seenUrls,
  depth = 0,
  visited = new WeakSet()
) {
  if (!node || typeof node !== "object" || depth > 7 || visited.has(node)) {
    return;
  }
  visited.add(node);

  if (Array.isArray(node)) {
    for (const item of node) {
      scanObjectForCaptionLinks(item, out, seenUrls, depth + 1, visited);
    }
    return;
  }

  const authorObj =
    node.author && typeof node.author === "object"
      ? node.author
      : node.user && typeof node.user === "object"
      ? node.user
      : null;

  const authorName =
    (typeof authorObj?.uniqueId === "string" && authorObj.uniqueId.trim()) ||
    (typeof authorObj?.unique_id === "string" && authorObj.unique_id.trim()) ||
    (typeof authorObj?.nickname === "string" && authorObj.nickname.trim()) ||
    (typeof node.authorName === "string" && node.authorName.trim()) ||
    null;

  const captionCandidates = [
    node.desc,
    node.description,
    node.title,
    node.caption,
    node.shareDesc,
    node.share_desc,
    node.text
  ];

  for (const fieldVal of captionCandidates) {
    if (
      typeof fieldVal === "string" &&
      fieldVal.includes("alightcreative.com")
    ) {
      const found = extractAlightUrlsFromText(fieldVal);
      if (found.length > 0) {
        addLinkEntries(out, seenUrls, found, {
          sourceType: "caption",
          commentId: null,
          author: authorName
        });
      }
    }
  }

  for (const key of Object.keys(node)) {
    if (key === "comments" || key === "reply_comment" || key === "replies") {
      continue;
    }
    scanObjectForCaptionLinks(node[key], out, seenUrls, depth + 1, visited);
  }
}

function pickUrl(val) {
  if (typeof val === "string") {
    return decodeEscapedUrl(val);
  }
  if (Array.isArray(val)) {
    for (const item of val) {
      const found = pickUrl(item);
      if (found) {
        return found;
      }
    }
    return null;
  }
  if (val && typeof val === "object") {
    return (
      pickUrl(val.play_addr) ||
      pickUrl(val.playAddr) ||
      pickUrl(val.download_addr) ||
      pickUrl(val.downloadAddr) ||
      pickUrl(val.url_list) ||
      pickUrl(val.urlList) ||
      pickUrl(val.urls) ||
      pickUrl(val.url) ||
      pickUrl(val.uri) ||
      null
    );
  }
  return null;
}

function findVideoDownloadUrlInObject(node, depth = 0, visited = new WeakSet()) {
  if (!node || typeof node !== "object" || depth > 8 || visited.has(node)) {
    return null;
  }
  visited.add(node);

  const directKeys = [
    "playAddr",
    "play_addr",
    "downloadAddr",
    "download_addr",
    "playUrl",
    "play_url",
    "downloadUrl",
    "download_url"
  ];

  if (!Array.isArray(node)) {
    for (const k of directKeys) {
      if (node[k] != null) {
        const candidate = pickUrl(node[k]);
        if (candidate && /tiktok|tiktokcdn|aweme|video/i.test(candidate)) {
          return candidate;
        }
      }
    }
  }

  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findVideoDownloadUrlInObject(item, depth + 1, visited);
      if (found) {
        return found;
      }
    }
    return null;
  }

  for (const key of Object.keys(node)) {
    const found = findVideoDownloadUrlInObject(node[key], depth + 1, visited);
    if (found) {
      return found;
    }
  }

  return null;
}

async function resolveVideoPage(rawUrl, linksOut, seenUrls) {
  let finalUrl = rawUrl;
  let videoId = extractVideoIdFromUrl(finalUrl);
  let downloadUrl = null;
  let status = null;
  let ttfbMs = 0;

  try {
    const { res, ttfbMs: reqTtfbMs, finalUrl: resolvedFinal } = await safeRequest({
      method: "GET",
      url: rawUrl,
      headers: HEADERS
    });
    ttfbMs = reqTtfbMs;
    status = res.status;

    if (typeof resolvedFinal === "string" && resolvedFinal.trim()) {
      finalUrl = resolvedFinal.trim();
    }
    if (!videoId) {
      videoId = extractVideoIdFromUrl(finalUrl);
    }

    if (typeof res?.data === "string" && res.data.length > 0) {
      if (!videoId) {
        const idMatch = res.data.match(
          /"aweme_id"\s*:\s*"(\d+)"|"itemId"\s*:\s*"(\d+)"/
        );
        if (idMatch) {
          videoId = idMatch[1] || idMatch[2] || null;
        }
      }

      const universalMatch = res.data.match(
        /<script\s+id=["']__UNIVERSAL_DATA_FOR_REHYDRATION__["'][^>]*>([\s\S]*?)<\/script>/i
      );
      if (universalMatch && universalMatch[1]) {
        try {
          const parsed = JSON.parse(universalMatch[1].trim());
          scanObjectForCaptionLinks(parsed, linksOut, seenUrls);
          downloadUrl = findVideoDownloadUrlInObject(parsed);
        } catch (_) {
        }
      }

      if (!downloadUrl || res.data.includes("alightcreative.com")) {
        const sigiMatch = res.data.match(
          /<script\s+id=["']SIGI_STATE["'][^>]*>([\s\S]*?)<\/script>/i
        );
        if (sigiMatch && sigiMatch[1]) {
          try {
            const sigi = JSON.parse(sigiMatch[1].trim());
            scanObjectForCaptionLinks(sigi, linksOut, seenUrls);
            if (!downloadUrl) {
              downloadUrl = findVideoDownloadUrlInObject(sigi);
            }
          } catch (_) {
          }
        }
      }

      if (!downloadUrl) {
        const rawUrlMatch = res.data.match(
          /"(?:playAddr|downloadAddr|play_url|download_url)"\s*:\s*"([^"]+)"/i
        );
        if (rawUrlMatch && rawUrlMatch[1]) {
          downloadUrl = decodeEscapedUrl(rawUrlMatch[1]);
        }
      }

      if (res.data.includes("alightcreative.com")) {
        const directHtmlLinks = extractAlightUrlsFromText(res.data);
        if (directHtmlLinks.length > 0) {
          addLinkEntries(linksOut, seenUrls, directHtmlLinks, {
            sourceType: "caption",
            commentId: null,
            author: null
          });
        }
      }
    }
  } catch (err) {
    if (err.statusCode) throw err;
  }

  return { resolvedUrl: finalUrl, videoId, downloadUrl, status, ttfbMs };
}

function getCommentAuthor(comment) {
  if (!comment || typeof comment !== "object") {
    return null;
  }
  const u =
    comment.user && typeof comment.user === "object" ? comment.user : {};
  return (
    (typeof u.unique_id === "string" && u.unique_id.trim()) ||
    (typeof u.uniqueId === "string" && u.uniqueId.trim()) ||
    (typeof u.nickname === "string" && u.nickname.trim()) ||
    (typeof comment.author === "string" && comment.author.trim()) ||
    null
  );
}

function getCommentId(comment) {
  if (!comment || typeof comment !== "object") {
    return null;
  }
  const rawId = comment.cid || comment.comment_id || comment.id || null;
  return rawId != null && String(rawId).trim() !== ""
    ? String(rawId).trim()
    : null;
}

function extractLinksFromCommentObject(comment, sourceType, out, seenUrls) {
  if (!comment || typeof comment !== "object") {
    return;
  }

  const commentId = getCommentId(comment);
  const author = getCommentAuthor(comment);

  const textCandidates = [
    comment.text,
    comment.content,
    comment.comment_text,
    comment.share_info?.desc
  ];

  for (const txt of textCandidates) {
    if (typeof txt === "string" && txt.includes("alightcreative.com")) {
      const urls = extractAlightUrlsFromText(txt);
      addLinkEntries(out, seenUrls, urls, {
        sourceType,
        commentId,
        author
      });
    }
  }

  const nestedReplies = [
    ...(Array.isArray(comment.reply_comment) ? comment.reply_comment : []),
    ...(Array.isArray(comment.replies) ? comment.replies : [])
  ];

  for (const rep of nestedReplies) {
    extractLinksFromCommentObject(rep, "reply", out, seenUrls);
  }
}

async function fetchRepliesForComment(
  videoId,
  commentId,
  resolvedUrl,
  out,
  seenUrls
) {
  if (!videoId || !commentId) {
    return 0;
  }

  const endpoints = [
    "https://www.tiktok.com/api/comment/list/reply/",
    "https://m.tiktok.com/api/comment/list/reply/"
  ];

  let totalTtfbMs = 0;

  for (const baseUrl of endpoints) {
    let cursor = 0;
    let hasMore = true;
    let pages = 0;
    let foundAny = false;

    while (hasMore && pages < 2) {
      pages += 1;
      try {
        const { res, ttfbMs } = await safeRequest({
          method: "GET",
          url: baseUrl,
          params: {
            aweme_id: videoId,
            item_id: videoId,
            comment_id: commentId,
            cursor,
            count: 30,
            aid: 1988
          },
          headers: {
            ...HEADERS,
            Accept: "application/json, text/plain, */*",
            Referer: resolvedUrl || SOURCE
          }
        });
        totalTtfbMs += ttfbMs;

        const list =
          res?.data?.comments ||
          res?.data?.reply_comments ||
          res?.data?.data?.comments ||
          null;

        if (
          res.status < 200 ||
          res.status >= 300 ||
          !Array.isArray(list) ||
          list.length === 0
        ) {
          break;
        }

        foundAny = true;
        for (const rep of list) {
          extractLinksFromCommentObject(rep, "reply", out, seenUrls);
        }

        const nextCursor = Number(
          res?.data?.cursor ?? res?.data?.next_cursor ?? 0
        );
        const apiHasMore = Boolean(res?.data?.has_more ?? res?.data?.hasMore);
        if (
          !apiHasMore ||
          !Number.isFinite(nextCursor) ||
          nextCursor === cursor
        ) {
          hasMore = false;
        } else {
          cursor = nextCursor;
        }
      } catch (err) {
        if (err.statusCode) throw err;
        break;
      }
    }

    if (foundAny) {
      break;
    }
  }

  return totalTtfbMs;
}

async function runWithConcurrency(items, concurrency, workerFn) {
  let index = 0;
  const runners = Array.from(
    { length: Math.min(concurrency, items.length) },
    async () => {
      while (index < items.length) {
        const currentIdx = index;
        index += 1;
        await workerFn(items[currentIdx]);
      }
    }
  );
  await Promise.all(runners);
}

async function fetchCommentsAndRepliesFromTikTok(
  videoId,
  resolvedUrl,
  out,
  seenUrls
) {
  if (!videoId) {
    return { status: null, foundComments: false, ttfbMs: 0 };
  }

  const endpoints = [
    "https://www.tiktok.com/api/comment/list/",
    "https://m.tiktok.com/api/comment/list/"
  ];

  let lastStatus = null;
  let foundComments = false;
  let totalTtfbMs = 0;

  for (const baseUrl of endpoints) {
    let cursor = 0;
    let hasMore = true;
    let pages = 0;
    const parentCommentIds = [];

    while (hasMore && pages < 2) {
      pages += 1;
      try {
        const { res, ttfbMs } = await safeRequest({
          method: "GET",
          url: baseUrl,
          params: {
            aweme_id: videoId,
            cursor,
            count: 50,
            aid: 1988
          },
          headers: {
            ...HEADERS,
            Accept: "application/json, text/plain, */*",
            Referer: resolvedUrl || SOURCE
          }
        });
        totalTtfbMs += ttfbMs;
        lastStatus = res.status;

        const list = res?.data?.comments || res?.data?.data?.comments || null;

        if (
          res.status < 200 ||
          res.status >= 300 ||
          !Array.isArray(list) ||
          list.length === 0
        ) {
          break;
        }

        foundComments = true;
        for (const c of list) {
          extractLinksFromCommentObject(c, "comment", out, seenUrls);
          const cid = getCommentId(c);
          const replyTotal = Number(
            c?.reply_comment_total ?? c?.replyCommentTotal ?? 0
          );
          const hasEmbeddedReplies =
            (Array.isArray(c?.reply_comment) && c.reply_comment.length > 0) ||
            (Array.isArray(c?.replies) && c.replies.length > 0);
          if (
            cid &&
            (replyTotal > 0 || !hasEmbeddedReplies) &&
            parentCommentIds.length < 8
          ) {
            parentCommentIds.push(cid);
          }
        }

        const nextCursor = Number(
          res?.data?.cursor ?? res?.data?.next_cursor ?? 0
        );
        const apiHasMore = Boolean(res?.data?.has_more ?? res?.data?.hasMore);
        if (
          !apiHasMore ||
          !Number.isFinite(nextCursor) ||
          nextCursor === cursor
        ) {
          hasMore = false;
        } else {
          cursor = nextCursor;
        }
      } catch (err) {
        if (err.statusCode) throw err;
        break;
      }
    }

    if (parentCommentIds.length > 0) {
      await runWithConcurrency(parentCommentIds, 4, async (cid) => {
        const replyTtfb = await fetchRepliesForComment(
          videoId,
          cid,
          resolvedUrl,
          out,
          seenUrls
        );
        totalTtfbMs += replyTtfb;
      });
    }

    if (foundComments) {
      break;
    }
  }

  return { status: lastStatus, foundComments, ttfbMs: totalTtfbMs };
}

async function fetchCommentsAndRepliesFromFallback(
  videoId,
  out,
  seenUrls
) {
  if (!videoId) {
    return { status: null, foundComments: false, ttfbMs: 0 };
  }

  let cursor = 0;
  let hasMore = true;
  let pages = 0;
  let lastStatus = null;
  let foundComments = false;
  let totalTtfbMs = 0;

  while (hasMore && pages < 2) {
    pages += 1;
    try {
      const body = new URLSearchParams({
        url: `https://www.tiktok.com/video/${videoId}`,
        count: "50",
        cursor: String(cursor)
      }).toString();

      const { res, ttfbMs } = await safeRequest({
        method: "POST",
        url: "https://www.tikwm.com/api/comment/list",
        data: body,
        headers: {
          ...HEADERS,
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          Accept: "application/json, text/javascript, */*; q=0.01",
          Origin: "https://www.tikwm.com",
          Referer: "https://www.tikwm.com/"
        }
      });
      totalTtfbMs += ttfbMs;
      lastStatus = res.status;

      const list =
        res?.data?.data?.comments ||
        res?.data?.data?.list ||
        (Array.isArray(res?.data?.data) ? res.data.data : null);

      if (
        res.status < 200 ||
        res.status >= 300 ||
        !Array.isArray(list) ||
        list.length === 0
      ) {
        break;
      }

      foundComments = true;
      for (const c of list) {
        extractLinksFromCommentObject(c, "comment", out, seenUrls);
      }

      const nextCursor = Number(res?.data?.data?.cursor ?? 0);
      const apiHasMore = Boolean(
        res?.data?.data?.hasMore ?? res?.data?.data?.has_more
      );
      if (
        !apiHasMore ||
        !Number.isFinite(nextCursor) ||
        nextCursor === cursor
      ) {
        hasMore = false;
      } else {
        cursor = nextCursor;
      }
    } catch (err) {
      if (err.statusCode) throw err;
      break;
    }
  }

  return { status: lastStatus, foundComments, ttfbMs: totalTtfbMs };
}

function extractTikwmDownloadUrl(dataObj) {
  if (!dataObj || typeof dataObj !== "object") {
    return null;
  }

  const orderedCandidates = [
    dataObj.hdplay,
    dataObj.play,
    dataObj.wmplay,
    dataObj.hd_play,
    dataObj.wm_play
  ];

  for (const cand of orderedCandidates) {
    const normalized = normalizeResolvedVideoUrl(cand, "https://www.tikwm.com");
    if (normalized) {
      return normalized;
    }
  }

  if (Array.isArray(dataObj.images) && dataObj.images.length > 0) {
    for (const img of dataObj.images) {
      const normalizedImg = normalizeResolvedVideoUrl(
        img,
        "https://www.tikwm.com"
      );
      if (normalizedImg) {
        return normalizedImg;
      }
    }
  }

  const nested = findVideoDownloadUrlInObject(dataObj);
  return normalizeResolvedVideoUrl(nested, "https://www.tikwm.com");
}

function buildFallbackDownloadUrl(targetUrl, videoId) {
  if (videoId) {
    return `https://www.tikwm.com/video/media/play/${videoId}.mp4`;
  }
  if (typeof targetUrl === "string" && targetUrl.trim()) {
    return targetUrl.trim();
  }
  return null;
}

async function fetchDownloadUrlFromFallback(targetUrl, videoId) {
  const candidates = [];
  if (typeof targetUrl === "string" && targetUrl.trim()) {
    candidates.push(targetUrl.trim());
  }
  if (videoId) {
    const canonical = `https://www.tiktok.com/video/${videoId}`;
    if (!candidates.includes(canonical)) {
      candidates.push(canonical);
    }
  }

  let lastStatus = null;
  let totalTtfbMs = 0;

  for (const candidateUrl of candidates) {
    try {
      const body = new URLSearchParams({
        url: candidateUrl,
        hd: "1"
      }).toString();

      const { res, ttfbMs } = await safeRequest({
        method: "POST",
        url: "https://www.tikwm.com/api/",
        data: body,
        headers: {
          ...HEADERS,
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          Accept: "application/json, text/javascript, */*; q=0.01",
          Origin: "https://www.tikwm.com",
          Referer: "https://www.tikwm.com/"
        }
      });
      totalTtfbMs += ttfbMs;

      lastStatus = res.status || 200;
      const payload = res?.data;
      const dataObj =
        payload && typeof payload === "object"
          ? payload.data && typeof payload.data === "object"
            ? payload.data
            : payload
          : null;

      const resolved = extractTikwmDownloadUrl(dataObj);
      if (resolved) {
        return {
          downloadUrl: resolved,
          status: lastStatus,
          ttfbMs: totalTtfbMs
        };
      }
    } catch (err) {
      if (err.statusCode) throw err;
    }
  }

  return {
    downloadUrl: buildFallbackDownloadUrl(targetUrl, videoId),
    status: lastStatus,
    ttfbMs: totalTtfbMs
  };
}

async function runCombinedScrape(inputUrl) {
  const links = [];
  const seenUrls = new Set();

  const pageInfo = await resolveVideoPage(inputUrl, links, seenUrls);

  const [primaryComments, fallbackComments, fallbackDownload] =
    await Promise.all([
      fetchCommentsAndRepliesFromTikTok(
        pageInfo.videoId,
        pageInfo.resolvedUrl,
        links,
        seenUrls
      ),
      fetchCommentsAndRepliesFromFallback(
        pageInfo.videoId,
        links,
        seenUrls
      ),
      pageInfo.downloadUrl
        ? Promise.resolve({
            downloadUrl: pageInfo.downloadUrl,
            status: pageInfo.status || 200,
            ttfbMs: 0
          })
        : fetchDownloadUrlFromFallback(
            pageInfo.resolvedUrl,
            pageInfo.videoId
          )
    ]);

  const rawDownload =
    fallbackDownload?.downloadUrl ||
    pageInfo.downloadUrl ||
    buildFallbackDownloadUrl(pageInfo.resolvedUrl, pageInfo.videoId);
  const downloadUrl =
    typeof rawDownload === "string" && rawDownload.trim()
      ? rawDownload.trim()
      : null;

  const status = primaryComments.foundComments
    ? primaryComments.status || 200
    : fallbackComments.status ??
      pageInfo.status ??
      fallbackDownload?.status ??
      200;

  const ttfbMs =
    (pageInfo.ttfbMs || 0) +
    (primaryComments.ttfbMs || 0) +
    (fallbackComments.ttfbMs || 0) +
    (fallbackDownload?.ttfbMs || 0);

  return {
    links,
    downloadUrl,
    status,
    ttfbMs
  };
}

module.exports = function (app) {
  app.get("/api/tiktok/amfinder", async (req, res) => {
    try {
      const rawUrl = normalizeInputUrl(req.query);

      if (!rawUrl || !isValidHttpUrl(rawUrl)) {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Parameter 'url' wajib diisi dengan URL video TikTok yang valid"
        });
      }

      const outcome = await runCombinedScrape(rawUrl);
      const links = Array.isArray(outcome?.links) ? outcome.links : [];
      const first = links[0] || null;
      const downloadUrl =
        typeof outcome?.downloadUrl === "string" && outcome.downloadUrl.trim()
          ? outcome.downloadUrl.trim()
          : buildFallbackDownloadUrl(rawUrl, extractVideoIdFromUrl(rawUrl)) || rawUrl;

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        source: "https://tiktok.com",
        result: {
          presetUrl: first ? first.url : null,
          videoUrl: first ? null : downloadUrl,
          sourceType: first ? first.sourceType : null,
          commentId: first ? first.commentId : null,
          author: first ? first.author : null,
          links,
          downloadUrl
        }
      });
    } catch (err) {
      console.error("[/api/tiktok/preset/alightmotion]", err.message);
      const statusCode = err.statusCode || 500;
      const message =
        err.statusCode && err.statusCode < 500
          ? err.message
          : "Terjadi kesalahan saat mencari preset Alight Motion dari TikTok";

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
/api/tiktok/amfinder?url=https://vt.tiktok.com/ZSsfbuyVB
*/
