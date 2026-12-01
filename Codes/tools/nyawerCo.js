/**
Base: Nyawer(.)co
Note: Error Fix Sndri 😹
Channel: https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35
*/

const axios = require("axios");
const dns = require("dns").promises;
const net = require("net");

const MAX_BYTES = 50 * 1024 * 1024;
const DEFAULT_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const NYAWER_BASE_URL = "https://nyawer.co";

const NYAWER_METHODS = {
  qris: { id: "qris", upstreamCode: "qrcode", name: "QRIS", category: "qris", min: 1000, sourcePayment: "dana" },
  gopay: { id: "gopay", upstreamCode: "gopay", name: "GoPay", category: "ewallet", min: 1000, sourcePayment: "midtrans" },
  shopeepay: { id: "shopeepay", upstreamCode: "shopeepay", name: "ShopeePay", category: "ewallet", min: 1000, sourcePayment: "midtrans" },
  dana: { id: "dana", upstreamCode: "dana", name: "DANA", category: "ewallet", min: 1000, sourcePayment: "dana" },
  ovo: { id: "ovo", upstreamCode: "ovo", name: "OVO", category: "ewallet", min: 1000, sourcePayment: "xendit" },
  linkaja: { id: "linkaja", upstreamCode: "linkaja", name: "LinkAja", category: "ewallet", min: 1000, sourcePayment: "xendit" },
  bank_transfer: { id: "bank_transfer", upstreamCode: "bank_transfer", name: "Bank Transfer / VA", category: "bank_transfer", min: 10000, sourcePayment: "xendit" }
};

const UPSTREAM_TO_METHOD_ID = {
  qrcode: "qris",
  qris: "qris",
  gopay: "gopay",
  shopeepay: "shopeepay",
  dana: "dana",
  ovo: "ovo",
  linkaja: "linkaja",
  bank_transfer: "bank_transfer"
};

class NyawerError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "NyawerError";
    this.statusCode = statusCode;
  }
}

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
    throw new NyawerError("Format URL tidak valid", 400);
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new NyawerError("Hanya protokol HTTP dan HTTPS yang diizinkan", 400);
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new NyawerError("Host URL tidak diizinkan", 403);
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrBlockedIp(hostname)) {
      throw new NyawerError("Alamat IP tujuan tidak diizinkan", 403);
    }
  } else {
    const records = await dns.lookup(hostname, { all: true }).catch(() => null);
    if (!records || !records.length || records.some((r) => isPrivateOrBlockedIp(r.address))) {
      throw new NyawerError("Tujuan IP dari URL tidak diizinkan", 403);
    }
  }

  return parsed.toString();
}

async function safeRequest(config, redirectCount = 0) {
  if (redirectCount > 5) {
    throw new NyawerError("Terlalu banyak pengalihan URL", 400);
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
      return { res, ttfbMs: Date.now() - startTime };
    }
    const nextUrl = new URL(location, targetUrl).toString();
    return safeRequest({ ...config, url: nextUrl }, redirectCount + 1);
  }

  const ttfbMs = Date.now() - startTime;
  return { res, ttfbMs };
}

function stripHtml(s) {
  return String(s || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizeUsername(raw) {
  const cleaned = String(raw || "").trim().replace(/^@+/, "");
  if (!cleaned || !/^[a-zA-Z0-9._-]{1,64}$/.test(cleaned)) {
    throw new NyawerError("Parameter 'username' wajib diisi dan valid", 400);
  }
  return cleaned;
}

function sanitizeUserId(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === "") return "";
  const cleaned = String(raw).trim();
  if (!/^[0-9]{1,20}$/.test(cleaned)) {
    throw new NyawerError("Parameter 'userid' harus berupa angka yang valid", 400);
  }
  return cleaned;
}

function parseAmount(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) {
    throw new NyawerError("Parameter 'amount' harus berupa angka positif", 400);
  }
  return Math.floor(n);
}

function sanitizeEmail(raw) {
  const v = String(raw || "").trim();
  if (!v || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || /@example\./i.test(v)) {
    return "supporter@gmail.com";
  }
  return v;
}

function nyawerMethods(amount) {
  const methods = Object.values(NYAWER_METHODS).map((m) => ({
    ...m,
    ...(amount ? { requestedAmount: amount, fee: 0, totalPay: amount, availableForAmount: amount >= m.min } : {})
  }));
  return { provider: "nyawer", currency: "IDR", supportedMethods: methods.map((m) => m.id), methods };
}

function extractSocialLinks(html) {
  const links = [];
  const seen = new Set();
  const re = /<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*class=["'][^"']*icon-social-media[^"']*["'][^>]*>/gi;
  for (const m of html.matchAll(re)) {
    const url = m[1].trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    links.push(url);
  }
  return links;
}

function extractSupportedMethods(html) {
  const found = [];
  const seen = new Set();
  const re = /<button[^>]+name=["']method["'][^>]+value=["']([^"']+)["'][^>]*>/gi;
  for (const m of html.matchAll(re)) {
    const mapped = UPSTREAM_TO_METHOD_ID[String(m[1] || "").trim().toLowerCase()];
    if (mapped && !seen.has(mapped)) {
      seen.add(mapped);
      found.push(mapped);
    }
  }
  return found.length > 0 ? found : Object.keys(NYAWER_METHODS);
}

async function nyawerCreator(rawUsername) {
  const username = sanitizeUsername(rawUsername);
  const { res, ttfbMs } = await safeRequest({
    method: "GET",
    url: `${NYAWER_BASE_URL}/${encodeURIComponent(username)}`,
    headers: { "User-Agent": DEFAULT_UA }
  });

  if (res.status === 404) throw new NyawerError(`Kreator Nyawer '${username}' tidak ditemukan`, 404);
  if (res.status >= 400) throw new NyawerError("Gagal mengambil profil kreator Nyawer", res.status);

  const html = String(res.data || "");
  const userId = html.match(/<input[^>]+name=["']user_id["'][^>]+value=["'](\d+)["']/i)?.[1] || null;
  if (!userId) throw new NyawerError(`Kreator Nyawer '${username}' tidak ditemukan`, 404);

  const title =
    html.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
    html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1];
  const avatarMatch =
    html.match(/(https:\/\/nyawer\.co\/images\/image_\d+_[^"'\s<>]+)/i)?.[1] ||
    html.match(/src=["'](\/images\/image_[^"']+)["']/i)?.[1];
  const bioMatch = html.match(/<div[^>]*class=["'][^"']*cust-heading[^"']*["'][^>]*>[\s\S]*?<p[^>]*class=["'][^"']*mt-2[^"']*["'][^>]*>([\s\S]*?)<\/p>/i)?.[1];

  return {
    data: {
      provider: "nyawer",
      userId,
      username,
      name:
        stripHtml(title || username)
          .replace(/\s*(?:\|\s*Nyawer(?:\.co)?|-\s*Donasi\s+melalui\s+Nyawer(?:\.co)?).*$/i, "")
          .trim() || username,
      bio: bioMatch ? stripHtml(bioMatch) : "",
      avatar: avatarMatch ? (avatarMatch.startsWith("http") ? avatarMatch : `${NYAWER_BASE_URL}${avatarMatch}`) : null,
      socialLinks: extractSocialLinks(html),
      supportedMethods: extractSupportedMethods(html),
      minDonate: 1000,
      url: `${NYAWER_BASE_URL}/${encodeURIComponent(username)}`
    },
    ttfbMs
  };
}

function handleError(res, routeTag, err) {
  console.error(`[${routeTag}]`, err.message);
  const statusCode = err.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500;
  const message =
    statusCode < 500 && err.message
      ? err.message
      : "Terjadi kesalahan saat memproses permintaan ke Nyawer";

  return res.status(statusCode).json({
    status: false,
    creator: "Vanzz Ryuichi",
    error: message
  });
}

module.exports = function (app) {
  app.get("/api/nyawer/payment/methods", async (req, res) => {
    try {
      const rawAmount = req.query?.amount;
      const amount = rawAmount !== undefined && String(rawAmount).trim() !== "" ? parseAmount(rawAmount) : undefined;
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result: nyawerMethods(amount)
      });
    } catch (err) {
      return handleError(res, "/api/nyawer/payment/methods", err);
    }
  });

  app.get("/api/nyawer/creator/profile", async (req, res) => {
    try {
      const username = req.query?.username || req.query?.user;
      const { data } = await nyawerCreator(username);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result: data
      });
    } catch (err) {
      return handleError(res, "/api/nyawer/creator/profile", err);
    }
  });

  app.get("/api/nyawer/creator/explore", async (req, res) => {
    try {
      const query = req.query?.q || req.query?.search || req.query?.query || "";
      const page = Math.max(1, Number(req.query?.page || 1) || 1);
      const { res: apiRes } = await safeRequest({
        method: "GET",
        url: `${NYAWER_BASE_URL}/explore_get_datas?keyword=${encodeURIComponent(String(query).trim())}&offset=${(page - 1) * 15}`,
        headers: {
          "User-Agent": DEFAULT_UA,
          "X-Requested-With": "XMLHttpRequest"
        }
      });

      if (apiRes.status >= 400) {
        throw new NyawerError("Gagal mengambil daftar kreator Nyawer", apiRes.status);
      }

      const list = Array.isArray(apiRes.data?.featured_users) ? apiRes.data.featured_users : [];
      const creators = list.map((u) => ({
        provider: "nyawer",
        userId: String(u.id || ""),
        username: u.username,
        occupation: stripHtml(u.occupation || ""),
        avatar: u.image ? `${NYAWER_BASE_URL}/images/${String(u.image).replace(/^\/+/, "")}` : null,
        url: `${NYAWER_BASE_URL}/${encodeURIComponent(u.username)}`
      }));

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result: {
          provider: "nyawer",
          query: String(query).trim(),
          page,
          creatorsCount: creators.length,
          creators
        }
      });
    } catch (err) {
      return handleError(res, "/api/nyawer/creator/explore", err);
    }
  });

  app.get("/api/nyawer/payment/create", async (req, res) => {
    try {
      const username = sanitizeUsername(req.query?.username || req.query?.user);
      const providedUserId = sanitizeUserId(req.query?.userid || req.query?.userId || req.query?.user_id);
      const amount = parseAmount(req.query?.amount);
      const methodInput = String(req.query?.paymentMethod || req.query?.method || "qris").trim().toLowerCase();
      const m = NYAWER_METHODS[methodInput === "qrcode" ? "qris" : methodInput];

      if (!m) {
        throw new NyawerError(
          `Metode Nyawer '${methodInput}' tidak valid. Pilihan: ${Object.keys(NYAWER_METHODS).join(", ")}`,
          400
        );
      }
      if (amount < m.min) {
        throw new NyawerError(`Nominal minimum untuk metode '${m.id}' adalah Rp${m.min}`, 400);
      }

      const name = req.query?.name ? String(req.query.name).trim() : "Supporter";
      const email = sanitizeEmail(req.query?.email);
      const message = req.query?.message || req.query?.note ? String(req.query.message || req.query.note).trim() : "Dukungan streaming";
      const phoneNumber = req.query?.phoneNumber || req.query?.phone ? String(req.query.phoneNumber || req.query.phone).trim() : "081234567890";

      const pageUrl = `${NYAWER_BASE_URL}/${encodeURIComponent(username)}`;
      const { res: pageRes } = await safeRequest({
        method: "GET",
        url: pageUrl,
        headers: { "User-Agent": DEFAULT_UA }
      });

      if (pageRes.status === 404) throw new NyawerError(`Kreator Nyawer '${username}' tidak ditemukan`, 404);
      if (pageRes.status >= 400) throw new NyawerError("Gagal memuat halaman kreator Nyawer", pageRes.status);

      const html = String(pageRes.data || "");
      const csrf = html.match(/<meta[^>]+name=["']csrf-token["'][^>]+content=["']([^"']+)["']/i)?.[1];
      const scrapedUserId = html.match(/<input[^>]+name=["']user_id["'][^>]+value=["'](\d+)["']/i)?.[1] || "";
      const targetUserId = providedUserId || scrapedUserId;

      if (!csrf || !targetUserId) {
        throw new NyawerError(`Kreator Nyawer '${username}' tidak ditemukan`, 404);
      }

      const setCookies = Array.isArray(pageRes.headers?.["set-cookie"]) ? pageRes.headers["set-cookie"] : [];
      const cookie = setCookies.map((c) => c.split(";")[0]).join("; ");
      const body = new URLSearchParams({
        _token: csrf,
        user_id: targetUserId,
        amount: String(amount),
        donor_name: name,
        donor_email: email,
        message,
        method: m.upstreamCode,
        phone_number: phoneNumber
      });

      const { res: payRes } = await safeRequest({
        method: "POST",
        url: `${NYAWER_BASE_URL}/payment?modev=true`,
        data: body.toString(),
        headers: {
          "User-Agent": DEFAULT_UA,
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          "X-CSRF-TOKEN": csrf,
          "X-Requested-With": "XMLHttpRequest",
          Cookie: cookie,
          Origin: NYAWER_BASE_URL,
          Referer: pageUrl
        }
      });

      const d = payRes.data;
      if (payRes.status >= 400 || !d || typeof d !== "object" || (!d.donation_id && !d.qr_string && !d.snap_token && !d.checkout_url)) {
        throw new NyawerError(
          (d && typeof d === "object" && (d.message || d.error)) || "Gagal membuat pembayaran Nyawer",
          payRes.status >= 400 ? payRes.status : 502
        );
      }

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result: {
          provider: "nyawer",
          transactionId: d.donation_id ? `NYW-${d.donation_id}` : null,
          userId: targetUserId,
          username,
          paymentMethod: m.id,
          amount,
          ...(d.qr_string ? { qris: d.qr_string } : {}),
          ...(d.snap_token ? { snapToken: d.snap_token, redirectUrl: `https://app.midtrans.com/snap/v2/vtweb/${d.snap_token}` } : {}),
          ...(d.checkout_url ? { redirectUrl: d.checkout_url } : {})
        }
      });
    } catch (err) {
      return handleError(res, "/api/nyawer/payment/create", err);
    }
  });

  app.get("/api/nyawer/payment/check", async (req, res) => {
    try {
      const snapToken = req.query?.snapToken || req.query?.token ? String(req.query.snapToken || req.query.token).trim() : "";
      if (!snapToken) {
        throw new NyawerError("Parameter 'snapToken' wajib diisi", 400);
      }

      const { res: checkRes } = await safeRequest({
        method: "GET",
        url: `https://app.midtrans.com/snap/v1/transactions/${encodeURIComponent(snapToken)}`,
        headers: {
          "User-Agent": DEFAULT_UA,
          Accept: "application/json"
        }
      });

      if (checkRes.status === 404) {
        throw new NyawerError("Snap token Nyawer tidak ditemukan atau telah kedaluwarsa", 404);
      }
      if (checkRes.status >= 400) {
        throw new NyawerError("Gagal memeriksa status pembayaran Midtrans", checkRes.status);
      }

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result: {
          provider: "nyawer",
          snapToken,
          data: checkRes.data
        }
      });
    } catch (err) {
      return handleError(res, "/api/nyawer/payment/check", err);
    }
  });
};

/**
/api/nyawer/payment/methods?amount=10000
/api/nyawer/creator/profile?username=Napking
/api/nyawer/creator/explore?q=Napking&page=1
/api/nyawer/payment/create?userid=12345&username=Napking&amount=10000&paymentMethod=qris&name=Supporter&email=supporter@gmail.com&message=Dukungan%20streaming&phoneNumber=081234567890
/api/nyawer/payment/check?snapToken=SNAP_TOKEN
*/