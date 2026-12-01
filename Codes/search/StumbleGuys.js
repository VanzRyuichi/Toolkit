/**
*[ Stumble Guys ]*

Base : https://play.google.com/store/apps/details?id=com.kitkagames.fallbuddies
Creator: https://github.com/ayashiiiyo/
Note: Cuma Ambil Search Aja
*/

const crypto = require("node:crypto");
const axios = require("axios");
const dns = require("dns").promises;
const net = require("net");

const BASE = "https://api.stumbleguys.com";
const VERSION = "0.105";
const UA_LOGIN = "Unity-2022.3.39f1";
const UA_REQ = "Unity-2022.3.59f1";
const LOGIN_SALT = "vAOUf4i4VSfnRPTzdUL9IB2a2IQR2kFz";
const REQUEST_SALT = "uLRYVTQiYfokTij2sHLrIQYYv4y6zaoM";
const MAX_BYTES = 50 * 1024 * 1024;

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

function sha1(s) {
  return crypto.createHash("sha1").update(s, "utf8").digest("hex");
}

function genDeviceId() {
  return crypto.randomUUID().replace(/-/g, "");
}

function loginHash(deviceId, version, timestamp, stumbleId = "", steamTicket = "", scopelyId = "") {
  return sha1(`${LOGIN_SALT}${deviceId}${version}${steamTicket}${timestamp}${stumbleId}${scopelyId}`);
}

function requestHash({ deviceId, googleId = "", token, timestamp, stumbleId, url, body = "" }) {
  return sha1(`${REQUEST_SALT}${deviceId}${googleId}${token}${timestamp}${url}${body}${stumbleId}`);
}

function authHeader(session, url, body = "") {
  const timestamp = Math.floor(Date.now() / 1000) - 2;
  return JSON.stringify({
    DeviceId: session.deviceId,
    GoogleId: session.googleId || "",
    FacebookId: session.facebookId || "",
    AppleId: session.appleId || "",
    Token: session.token,
    Timestamp: timestamp,
    StumbleId: session.stumbleId,
    Hash: requestHash({
      deviceId: session.deviceId,
      googleId: session.googleId || "",
      token: session.token,
      timestamp,
      stumbleId: session.stumbleId,
      url,
      body
    })
  });
}

async function stumbleHttpRequest(targetUrl, axiosOptions) {
  await validateSafeTargetUrl(targetUrl);
  const startTime = Date.now();
  const res = await axios({
    url: targetUrl,
    responseType: "arraybuffer",
    maxContentLength: MAX_BYTES,
    maxBodyLength: MAX_BYTES,
    maxRedirects: 3,
    validateStatus: () => true,
    ...axiosOptions
  });
  const ttfbMs = Date.now() - startTime;
  const buf = Buffer.from(res.data || []);
  if (buf.length > MAX_BYTES) {
    const err = new Error("Ukuran respons melebihi batas maksimum 50 MB");
    err.statusCode = 413;
    throw err;
  }
  const text = buf.toString("utf-8");
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  return { status: res.status, data, text, ttfbMs };
}

async function stumbleLogin() {
  const deviceId = genDeviceId();
  const timestamp = Math.floor(Date.now() / 1000);
  const bodyObj = {
    AdvertisingId: null,
    AppleId: "",
    Version: VERSION,
    DeviceId: deviceId,
    FacebookId: "",
    GoogleId: "",
    Hash: loginHash(deviceId, VERSION, timestamp, ""),
    Id: 0,
    ScopelyId: "",
    StumbleId: "",
    Timestamp: timestamp,
    SteamTicket: ""
  };

  const resp = await stumbleHttpRequest(`${BASE}/user/login/v2`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": UA_LOGIN
    },
    data: JSON.stringify(bodyObj)
  });

  if (resp.status < 200 || resp.status >= 300) {
    const err = new Error("Gagal membuat sesi autentikasi ke layanan target");
    err.statusCode = resp.status >= 400 && resp.status < 500 ? resp.status : 502;
    throw err;
  }

  const u = resp.data?.User || {};
  return {
    session: {
      deviceId,
      stumbleId: u.stumbleId || "",
      token: u.token || "",
      googleId: u.googleId || "",
      facebookId: u.facebookId || "",
      appleId: u.appleId || ""
    },
    ttfbMs: resp.ttfbMs
  };
}

async function stumbleAuthedRequest(session, method, path, bodyObj) {
  if (!session || !session.token || !session.deviceId || !session.stumbleId) {
    const err = new Error("Sesi autentikasi tidak valid");
    err.statusCode = 502;
    throw err;
  }

  const bodyStr = bodyObj === undefined ? "" : JSON.stringify(bodyObj);
  const resp = await stumbleHttpRequest(`${BASE}${path}`, {
    method,
    headers: {
      authorization: authHeader(session, path, bodyStr),
      "Content-Type": "application/json",
      "User-Agent": UA_REQ
    },
    ...(bodyObj !== undefined ? { data: bodyStr } : {})
  });

  if (resp.status === 204) {
    return { data: null, ttfbMs: resp.ttfbMs };
  }

  if (resp.status < 200 || resp.status >= 300) {
    const err = new Error("Permintaan ke layanan target ditolak atau gagal");
    err.statusCode = resp.status >= 400 && resp.status < 500 ? resp.status : 502;
    throw err;
  }

  return { data: resp.data, ttfbMs: resp.ttfbMs };
}

function handleError(res, routeTag, err) {
  console.error(`[${routeTag}]`, err.message);
  const statusCode = err.statusCode && Number.isInteger(err.statusCode) ? err.statusCode : 500;
  const message =
    statusCode >= 400 && statusCode < 500
      ? err.message
      : "Terjadi kesalahan saat memproses permintaan";
  return res.status(statusCode).json({
    status: false,
    creator: "Vanzz Ryuichi",
    error: message
  });
}

module.exports = function (app) {
  app.get("/api/stumbleguys/search/player", async (req, res) => {
    const { username } = req.query;
    if (!username || typeof username !== "string" || !username.trim()) {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter 'username' wajib diisi"
      });
    }

    try {
      const { session } = await stumbleLogin();
      const { data } = await stumbleAuthedRequest(session, "POST", "/friends/search", {
        UserName: username.trim()
      });

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result: data
      });
    } catch (err) {
      return handleError(res, "/vsunseeV8/stumbleguys/search/player", err);
    }
  });
};

/**
Example:
/api/stumbleguys/search/player?&username=Vanzz
*/