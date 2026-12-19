/**
* Name: Alightmotion Sengkrep
* ©: Vanz Ryuichi
* Saluran: https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35
* Note: Error Fix Sndri & Exp 3 Juli Mkanya Gwe Share aja 😹
*/

const axios = require("axios");
const crypto = require("crypto");
const dns = require("dns").promises;
const net = require("net");

const MAX_BYTES = 50 * 1024 * 1024;
const ORDER_PREFIX = "apiz.vsunsee.qzz.io";

const cfg = {
  key: "AIzaSyDtG1AU22ErnQD60AzBAcaknySiz9_CEq0",
  idt: "https://www.googleapis.com/identitytoolkit/v3/relyingparty",
  stk: "https://securetoken.googleapis.com/v1/token",
  vfy: "https://us-central1-alight-creative.cloudfunctions.net/verifyPurchase"
};

const h1 = {
  "content-type": "application/json",
  "x-android-package": "com.alightcreative.motion",
  "x-android-cert": "ECA6BF91B8715A6F810ED0BBFC65B6CD578F52A8",
  "user-agent": "dalvik/2.1.0 (linux; u; android 15; 23127pn0cc build/bp1a.250505.005)"
};

const h2 = {
  "content-type": "application/json; charset=utf-8",
  "user-agent": "okhttp/3.12.1",
  "accept-encoding": "gzip"
};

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

function dip() {
  return [
    crypto.randomInt(1, 255),
    crypto.randomInt(0, 255),
    crypto.randomInt(0, 255),
    crypto.randomInt(1, 255)
  ].join(".");
}

function sp(headers) {
  const ip = dip();
  return {
    ...headers,
    "x-forwarded-for": ip,
    "x-real-ip": ip,
    "client-ip": ip,
    "x-client-ip": ip,
    "x-originating-ip": ip,
    "x-cluster-client-ip": ip
  };
}

function generateOrderId() {
  const num = crypto.randomInt(10000, 100000);
  return `${ORDER_PREFIX}-${num}`;
}

function isValidEmail(email) {
  if (typeof email !== "string") return false;
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

function extractCode(raw) {
  if (!raw) return null;
  let s = String(raw).replace(/&amp;/g, "&");
  try {
    s = decodeURIComponent(s);
  } catch {}
  try {
    const u = new URL(s);
    let c = u.searchParams.get("oobCode");
    if (!c) {
      const n = u.searchParams.get("link") || u.searchParams.get("q") || u.searchParams.get("url");
      if (n) {
        try {
          c = new URL(n).searchParams.get("oobCode");
        } catch {}
      }
    }
    if (c) return c.replace(/[^a-zA-Z0-9_-]/g, "");
  } catch {}
  const m = s.match(/oobCode=([a-zA-Z0-9_-]+)/i);
  if (m) return m[1];
  const t = String(raw).trim();
  if (/^[a-zA-Z0-9_-]{10,}$/.test(t) && !t.includes("://")) return t;
  return null;
}

async function assertSafeTargetUrl(rawUrl) {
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

async function postJsonWithTtfb(url, payload, headers) {
  const safeUrl = await assertSafeTargetUrl(url);
  const startTime = Date.now();
  const res = await axios.post(safeUrl, payload, {
    headers,
    responseType: "arraybuffer",
    maxContentLength: MAX_BYTES,
    maxBodyLength: MAX_BYTES,
    maxRedirects: 3,
    validateStatus: (status) => status >= 200 && status < 300
  });
  const ttfbMs = Date.now() - startTime;
  const buf = Buffer.from(res.data);
  if (buf.length > MAX_BYTES) {
    const err = new Error("Ukuran respons melebihi batas maksimum 50 MB");
    err.statusCode = 413;
    throw err;
  }
  const text = buf.toString("utf-8");
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { data, ttfbMs };
}

async function sendVerificationLink(email) {
  const c1 = { identifier: email, continueUri: "http://localhost" };
  const c2 = {
    requestType: 6,
    email,
    androidInstallApp: true,
    canHandleCodeInApp: true,
    continueUrl: "https://alightcreative.com?ui_sid=0366624874&ui_sd=0",
    iosBundleId: "com.alightcreative.motion",
    androidPackageName: "com.alightcreative.motion",
    androidMinimumVersion: "585",
    clientType: "CLIENT_TYPE_ANDROID"
  };
  await postJsonWithTtfb(`${cfg.idt}/createAuthUri?key=${cfg.key}`, c1, sp(h1));
  const r = await postJsonWithTtfb(`${cfg.idt}/getOobConfirmationCode?key=${cfg.key}`, c2, sp(h1));
  return r.data;
}

async function signInWithLink(email, rawLink) {
  const oobCode = extractCode(rawLink);
  if (!oobCode) {
    const err = new Error("Kode verifikasi tidak ditemukan pada url");
    err.statusCode = 400;
    throw err;
  }

  const authRes = await postJsonWithTtfb(
    `${cfg.idt}/emailLinkSignin?key=${cfg.key}`,
    {
      email,
      oobCode,
      clientType: "CLIENT_TYPE_ANDROID"
    },
    sp(h1)
  );

  const authData = authRes.data || {};
  let user = null;
  if (authData.idToken) {
    try {
      const infoRes = await postJsonWithTtfb(
        `${cfg.idt}/getAccountInfo?key=${cfg.key}`,
        { idToken: authData.idToken },
        sp(h1)
      );
      user = infoRes.data?.users?.[0] || null;
    } catch {}
  }

  return {
    email,
    idToken: authData.idToken,
    refreshToken: authData.refreshToken,
    uid: authData.localId,
    isNewUser: !!authData.isNewUser,
    user
  };
}

async function promoteAccount(idToken) {
  const orderId = generateOrderId();
  const body = {
    data: {
      productId: "am.full.sub.annual.19q4",
      token: "mmgaobamlahbbeccfplmbkbb.AO-J1OzqG0or_GJJIx-ms8GrTm-jaglCRfhQSRPUZKpl2YspYS-oN7_94uv8RC5vQbvd_Ios2pPDStZ2n7F0hLE3FiOU7HS3R6Fquulv5xLXFECSv4ctElw",
      skuType: "subs",
      orderId
    }
  };
  const headers = sp({
    ...h2,
    authorization: "Bearer " + idToken,
    "firebase-instance-id-token": "cSDnCyp3T-uwp07z3tL86T:APA91bFkmvvsHw5nnqa1SBFci-99DRsKClLiETdRrVcJjS5yBx1v_FbCb1d8WhBuea_zmwnYBktyTIzcRhN4b6uNOUur9wPc0gKXmJDoZic0LhNq5V2s0xI"
  });
  const r = await postJsonWithTtfb(cfg.vfy, body, headers);
  return {
    orderId,
    result: r.data
  };
}

module.exports = function (app) {
  app.get("/api/alightmotion/send", async (req, res) => {
    const { email } = req.query;

    if (!isValidEmail(email)) {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter 'email' tidak valid"
      });
    }

    try {
      const cleanEmail = String(email).trim();
      const rawBytes = Buffer.byteLength(cleanEmail, "utf-8");
      if (rawBytes > MAX_BYTES) {
        return res.status(413).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Ukuran input melebihi batas maksimum 50 MB"
        });
      }

      const r = await sendVerificationLink(cleanEmail);
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        email: cleanEmail,
        result: r
      });
    } catch (err) {
      console.error("[/api/alightmotion/send]", err.message);
      const statusCode =
        err.statusCode ||
        (err.response && err.response.status >= 400 && err.response.status < 500
          ? err.response.status
          : 500);
      const message =
        err.statusCode && err.statusCode < 500
          ? err.message
          : "Terjadi kesalahan saat memproses permintaan";

      return res.status(statusCode).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: message
      });
    }
  });

  app.get("/api/alightmotion/verify", async (req, res) => {
    const { email, url } = req.query;

    if (!isValidEmail(email)) {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter 'email' tidak valid"
      });
    }

    if (!url || typeof url !== "string" || !url.trim()) {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter 'url' wajib diisi"
      });
    }

    try {
      const cleanEmail = String(email).trim();
      const cleanUrl = String(url).trim();
      const totalBytes = Buffer.byteLength(cleanEmail + cleanUrl, "utf-8");
      if (totalBytes > MAX_BYTES) {
        return res.status(413).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error: "Ukuran input melebihi batas maksimum 50 MB"
        });
      }

      const authData = await signInWithLink(cleanEmail, cleanUrl);
      const promo = await promoteAccount(authData.idToken);

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        email: cleanEmail,
        uid: authData.uid,
        isNewUser: authData.isNewUser,
        orderId: promo.orderId,
        idToken: authData.idToken,
        refreshToken: authData.refreshToken,
        user: authData.user,
        promotion: promo.result
      });
    } catch (err) {
      console.error("[/api/alightmotion/verify]", err.message);
      const statusCode =
        err.statusCode ||
        (err.response && err.response.status >= 400 && err.response.status < 500
          ? err.response.status
          : 500);
      const message =
        err.statusCode && err.statusCode < 500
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
/api/alightmotion/send?email=akunmu@gmail.com
/api/alightmotion/verify?email=akunmu@gmail.com&url=
*/
