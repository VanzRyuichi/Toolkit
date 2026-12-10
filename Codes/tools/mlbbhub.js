/**
Base: mlbbhub.)com
© : Vanzz Ryuichi
Saluran: https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35
Note: Error Fix Sndri😹
*/

const axios = require("axios");
const dns = require("dns").promises;
const net = require("net");

const MAX_BYTES = 50 * 1024 * 1024;
const DEFAULT_HEROES_URL = "https://mlbbhub.com/heroes";
const BASE_ORIGIN = "https://mlbbhub.com/";
const ALLOWED_HOST = "mlbbhub.com";
const DEFAULT_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36";

const VALID_ROLES = ["Tank", "Fighter", "Assassin", "Mage", "Marksman", "Support"];
const VALID_LANES = [
  "EXP Lane",
  "Gold Lane",
  "Mid Lane",
  "Roam",
  "Jungle",
  "Exp Lane",
  "Mid",
  "Gold",
  "Exp"
];
const VALID_TIERS = ["SS", "S+", "S", "A+", "A", "B+", "B", "C+", "C", "D"];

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

async function validateSafeTargetUrl(rawUrl) {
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

  if (hostname !== ALLOWED_HOST && !hostname.endsWith(`.${ALLOWED_HOST}`)) {
    const err = new Error("Domain URL harus berasal dari mlbbhub.com");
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

function isCloudflareChallenge(status, data) {
  if (status === 403 || status === 503) return true;
  if (typeof data === "string") {
    return (
      data.includes("Just a moment...") ||
      data.includes("Checking your browser") ||
      data.includes("cf-browser-verification") ||
      data.includes("Attention Required!")
    );
  }
  return false;
}

async function fetchHtmlBuffer(rawUrl, refererUrl) {
  const safeUrl = await validateSafeTargetUrl(rawUrl);
  const startTime = Date.now();

  const headers = {
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9,id;q=0.8",
    Referer: refererUrl || BASE_ORIGIN,
    "User-Agent": process.env.MLBBHUB_CF_UA || DEFAULT_USER_AGENT
  };

  if (process.env.MLBBHUB_CF_COOKIE) {
    headers.Cookie = process.env.MLBBHUB_CF_COOKIE;
  }

  const res = await axios.get(safeUrl, {
    headers,
    responseType: "arraybuffer",
    maxContentLength: MAX_BYTES,
    maxBodyLength: MAX_BYTES,
    maxRedirects: 3,
    validateStatus: () => true
  });

  const ttfbMs = Date.now() - startTime;
  const buf = Buffer.from(res.data || "");

  if (buf.length > MAX_BYTES) {
    const err = new Error("Ukuran respons melebihi batas maksimum 50 MB");
    err.statusCode = 413;
    throw err;
  }

  const html = buf.toString("utf-8");

  if (isCloudflareChallenge(res.status, html)) {
    const err = new Error("Sumber sedang menerapkan proteksi challenge atau memblokir akses");
    err.statusCode = 503;
    throw err;
  }

  if (res.status < 200 || res.status >= 300) {
    const err = new Error(`Gagal mengambil data dari sumber (HTTP ${res.status})`);
    err.statusCode = res.status === 404 ? 404 : 502;
    throw err;
  }

  return { html, status: res.status, url: safeUrl, ttfbMs };
}

function decodeHtmlEntities(str) {
  if (!str) return "";
  return String(str)
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, "/")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function stripTags(html) {
  return decodeHtmlEntities(String(html || "").replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeUrl(rawUrl, baseUrl) {
  if (!rawUrl) return null;
  const cleaned = decodeHtmlEntities(String(rawUrl).trim());
  if (!cleaned || cleaned.startsWith("data:") || cleaned.startsWith("javascript:")) {
    return null;
  }
  try {
    return new URL(cleaned, baseUrl).toString();
  } catch {
    return null;
  }
}

function slugToTitle(slug) {
  return String(slug || "")
    .split("-")
    .filter(Boolean)
    .map((part) => (part.length > 0 ? part[0].toUpperCase() + part.slice(1) : ""))
    .join(" ");
}

function normalizeRoleLabel(raw) {
  if (!raw) return null;
  const clean = String(raw).trim();
  const found = VALID_ROLES.find((r) => r.toLowerCase() === clean.toLowerCase());
  return found || null;
}

function normalizeLaneLabel(raw) {
  if (!raw) return null;
  const clean = String(raw).replace(/\s+/g, " ").trim();
  if (/^exp(\s*lane)?$/i.test(clean)) return "EXP Lane";
  if (/^gold(\s*lane)?$/i.test(clean)) return "Gold Lane";
  if (/^mid(\s*lane)?$/i.test(clean)) return "Mid Lane";
  if (/^roam(\s*lane)?$/i.test(clean)) return "Roam";
  if (/^jungle$/i.test(clean)) return "Jungle";
  const found = VALID_LANES.find((l) => l.toLowerCase() === clean.toLowerCase());
  return found || null;
}

function normalizeTierLabel(raw) {
  if (!raw) return null;
  const clean = String(raw)
    .replace(/[-_\s]*tier$/i, "")
    .replace(/^tier[-_\s]*/i, "")
    .trim()
    .toUpperCase();
  return VALID_TIERS.includes(clean) ? clean : null;
}

function extractBalancedTagBlock(html, openTagEndIndex, tagName) {
  const lowerHtml = html.toLowerCase();
  const lowerTag = tagName.toLowerCase();
  const openPattern = `<${lowerTag}`;
  const closePattern = `</${lowerTag}`;

  let depth = 1;
  let pos = openTagEndIndex;

  while (pos < html.length && depth > 0) {
    const nextOpen = lowerHtml.indexOf(openPattern, pos);
    const nextClose = lowerHtml.indexOf(closePattern, pos);

    if (nextClose === -1) break;

    if (nextOpen !== -1 && nextOpen < nextClose) {
      const tagCloseBracket = html.indexOf(">", nextOpen);
      if (tagCloseBracket === -1) break;
      const isSelfClosing = html[tagCloseBracket - 1] === "/";
      if (!isSelfClosing) {
        depth += 1;
      }
      pos = tagCloseBracket + 1;
    } else {
      depth -= 1;
      if (depth === 0) {
        return html.slice(openTagEndIndex, nextClose);
      }
      const closeBracket = html.indexOf(">", nextClose);
      pos = closeBracket !== -1 ? closeBracket + 1 : nextClose + closePattern.length;
    }
  }

  return null;
}

function findEnclosingCardHtml(html, anchorStart, anchorEnd) {
  const lowerHtml = html.toLowerCase();
  const candidates = [];

  let searchPos = anchorStart;
  while (searchPos >= 0) {
    const divOpen = lowerHtml.lastIndexOf("<div", searchPos);
    const articleOpen = lowerHtml.lastIndexOf("<article", searchPos);
    const liOpen = lowerHtml.lastIndexOf("<li", searchPos);

    const bestIdx = Math.max(divOpen, articleOpen, liOpen);
    if (bestIdx === -1) break;

    const tagName = bestIdx === articleOpen ? "article" : bestIdx === liOpen ? "li" : "div";
    const tagEnd = html.indexOf(">", bestIdx);
    if (tagEnd === -1) {
      searchPos = bestIdx - 1;
      continue;
    }

    const blockInner = extractBalancedTagBlock(html, tagEnd + 1, tagName);
    if (blockInner !== null) {
      const blockEnd = tagEnd + 1 + blockInner.length;
      if (blockEnd >= anchorEnd) {
        const fullBlock = html.slice(bestIdx, blockEnd + tagName.length + 3);
        const heroLinkCount = (
          fullBlock.match(/href=["'][^"']*\/heroes\/[a-z0-9-]+["']/gi) || []
        ).length;
        if (heroLinkCount === 1 && fullBlock.length <= 8000) {
          candidates.push(fullBlock);
          if (fullBlock.length >= 120) {
            return fullBlock;
          }
        } else if (heroLinkCount > 1) {
          break;
        }
      }
    }

    searchPos = bestIdx - 1;
  }

  return candidates.length > 0 ? candidates[candidates.length - 1] : null;
}

function parseStructuredSummaryText(text, slug) {
  const cleanedText = String(text || "")
    .replace(/\s+/g, " ")
    .trim();

  let name = null;
  let role = null;
  let lane = null;
  let tier = null;
  const statsParts = [];

  if (!cleanedText) {
    return { name: null, role: null, lane: null, tier: null, statsSummary: null };
  }

  const segments = cleanedText
    .split(/\s+[-–—|•·]+\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length >= 2) {
    const firstSeg = segments[0];
    const slugTitle = slugToTitle(slug);
    const looksLikeHeroName =
      firstSeg.length >= 2 &&
      !/^(tier|role|lane|win\s*rate|pick\s*rate|ban\s*rate|\d+(\.\d+)?\s*%)$/i.test(firstSeg) &&
      !normalizeRoleLabel(firstSeg) &&
      !normalizeTierLabel(firstSeg);

    if (looksLikeHeroName) {
      name = firstSeg;
    } else if (slugTitle) {
      name = slugTitle;
    }

    for (let i = 1; i < segments.length; i += 1) {
      const seg = segments[i];
      const tierCand = normalizeTierLabel(seg);
      if (tierCand && !tier) {
        tier = tierCand;
        continue;
      }

      const roleParts = seg
        .split(/[,/]+/)
        .map((p) => p.trim())
        .filter(Boolean);
      const matchedRoles = roleParts.map(normalizeRoleLabel).filter(Boolean);
      if (matchedRoles.length > 0 && !role) {
        role = matchedRoles.join(", ");
        continue;
      }

      const laneCand = normalizeLaneLabel(seg);
      if (laneCand && !lane) {
        lane = laneCand;
        continue;
      }

      const pctMatch = seg.match(
        /(\d+(?:\.\d+)?\s*%)(?:\s+(win\s*rate|pick\s*rate|ban\s*rate))?/i
      );
      if (pctMatch) {
        const val = pctMatch[1].replace(/\s+/g, "");
        const label = pctMatch[2] ? ` ${pctMatch[2].replace(/\s+/g, " ").trim()}` : "";
        statsParts.push(`${val}${label}`);
      }
    }
  }

  if (!name) {
    const slugTitle = slugToTitle(slug);
    const beforeRoleMatch = new RegExp(
      `^([A-Za-z][A-Za-z0-9' .&-]{1,40}?)\\s+(?:${VALID_ROLES.join("|")})\\b`,
      "i"
    ).exec(cleanedText);

    if (beforeRoleMatch && beforeRoleMatch[1].trim().length >= 2) {
      name = beforeRoleMatch[1].trim();
    } else if (
      cleanedText.length >= 2 &&
      !/^[A-Za-z]$/.test(cleanedText) &&
      !/^\d+(\.\d+)?\s*%/.test(cleanedText)
    ) {
      name = cleanedText;
    } else if (slugTitle) {
      name = slugTitle;
    }
  }

  if (!role) {
    const foundRoles = [];
    for (const r of VALID_ROLES) {
      const re = new RegExp(`\\b${r}\\b`, "i");
      if (re.test(cleanedText) && !foundRoles.includes(r)) {
        foundRoles.push(r);
      }
    }
    if (foundRoles.length > 0) {
      role = foundRoles.join(", ");
    }
  }

  if (!lane) {
    const laneMatch = /\b((?:EXP|Gold|Mid)\s*Lane|Roam|Jungle)\b/i.exec(cleanedText);
    if (laneMatch) {
      lane = normalizeLaneLabel(laneMatch[1]);
    }
  }

  if (!tier) {
    const tierMatch =
      /\b([SABCD][+-]?|SS)\s*[-_\s]*Tier\b|\bTier\s*[-_\s]*([SABCD][+-]?|SS)\b/i.exec(
        cleanedText
      );
    if (tierMatch) {
      tier = normalizeTierLabel(tierMatch[1] || tierMatch[2]);
    }
  }

  if (statsParts.length === 0) {
    const labeledStatRegex = /(\d+(?:\.\d+)?\s*%)\s*(win\s*rate|pick\s*rate|ban\s*rate)/gi;
    let statMatch;
    while ((statMatch = labeledStatRegex.exec(cleanedText)) !== null) {
      statsParts.push(
        `${statMatch[1].replace(/\s+/g, "")} ${statMatch[2].replace(/\s+/g, " ").trim()}`
      );
    }
    if (statsParts.length === 0) {
      const rawPcts = cleanedText.match(/\d+(?:\.\d+)?%/g) || [];
      for (const p of rawPcts.slice(0, 3)) {
        statsParts.push(p);
      }
    }
  }

  return {
    name,
    role,
    lane,
    tier,
    statsSummary: statsParts.length > 0 ? statsParts.slice(0, 3).join(" / ") : null
  };
}

function extractImageFromHtml(html, pageUrl) {
  if (!html) return null;
  const imgRegex = /<img\b[^>]*>/gi;
  let imgTagMatch;

  while ((imgTagMatch = imgRegex.exec(html)) !== null) {
    const tagStr = imgTagMatch[0];
    const srcMatch =
      /\b(?:src|data-src|data-lazy-src)=["']([^"']+)["']/i.exec(tagStr) ||
      /\bsrcset=["']([^"'\s,]+)/i.exec(tagStr);
    if (!srcMatch) continue;

    const normalized = normalizeUrl(srcMatch[1], pageUrl);
    if (!normalized) continue;

    if (
      normalized.includes("opengraph-image") ||
      normalized.includes("icon-512") ||
      normalized.endsWith(".svg")
    ) {
      continue;
    }

    return normalized;
  }

  return null;
}

function extractHeroItemsFromHtml(html, pageUrl) {
  const items = [];
  const seenSlugs = new Set();

  const anchorRegex = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let match;

  while ((match = anchorRegex.exec(html)) !== null) {
    const attrsStr = match[1] || "";
    const innerHtml = match[2] || "";

    const hrefMatch = /\bhref=["']([^"']*\/heroes\/[a-z0-9-]+)["']/i.exec(attrsStr);
    if (!hrefMatch) continue;

    const fullUrl = normalizeUrl(hrefMatch[1], pageUrl);
    if (!fullUrl) continue;

    let slug = null;
    try {
      const urlObj = new URL(fullUrl);
      const pathParts = urlObj.pathname.split("/").filter(Boolean);
      const heroesIdx = pathParts.indexOf("heroes");
      slug =
        heroesIdx !== -1 && pathParts[heroesIdx + 1]
          ? pathParts[heroesIdx + 1].toLowerCase()
          : null;
    } catch {
      slug = null;
    }

    if (!slug || seenSlugs.has(slug)) continue;
    seenSlugs.add(slug);

    const cardHtml =
      findEnclosingCardHtml(html, match.index, match.index + match[0].length) || match[0];

    const image =
      extractImageFromHtml(innerHtml, pageUrl) || extractImageFromHtml(cardHtml, pageUrl);

    const ariaLabelMatch =
      /\baria-label=["']([^"']+)["']/i.exec(attrsStr) ||
      /\baria-label=["']([^"']+)["']/i.exec(cardHtml);
    const titleAttrMatch = /\btitle=["']([^"']+)["']/i.exec(attrsStr);
    const imgAltMatch =
      /<img\b[^>]*\balt=["']([^"']+)["'][^>]*>/i.exec(innerHtml) ||
      /<img\b[^>]*\balt=["']([^"']+)["'][^>]*>/i.exec(cardHtml);

    const headingMatch =
      /<(?:h[1-6]|strong|b)\b[^>]*>([\s\S]*?)<\/(?:h[1-6]|strong|b)>/i.exec(innerHtml) ||
      /<(?:h[1-6]|strong|b)\b[^>]*>([\s\S]*?)<\/(?:h[1-6]|strong|b)>/i.exec(cardHtml);

    const innerText = stripTags(innerHtml);
    const cardText = stripTags(cardHtml);

    const parsedFromCard = parseStructuredSummaryText(cardText, slug);
    const parsedFromInner = parseStructuredSummaryText(innerText, slug);

    let candidateName = parsedFromCard.name || parsedFromInner.name;

    const rawAlt = imgAltMatch ? stripTags(imgAltMatch[1]) : "";
    const rawAria = ariaLabelMatch ? stripTags(ariaLabelMatch[1]) : "";
    const rawTitle = titleAttrMatch ? stripTags(titleAttrMatch[1]) : "";
    const rawHeading = headingMatch ? stripTags(headingMatch[1]) : "";

    if (rawHeading && rawHeading.length >= 2 && !/^[A-Za-z]$/.test(rawHeading)) {
      const parsedHeading = parseStructuredSummaryText(rawHeading, slug);
      candidateName = parsedHeading.name || rawHeading;
    } else if (
      (!candidateName || candidateName.length <= 1 || candidateName === slugToTitle(slug)) &&
      rawAlt &&
      rawAlt.length >= 2 &&
      !/^[A-Za-z]$/.test(rawAlt)
    ) {
      const parsedAlt = parseStructuredSummaryText(rawAlt, slug);
      candidateName = parsedAlt.name || rawAlt;
    } else if ((!candidateName || candidateName.length <= 1) && rawAria && rawAria.length >= 2) {
      const parsedAria = parseStructuredSummaryText(rawAria, slug);
      candidateName = parsedAria.name || rawAria;
    } else if ((!candidateName || candidateName.length <= 1) && rawTitle && rawTitle.length >= 2) {
      const parsedTitle = parseStructuredSummaryText(rawTitle, slug);
      candidateName = parsedTitle.name || rawTitle;
    }

    if (!candidateName || /^[A-Za-z]$/.test(candidateName)) {
      candidateName = slugToTitle(slug);
    }

    items.push({
      id: slug,
      slug,
      name: candidateName,
      role: parsedFromCard.role || parsedFromInner.role || null,
      lane: parsedFromCard.lane || parsedFromInner.lane || null,
      tier: parsedFromCard.tier || parsedFromInner.tier || null,
      statsSummary: parsedFromCard.statsSummary || parsedFromInner.statsSummary || null,
      image: image || null,
      url: fullUrl
    });
  }

  return items;
}

function extractRoleFromText(text) {
  const cleanedText = String(text || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleanedText) return null;

  const segments = cleanedText
    .split(/\s+[-–—|•·]+\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (let i = 1; i < segments.length; i += 1) {
    const roleParts = segments[i]
      .split(/[,/]+/)
      .map((p) => p.trim())
      .filter(Boolean);
    const matchedRoles = roleParts.map(normalizeRoleLabel).filter(Boolean);
    if (matchedRoles.length > 0) {
      return matchedRoles.join(", ");
    }
  }

  const foundRoles = [];
  for (const r of VALID_ROLES) {
    const re = new RegExp(`\\b${r}\\b`, "i");
    if (re.test(cleanedText) && !foundRoles.includes(r)) {
      foundRoles.push(r);
    }
  }
  return foundRoles.length > 0 ? foundRoles.join(", ") : null;
}

function extractNameFromCard(cardText, innerText, headingText, altText, ariaText, titleText, slug) {
  const slugTitle = slugToTitle(slug);

  const candidateTexts = [headingText, cardText, innerText, altText, ariaText, titleText]
    .map((t) => String(t || "").replace(/\s+/g, " ").trim())
    .filter(Boolean);

  for (const txt of candidateTexts) {
    const segments = txt
      .split(/\s+[-–—|•·]+\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (segments.length >= 2) {
      const firstSeg = segments[0];
      if (
        firstSeg.length >= 2 &&
        !/^(tier|role|lane|win\s*rate|pick\s*rate|ban\s*rate|\d+(\.\d+)?\s*%)$/i.test(firstSeg) &&
        !normalizeRoleLabel(firstSeg)
      ) {
        return firstSeg;
      }
    }

    const beforeRoleMatch = new RegExp(
      `^([A-Za-z][A-Za-z0-9' .&-]{1,40}?)\\s+(?:${VALID_ROLES.join("|")})\\b`,
      "i"
    ).exec(txt);
    if (beforeRoleMatch && beforeRoleMatch[1].trim().length >= 2) {
      return beforeRoleMatch[1].trim();
    }
  }

  for (const txt of [headingText, altText, ariaText, titleText, innerText]) {
    const clean = String(txt || "").replace(/\s+/g, " ").trim();
    if (
      clean &&
      clean.length >= 2 &&
      !/^[A-Za-z]$/.test(clean) &&
      !/^\d+(\.\d+)?\s*%/.test(clean) &&
      !normalizeRoleLabel(clean)
    ) {
      const firstSegment = clean.split(/\s+[-–—|•·]+\s*/)[0].trim();
      if (firstSegment.length >= 2) {
        return firstSegment;
      }
    }
  }

  return slugTitle || slug;
}

function extractHeroesForSearchFromHtml(html, pageUrl) {
  const heroes = [];
  const seenSlugs = new Set();

  const anchorRegex = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let match;

  while ((match = anchorRegex.exec(html)) !== null) {
    const attrsStr = match[1] || "";
    const innerHtml = match[2] || "";

    const hrefMatch = /\bhref=["']([^"']*\/heroes\/[a-z0-9-]+)["']/i.exec(attrsStr);
    if (!hrefMatch) continue;

    const fullUrl = normalizeUrl(hrefMatch[1], pageUrl);
    if (!fullUrl) continue;

    let slug = null;
    try {
      const urlObj = new URL(fullUrl);
      const pathParts = urlObj.pathname.split("/").filter(Boolean);
      const heroesIdx = pathParts.indexOf("heroes");
      slug =
        heroesIdx !== -1 && pathParts[heroesIdx + 1]
          ? pathParts[heroesIdx + 1].toLowerCase()
          : null;
    } catch {
      slug = null;
    }

    if (!slug || seenSlugs.has(slug)) continue;
    seenSlugs.add(slug);

    const cardHtml =
      findEnclosingCardHtml(html, match.index, match.index + match[0].length) || match[0];
    const image =
      extractImageFromHtml(innerHtml, pageUrl) || extractImageFromHtml(cardHtml, pageUrl);

    const ariaLabelMatch =
      /\baria-label=["']([^"']+)["']/i.exec(attrsStr) ||
      /\baria-label=["']([^"']+)["']/i.exec(cardHtml);
    const titleAttrMatch = /\btitle=["']([^"']+)["']/i.exec(attrsStr);
    const imgAltMatch =
      /<img\b[^>]*\balt=["']([^"']+)["'][^>]*>/i.exec(innerHtml) ||
      /<img\b[^>]*\balt=["']([^"']+)["'][^>]*>/i.exec(cardHtml);
    const headingMatch =
      /<(?:h[1-6]|strong|b)\b[^>]*>([\s\S]*?)<\/(?:h[1-6]|strong|b)>/i.exec(innerHtml) ||
      /<(?:h[1-6]|strong|b)\b[^>]*>([\s\S]*?)<\/(?:h[1-6]|strong|b)>/i.exec(cardHtml);

    const cardText = stripTags(cardHtml);
    const innerText = stripTags(innerHtml);
    const headingText = headingMatch ? stripTags(headingMatch[1]) : "";
    const altText = imgAltMatch ? stripTags(imgAltMatch[1]) : "";
    const ariaText = ariaLabelMatch ? stripTags(ariaLabelMatch[1]) : "";
    const titleText = titleAttrMatch ? stripTags(titleAttrMatch[1]) : "";

    const name = extractNameFromCard(
      cardText,
      innerText,
      headingText,
      altText,
      ariaText,
      titleText,
      slug
    );
    const role = extractRoleFromText(cardText) || extractRoleFromText(innerText) || null;

    heroes.push({
      id: slug,
      slug,
      name,
      role,
      image: image || null,
      url: fullUrl
    });
  }

  return heroes;
}

function matchesQuery(hero, query) {
  const q = query.toLowerCase();
  if (!q) return true;
  const name = String(hero.name || "").toLowerCase();
  const slug = String(hero.slug || "").toLowerCase();
  const role = String(hero.role || "").toLowerCase();
  return name.includes(q) || slug.includes(q) || role.includes(q);
}

function extractSectionsByHeading(html) {
  const sections = [];
  const headingRegex = /<(h[1-6])\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let match;

  while ((match = headingRegex.exec(html)) !== null) {
    const headingText = stripTags(match[2]);
    if (!headingText) continue;

    const afterHeadingPos = match.index + match[0].length;
    const nextHeadingMatch = /<(h[1-6])\b[^>]*>/i.exec(html.slice(afterHeadingPos));
    const sectionEnd = nextHeadingMatch
      ? afterHeadingPos + nextHeadingMatch.index
      : Math.min(html.length, afterHeadingPos + 12000);
    const sectionHtml = html.slice(afterHeadingPos, sectionEnd);

    sections.push({
      heading: headingText,
      html: sectionHtml,
      text: stripTags(sectionHtml)
    });
  }

  return sections;
}

function extractHeroLinksFromSection(sectionHtml, pageUrl, currentSlug) {
  const results = [];
  const seen = new Set();
  const anchorRegex = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let m;

  while ((m = anchorRegex.exec(sectionHtml)) !== null) {
    const attrs = m[1] || "";
    const inner = m[2] || "";
    const hrefMatch = /\bhref=["']([^"']*\/heroes\/[a-z0-9-]+)["']/i.exec(attrs);
    if (!hrefMatch) continue;

    const fullUrl = normalizeUrl(hrefMatch[1], pageUrl);
    if (!fullUrl) continue;

    let slug = null;
    try {
      const u = new URL(fullUrl);
      const parts = u.pathname.split("/").filter(Boolean);
      const idx = parts.indexOf("heroes");
      slug = idx !== -1 && parts[idx + 1] ? parts[idx + 1].toLowerCase() : null;
    } catch {
      slug = null;
    }

    if (!slug || slug === currentSlug || seen.has(slug)) continue;
    seen.add(slug);

    const altMatch = /<img\b[^>]*\balt=["']([^"']+)["'][^>]*>/i.exec(inner);
    const imgMatch = /\b(?:src|data-src|data-lazy-src)=["']([^"']+)["']/i.exec(inner);
    const ariaMatch = /\baria-label=["']([^"']+)["']/i.exec(attrs);

    const rawLabel =
      (altMatch && stripTags(altMatch[1])) ||
      stripTags(inner) ||
      (ariaMatch && stripTags(ariaMatch[1])) ||
      slugToTitle(slug);

    const cleanName =
      rawLabel && rawLabel.length >= 2 && !/^[A-Za-z]$/.test(rawLabel)
        ? rawLabel.split(/\s+[-–—|•·]+\s*/)[0].trim()
        : slugToTitle(slug);

    const winAround = sectionHtml.slice(
      Math.max(0, m.index - 120),
      Math.min(sectionHtml.length, m.index + m[0].length + 220)
    );
    const pctMatch = /(\d+(?:\.\d+)?\s*%)/.exec(stripTags(winAround));

    results.push({
      name: cleanName || slugToTitle(slug),
      slug,
      url: fullUrl,
      image: imgMatch ? normalizeUrl(imgMatch[1], pageUrl) : null,
      winRate: pctMatch ? pctMatch[1].replace(/\s+/g, "") : null
    });
  }

  return results;
}

function extractBuildItemsFromSection(sectionHtml, pageUrl) {
  const items = [];
  const seen = new Set();

  const imgRegex = /<img\b[^>]*>/gi;
  let m;
  while ((m = imgRegex.exec(sectionHtml)) !== null) {
    const tag = m[0];
    const srcMatch =
      /\b(?:src|data-src|data-lazy-src)=["']([^"']+)["']/i.exec(tag) ||
      /\bsrcset=["']([^"'\s,]+)/i.exec(tag);
    if (!srcMatch) continue;

    const imgUrl = normalizeUrl(srcMatch[1], pageUrl);
    if (
      !imgUrl ||
      imgUrl.includes("opengraph-image") ||
      imgUrl.includes("icon-512") ||
      imgUrl.endsWith(".svg")
    ) {
      continue;
    }

    const altMatch = /\balt=["']([^"']+)["']/i.exec(tag);
    const titleMatch = /\btitle=["']([^"']+)["']/i.exec(tag);

    const afterWindow = sectionHtml.slice(
      m.index + tag.length,
      Math.min(sectionHtml.length, m.index + tag.length + 200)
    );
    const afterLabelMatch =
      /<(?:span|p|div|strong|b|h[1-6])\b[^>]*>([\s\S]*?)<\/(?:span|p|div|strong|b|h[1-6])>/i.exec(
        afterWindow
      );

    const itemName =
      (altMatch && stripTags(altMatch[1])) ||
      (titleMatch && stripTags(titleMatch[1])) ||
      (afterLabelMatch && stripTags(afterLabelMatch[1])) ||
      null;

    if (!itemName || itemName.length < 2 || /^[A-Za-z]$/.test(itemName)) continue;

    const key = `${itemName.toLowerCase()}|${imgUrl}`;
    if (seen.has(key)) continue;
    seen.add(key);

    items.push({
      name: itemName,
      image: imgUrl
    });
  }

  if (items.length === 0) {
    const text = stripTags(sectionHtml);
    if (text) {
      const chunks = text
        .split(/\s*[|•·]\s*|\s*,\s*/)
        .map((c) => c.trim())
        .filter((c) => c.length >= 2 && c.length <= 60);
      for (const c of chunks.slice(0, 12)) {
        if (!seen.has(c.toLowerCase())) {
          seen.add(c.toLowerCase());
          items.push({ name: c, image: null });
        }
      }
    }
  }

  return items;
}

function extractHeroImage(html, pageUrl, slug) {
  const imgRegex = /<img\b[^>]*>/gi;
  let m;
  let fallback = null;

  while ((m = imgRegex.exec(html)) !== null) {
    const tag = m[0];
    const srcMatch =
      /\b(?:src|data-src|data-lazy-src)=["']([^"']+)["']/i.exec(tag) ||
      /\bsrcset=["']([^"'\s,]+)/i.exec(tag);
    if (!srcMatch) continue;

    const norm = normalizeUrl(srcMatch[1], pageUrl);
    if (
      !norm ||
      norm.includes("opengraph-image") ||
      norm.includes("icon-512") ||
      norm.endsWith(".svg") ||
      norm.includes("discord") ||
      norm.includes("ko-fi") ||
      norm.includes("github") ||
      norm.includes("moonton")
    ) {
      continue;
    }

    const alt = /<img\b[^>]*\balt=["']([^"']+)["'][^>]*>/i.exec(tag);
    const altText = alt ? stripTags(alt[1]).toLowerCase() : "";
    const slugWord = slugToTitle(slug).toLowerCase();

    if (slugWord && altText.includes(slugWord)) {
      return norm;
    }
    if (!fallback) {
      fallback = norm;
    }
  }

  return fallback;
}

function extractLabeledPercentage(bodyText, labels) {
  for (const label of labels) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re1 = new RegExp(`${escaped}\\s*[:\\-–—|]?\\s*(\\d+(?:\\.\\d+)?\\s*%)`, "i");
    const m1 = re1.exec(bodyText);
    if (m1) return m1[1].replace(/\s+/g, "");

    const re2 = new RegExp(`(\\d+(?:\\.\\d+)?\\s*%)\\s*${escaped}`, "i");
    const m2 = re2.exec(bodyText);
    if (m2) return m2[1].replace(/\s+/g, "");
  }
  return null;
}

function extractHeroDetailFromHtml(html, pageUrl, slug) {
  const h1Match = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const bodyMatch = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html);
  const bodyHtml = bodyMatch ? bodyMatch[1] : html;
  const bodyText = stripTags(bodyHtml);

  let name = slugToTitle(slug);
  if (h1Match) {
    const h1Text = stripTags(h1Match[1]);
    if (h1Text && h1Text.length >= 2) {
      name = h1Text.split(/\s+[-–—|•·]+\s*/)[0].trim() || name;
    }
  } else if (titleMatch) {
    const titleText = stripTags(titleMatch[1]);
    if (titleText) {
      name = titleText.split(/\s+[-–—|:]\s*/)[0].trim() || name;
    }
  }

  const foundRoles = [];
  for (const r of VALID_ROLES) {
    const re = new RegExp(`\\b${r}\\b`, "i");
    if (re.test(bodyText) && !foundRoles.includes(r)) {
      foundRoles.push(r);
    }
  }
  const role = foundRoles.length > 0 ? foundRoles.join(", ") : null;

  const laneMatch = /\b((?:EXP|Gold|Mid)\s*Lane|Roam|Jungle)\b/i.exec(bodyText);
  const lane = laneMatch ? normalizeLaneLabel(laneMatch[1]) : null;

  const tierMatch =
    /\b([SABCD][+-]?|SS)\s*[-_\s]*Tier\b|\bTier\s*[-_\s]*([SABCD][+-]?|SS)\b/i.exec(bodyText);
  const tier = tierMatch ? normalizeTierLabel(tierMatch[1] || tierMatch[2]) : null;

  const winRate = extractLabeledPercentage(bodyText, ["Win Rate", "WR"]);
  const pickRate = extractLabeledPercentage(bodyText, ["Pick Rate", "PR"]);
  const banRate = extractLabeledPercentage(bodyText, ["Ban Rate", "BR"]);

  const image = extractHeroImage(bodyHtml, pageUrl, slug);

  const sections = extractSectionsByHeading(bodyHtml);
  const build = [];
  const counters = [];
  const matchups = [];

  for (const sec of sections) {
    const hLower = sec.heading.toLowerCase();

    if (
      hLower.includes("build") ||
      hLower.includes("item") ||
      hLower.includes("equipment") ||
      hLower.includes("emblem") ||
      hLower.includes("spell")
    ) {
      const extractedBuild = extractBuildItemsFromSection(sec.html, pageUrl);
      for (const b of extractedBuild) {
        if (!build.some((x) => x.name.toLowerCase() === b.name.toLowerCase())) {
          build.push(b);
        }
      }
    }

    if (hLower.includes("counter")) {
      const counterHeroes = extractHeroLinksFromSection(sec.html, pageUrl, slug);
      for (const ch of counterHeroes) {
        if (!counters.some((x) => x.slug === ch.slug)) {
          counters.push(ch);
        }
      }
      if (counterHeroes.length === 0 && sec.text) {
        const lines = sec.text
          .split(/\s*[•·|]\s*|\s*,\s*/)
          .map((s) => s.trim())
          .filter((s) => s.length >= 2 && s.length <= 60);
        for (const cName of lines.slice(0, 10)) {
          if (!counters.some((x) => x.name.toLowerCase() === cName.toLowerCase())) {
            counters.push({ name: cName, slug: null, url: null, image: null, winRate: null });
          }
        }
      }
    }

    if (
      hLower.includes("matchup") ||
      hLower.includes("tips") ||
      hLower.includes("vs ") ||
      hLower.includes("strong against") ||
      hLower.includes("weak against")
    ) {
      const matchupHeroes = extractHeroLinksFromSection(sec.html, pageUrl, slug);
      const tipText = sec.text && sec.text.length >= 10 ? sec.text.slice(0, 500) : null;
      if (matchupHeroes.length > 0 || tipText) {
        matchups.push({
          heading: sec.heading,
          tips: tipText,
          heroes: matchupHeroes
        });
      }
    }
  }

  return {
    id: slug,
    slug,
    name,
    role,
    lane,
    tier,
    winRate,
    pickRate,
    banRate,
    image,
    url: pageUrl,
    build,
    counters,
    matchups
  };
}

function resolveDetailUrl(rawInput) {
  const raw = String(rawInput || "").trim();
  if (!raw) return null;

  if (/^https?:\/\//i.test(raw)) {
    return raw;
  }

  const cleanedPath = raw.replace(/^\/+/, "");
  if (!/^[a-z0-9/-]+$/i.test(cleanedPath)) {
    const err = new Error("Format slug atau path hero tidak valid");
    err.statusCode = 400;
    throw err;
  }

  if (cleanedPath.startsWith("heroes/")) {
    return `https://mlbbhub.com/${cleanedPath}`;
  }
  return `https://mlbbhub.com/heroes/${cleanedPath}`;
}

function extractSlugFromUrl(targetUrl) {
  try {
    const u = new URL(targetUrl);
    const parts = u.pathname.split("/").filter(Boolean);
    const idx = parts.indexOf("heroes");
    if (idx !== -1 && parts[idx + 1]) {
      return parts[idx + 1].toLowerCase();
    }
    return parts[parts.length - 1] ? parts[parts.length - 1].toLowerCase() : "hero";
  } catch {
    return "hero";
  }
}

module.exports = function (app) {
  app.get("/api/mlbbhub/heroes/game", async (req, res) => {
    const { url } = req.query;

    if (url !== undefined && typeof url !== "string") {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter 'url' harus berupa string"
      });
    }

    try {
      const targetUrl = url && url.trim() ? url.trim() : DEFAULT_HEROES_URL;
      const fetched = await fetchHtmlBuffer(targetUrl, BASE_ORIGIN);
      const items = extractHeroItemsFromHtml(fetched.html, fetched.url);
      const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(fetched.html);
      const pageTitle = titleMatch ? stripTags(titleMatch[1]) : null;

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        source: fetched.url,
        ttfb: `${fetched.ttfbMs}ms`,
        title: pageTitle,
        total: items.length,
        result: items
      });
    } catch (err) {
      console.error("[/api/mlbbhub/heroes/game]", err.message);
      const statusCode = err.statusCode || 500;
      const message =
        err.statusCode && err.statusCode < 500
          ? err.message
          : err.statusCode === 503 || err.statusCode === 502
            ? err.message
            : "Terjadi kesalahan saat memproses permintaan";

      return res.status(statusCode).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: message
      });
    }
  });

  app.get("/api/mlbbhub/search/game", async (req, res) => {
    const { q } = req.query;

    if (!q || typeof q !== "string" || !q.trim()) {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter 'q' wajib diisi"
      });
    }

    const query = q.trim();
    if (query.length > 100) {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter 'q' maksimal 100 karakter"
      });
    }

    try {
      const searchUrl = `https://mlbbhub.com/heroes?q=${encodeURIComponent(query)}`;
      let fetched = await fetchHtmlBuffer(searchUrl, DEFAULT_HEROES_URL);
      let allHeroes = extractHeroesForSearchFromHtml(fetched.html, fetched.url);
      let filtered = allHeroes.filter((h) => matchesQuery(h, query));
      let totalTtfbMs = fetched.ttfbMs;

      if (filtered.length === 0 && allHeroes.length > 0) {
        const listFetched = await fetchHtmlBuffer(DEFAULT_HEROES_URL, BASE_ORIGIN);
        totalTtfbMs = listFetched.ttfbMs;
        const listHeroes = extractHeroesForSearchFromHtml(listFetched.html, listFetched.url);
        const listFiltered = listHeroes.filter((h) => matchesQuery(h, query));
        if (listFiltered.length > 0) {
          fetched = listFetched;
          filtered = listFiltered;
        }
      }

      const items = filtered.map((h) => ({
        id: h.id,
        slug: h.slug,
        name: h.name,
        role: h.role,
        image: h.image,
        url: h.url
      }));

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        source: fetched.url,
        query,
        ttfb: `${totalTtfbMs}ms`,
        total: items.length,
        result: items
      });
    } catch (err) {
      console.error("[/api/mlbbhub/search/game]", err.message);
      const statusCode = err.statusCode || 500;
      const message =
        err.statusCode && err.statusCode < 500
          ? err.message
          : err.statusCode === 503 || err.statusCode === 502
            ? err.message
            : "Terjadi kesalahan saat memproses permintaan";

      return res.status(statusCode).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: message
      });
    }
  });

  app.get("/api/mlbbhub/detail/game", async (req, res) => {
    const { url, hero } = req.query;

    if ((!url && !hero) || (url && hero)) {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Kirim salah satu parameter saja: 'url' atau 'hero'"
      });
    }

    const rawInput = url !== undefined ? url : hero;
    if (typeof rawInput !== "string" || !rawInput.trim()) {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter harus berupa teks yang tidak kosong"
      });
    }

    try {
      const detailUrl = resolveDetailUrl(rawInput);
      const slug = extractSlugFromUrl(detailUrl);
      const fetched = await fetchHtmlBuffer(detailUrl, DEFAULT_HEROES_URL);
      const detail = extractHeroDetailFromHtml(fetched.html, fetched.url, slug);

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        source: fetched.url,
        ttfb: `${fetched.ttfbMs}ms`,
        result: detail
      });
    } catch (err) {
      console.error("[/api/mlbbhub/detail/game]", err.message);
      const statusCode = err.statusCode || 500;
      const message =
        err.statusCode && err.statusCode < 500
          ? err.message
          : err.statusCode === 503 || err.statusCode === 502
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
/api/mlbbhub/heroes/game
/api/mlbbhub/search/game?q=Aamon
/api/mlbbhub/detail/game?hero=aamon
/api/mlbbhub/detail/game?url=https://mlbbhub.com/heroes/aamon
*/
