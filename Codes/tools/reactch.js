/**
* Name: Reaction Channel
* Base: https://reaction-whatsaap.vercel.app/
* ©: Vanzz Ryuichi
* Note: Error Fix Sendiri Yak😹
* Udh Di coba Tanpa Proxy Sering Kena Cf
* Ni Proxy Gwe Kasi Free Pake Aja, Jgn Di Ddos Di Kasi Free Jgn Nglunjak 😹
* Saluran: https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35
*/


const crypto = require("crypto");
const dns = require("dns").promises;
const net = require("net");
const axios = require("axios");
const { HttpsProxyAgent } = require("https-proxy-agent");

const SOURCE_URL = "https://reaction-whatsaap.vercel.app/";
const API_ENDPOINT = "https://api-cloud.my.id/tools/rchv2";
const DEFAULT_EMOJIS = ["🔥", "😎", "👍"];
const MAX_BYTES = 50 * 1024 * 1024;
const ALLOWED_WHATSAPP_HOSTS = new Set(["whatsapp.com", "www.whatsapp.com"]);

const DEFAULT_PROXY = "66.33.22.241:34013:aybchmex:VanzRyuichi";

const USER_AGENT_POOL = [
  {
    ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    secChUa: '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
    platform: '"Windows"'
  },
  {
    ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    secChUa: '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
    platform: '"macOS"'
  },
  {
    ua: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    secChUa: '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
    platform: '"Linux"'
  },
  {
    ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0",
    secChUa: "",
    platform: '"Windows"'
  },
  {
    ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_6_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1",
    secChUa: "",
    platform: '"iOS"'
  },
  {
    ua: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
    secChUa: '"Chromium";v="131", "Not_A Brand";v="24", "Google Chrome";v="131"',
    platform: '"Android"'
  }
];

const ACCEPT_LANGUAGES = [
  "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
  "en-US,en;q=0.9,id;q=0.8",
  "en-GB,en;q=0.9,en-US;q=0.8",
  "id;q=0.9,en-US;q=0.8"
];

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

function parseProxy(raw) {
  const cleaned = String(raw || "").trim();
  if (!cleaned) return null;

  if (cleaned.includes("@")) {
    const withoutScheme = cleaned.replace(/^https?:\/\//i, "");
    const atIdx = withoutScheme.lastIndexOf("@");
    const creds = withoutScheme.slice(0, atIdx);
    const hostPort = withoutScheme.slice(atIdx + 1);
    const [user, pass] = creds.split(":");
    const [host, port] = hostPort.split(":");
    if (!host || !port || !user || !pass) return null;
    return `http://${encodeURIComponent(user)}:${encodeURIComponent(pass)}@${host}:${port}`;
  }

  const [host, port, user, pass] = cleaned.split(":");
  if (!host || !port || !user || !pass) return null;
  return `http://${encodeURIComponent(user)}:${encodeURIComponent(pass)}@${host}:${port}`;
}

function buildSpoofedHeaders() {
  const profile = USER_AGENT_POOL[crypto.randomInt(0, USER_AGENT_POOL.length)];
  const lang = ACCEPT_LANGUAGES[crypto.randomInt(0, ACCEPT_LANGUAGES.length)];

  const headers = {
    Accept: "application/json, text/plain, */*",
    "Accept-Language": lang,
    Referer: SOURCE_URL,
    Origin: "https://reaction-whatsaap.vercel.app",
    "User-Agent": profile.ua
  };

  if (profile.secChUa) {
    headers["Sec-Ch-Ua"] = profile.secChUa;
    headers["Sec-Ch-Ua-Mobile"] = profile.platform === '"Android"' ? "?1" : "?0";
    headers["Sec-Ch-Ua-Platform"] = profile.platform;
  }

  return {
    headers,
    userAgent: profile.ua
  };
}

async function validateChannelPostUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    const err = new Error("Format URL postingan channel WhatsApp tidak valid");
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
    hostname.endsWith(".internal") ||
    !ALLOWED_WHATSAPP_HOSTS.has(hostname)
  ) {
    const err = new Error("Host URL harus berasal dari whatsapp.com");
    err.statusCode = 403;
    throw err;
  }

  if (!parsed.pathname.startsWith("/channel/")) {
    const err = new Error("URL harus mengarah ke postingan channel WhatsApp (/channel/...)");
    err.statusCode = 400;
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

function parseEmojisInput(rawEmojis) {
  if (!rawEmojis || typeof rawEmojis !== "string" || !rawEmojis.trim()) {
    return DEFAULT_EMOJIS;
  }
  const trimmed = rawEmojis.trim();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        const list = parsed.map((e) => String(e).trim()).filter(Boolean).slice(0, 10);
        if (list.length) return list;
      }
    } catch {}
  }
  const splitList = trimmed
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10);
  return splitList.length ? splitList : DEFAULT_EMOJIS;
}

function isCloudflareHtml(rawData) {
  if (typeof rawData !== "string") return false;
  const lower = rawData.toLowerCase();
  return (
    lower.includes("<title>just a moment") ||
    lower.includes("cf-browser-verification") ||
    lower.includes("/cdn-cgi/challenge-platform") ||
    lower.includes("_cf_chl_opt")
  );
}

function parseResponseData(rawData) {
  if (typeof rawData === "string") {
    if (isCloudflareHtml(rawData)) {
      return {
        isCloudflareBlocked: true,
        message: "Target memblokir IP dengan Cloudflare Challenge"
      };
    }
    try {
      return JSON.parse(rawData);
    } catch {
      return {
        message: "Provider tidak memberikan respons JSON yang valid."
      };
    }
  }
  return rawData;
}

async function requestReaction({ postUrl, joinedEmoji, headers, proxyUrl }) {
  const axiosConfig = {
    params: {
      link: postUrl,
      emoji: joinedEmoji
    },
    headers,
    maxContentLength: MAX_BYTES,
    maxBodyLength: MAX_BYTES,
    maxRedirects: 3,
    validateStatus: () => true
  };

  if (proxyUrl) {
    const agent = new HttpsProxyAgent(proxyUrl);
    axiosConfig.httpsAgent = agent;
    axiosConfig.httpAgent = agent;
    axiosConfig.proxy = false;
  }

  const startTime = Date.now();
  const response = await axios.get(API_ENDPOINT, axiosConfig);
  const ttfbMs = Date.now() - startTime;

  const parsedData = parseResponseData(response.data);
  const isHttpOk = response.status >= 200 && response.status < 300;
  const isApiFailed =
    !parsedData ||
    typeof parsedData !== "object" ||
    parsedData.isCloudflareBlocked === true ||
    parsedData.ok === false ||
    parsedData.success === false ||
    parsedData.status === false ||
    Boolean(parsedData.error);

  return {
    ok: isHttpOk && !isApiFailed,
    ttfbMs,
    status: response.status,
    parsedData
  };
}

module.exports = function (app) {
  app.get("/api/whatsapp/react/channelv2", async (req, res) => {
    const rawUrl = req.query.url !== undefined ? req.query.url : req.query.link;
    const rawEmojiParam = req.query.emojis !== undefined ? req.query.emojis : req.query.emoji;
    const useProxyParam =
      req.query.useProxy !== undefined ? String(req.query.useProxy).toLowerCase() : "true";

    if (!rawUrl || typeof rawUrl !== "string" || !rawUrl.trim()) {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter 'url' postingan channel WhatsApp wajib diisi"
      });
    }

    if (rawEmojiParam !== undefined && typeof rawEmojiParam !== "string") {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter 'emojis' harus berupa string"
      });
    }

    try {
      const postUrl = await validateChannelPostUrl(rawUrl.trim());
      const emojisList = parseEmojisInput(rawEmojiParam);
      const joinedEmoji = emojisList.join("");

      if (Buffer.byteLength(joinedEmoji, "utf-8") > MAX_BYTES) {
        return res.status(413).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Ukuran parameter emoji melebihi batas maksimum 50 MB"
        });
      }

      const { headers } = buildSpoofedHeaders();
      const rawProxy = process.env.RCH_PROXY || DEFAULT_PROXY;
      const proxyUrl = useProxyParam !== "false" ? parseProxy(rawProxy) : null;

      let attempt = null;
      if (proxyUrl) {
        try {
          const proxyAttempt = await requestReaction({
            postUrl,
            joinedEmoji,
            headers,
            proxyUrl
          });
          if (proxyAttempt.ok) {
            attempt = proxyAttempt;
          }
        } catch {}
      }

      if (!attempt) {
        attempt = await requestReaction({
          postUrl,
          joinedEmoji,
          headers,
          proxyUrl: null
        });
      }

      res.setHeader("X-TTFB", `${attempt.ttfbMs}ms`);

      if (!attempt.ok) {
        const errData = attempt.parsedData;
        return res.status(502).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error:
            (errData &&
              (errData.message ||
                errData.error ||
                errData.msg ||
                errData.result)) ||
            `Request gagal dengan status HTTP ${attempt.status}`
        });
      }

      const innerResult =
        attempt.parsedData &&
        attempt.parsedData.result &&
        typeof attempt.parsedData.result === "object"
          ? attempt.parsedData.result
          : attempt.parsedData && typeof attempt.parsedData === "object"
            ? attempt.parsedData
            : {};

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        message: innerResult.message || "Reaksi berhasil dikirim",
        link: innerResult.link || postUrl,
        emoji: Array.isArray(innerResult.emoji) ? innerResult.emoji : [joinedEmoji],
        total: innerResult.total ?? null,
        sukses: innerResult.sukses ?? null,
        quota:
          attempt.parsedData && attempt.parsedData.quota ? attempt.parsedData.quota : null
      });
    } catch (err) {
      console.error("[/api/whatsapp/react/channelv2]", err.message);
      const statusCode = err.statusCode || 500;
      const message =
        err.statusCode && err.statusCode < 500
          ? err.message
          : "Terjadi kesalahan saat mengirim reaksi channel WhatsApp";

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
/api/whatsapp/react/channel?url=https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35/216&emojis=🔥😎👍❤️
*/