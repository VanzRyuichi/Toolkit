/**
 * *Name :* Image Upscale
 * *Saluran:* https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35
 */
 
const crypto = require("node:crypto");
const path = require("node:path");
const dns = require("dns").promises;
const net = require("net");
const axios = require("axios");
const cheerio = require("cheerio");
const FormData = require("form-data");

const MAX_BYTES = 50 * 1024 * 1024;
const BASE_URL = "https://www.iloveimg.com";
const SCALES = [2, 4];

const SERVERS = [
  "api1g", "api2g", "api3g", "api8g", "api9g", "api10g",
  "api11g", "api12g", "api13g", "api14g", "api15g", "api16g",
  "api17g", "api18g", "api19g", "api20g", "api21g", "api22g",
  "api24g", "api25g"
];

const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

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
    const err = new Error("Format URL gambar tidak valid");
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

async function fetchUrlBuffer(rawUrl, redirectCount = 0) {
  if (redirectCount > 3) {
    const err = new Error("Terlalu banyak pengalihan URL");
    err.statusCode = 400;
    throw err;
  }

  const parsed = await validateTargetUrl(rawUrl);
  const startTime = Date.now();
  const res = await axios.get(parsed.toString(), {
    responseType: "arraybuffer",
    headers: {
      "User-Agent": USER_AGENT
    },
    maxContentLength: MAX_BYTES,
    maxBodyLength: MAX_BYTES,
    maxRedirects: 0,
    validateStatus: (status) => (status >= 200 && status < 300) || (status >= 300 && status < 400)
  });

  if (res.status >= 300 && res.status < 400) {
    const location = res.headers?.location;
    if (!location) {
      const err = new Error("Pengalihan URL tidak memiliki lokasi tujuan");
      err.statusCode = 400;
      throw err;
    }
    const nextUrl = new URL(location, parsed.toString()).toString();
    return fetchUrlBuffer(nextUrl, redirectCount + 1);
  }

  const ttfbMs = Date.now() - startTime;
  const buf = Buffer.from(res.data);
  if (buf.length > MAX_BYTES) {
    const err = new Error("Ukuran gambar melebihi batas maksimum 50 MB");
    err.statusCode = 413;
    throw err;
  }

  return { buf, parsed, ttfbMs };
}

function generateTaskId(length = 180) {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = crypto.randomBytes(length);
  return Array.from(bytes, (byte) => chars[byte % chars.length]).join("");
}

function randomFilename(ext = "jpg") {
  return `${crypto.randomBytes(8).toString("hex")}.${ext}`;
}

function normalizeScale(scale = 2) {
  const value = Number(scale);
  if (!SCALES.includes(value)) {
    const err = new Error("Parameter 'scale' hanya mendukung 2 atau 4");
    err.statusCode = 400;
    throw err;
  }
  return value;
}

function getRandomServer() {
  return SERVERS[Math.floor(Math.random() * SERVERS.length)];
}

async function resolveImageFromLink(link) {
  if (typeof link !== "string" || !link.trim()) {
    const err = new Error("Parameter 'link' wajib diisi");
    err.statusCode = 400;
    throw err;
  }

  const { buf, parsed, ttfbMs } = await fetchUrlBuffer(link.trim());
  if (!buf.length) {
    const err = new Error("Gambar dari link kosong");
    err.statusCode = 400;
    throw err;
  }

  let filename = path.basename(parsed.pathname);
  if (!filename || !path.extname(filename)) {
    filename = randomFilename("jpg");
  }

  return { buffer: buf, filename, ttfbMs };
}

async function getToken() {
  const startTime = Date.now();
  const response = await axios.get(`${BASE_URL}/upscale-image`, {
    headers: {
      "User-Agent": USER_AGENT
    },
    maxContentLength: MAX_BYTES,
    maxBodyLength: MAX_BYTES,
    maxRedirects: 3,
    validateStatus: (status) => status >= 200 && status < 300
  });
  const ttfbMs = Date.now() - startTime;

  const $ = cheerio.load(response.data);
  const script = $("script")
    .filter((_, element) => $(element).html()?.includes("iloveimgConfig ="))
    .html();

  if (!script) {
    const err = new Error("Konfigurasi iLoveIMG tidak ditemukan");
    err.statusCode = 502;
    throw err;
  }

  const match = script.match(/iloveimgConfig\s*=\s*(\{[\s\S]*?\});/);
  if (!match) {
    const err = new Error("Gagal membaca konfigurasi iLoveIMG");
    err.statusCode = 502;
    throw err;
  }

  let config;
  try {
    config = JSON.parse(match[1]);
  } catch {
    const err = new Error("Format konfigurasi iLoveIMG tidak valid");
    err.statusCode = 502;
    throw err;
  }

  const csrf = $('meta[name="csrf-token"]').attr("content");
  if (!config?.token || !csrf) {
    const err = new Error("Token atau CSRF iLoveIMG tidak ditemukan");
    err.statusCode = 502;
    throw err;
  }

  return { token: config.token, csrf, ttfbMs };
}

function createHeaders(token, csrf) {
  return {
    Authorization: `Bearer ${token}`,
    Origin: BASE_URL,
    Cookie: `_csrf=${csrf}`,
    "User-Agent": USER_AGENT
  };
}

async function uploadImage(server, headers, buffer, filename, task) {
  const form = new FormData();
  form.append("name", filename);
  form.append("chunk", "0");
  form.append("chunks", "1");
  form.append("task", task);
  form.append("preview", "1");
  form.append("file", buffer, filename);

  const startTime = Date.now();
  const response = await axios.post(`https://${server}.iloveimg.com/v1/upload`, form, {
    headers: {
      ...headers,
      ...form.getHeaders()
    },
    maxBodyLength: MAX_BYTES,
    maxContentLength: MAX_BYTES,
    maxRedirects: 3,
    validateStatus: (status) => status >= 200 && status < 300
  });
  const ttfbMs = Date.now() - startTime;

  if (!response.data?.server_filename) {
    const err = new Error("Gagal mengunggah gambar ke server iLoveIMG");
    err.statusCode = 502;
    throw err;
  }

  return { upload: response.data, ttfbMs };
}

async function upscaleImage(buffer, filename, scale = 2) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    const err = new Error("Buffer gambar tidak valid");
    err.statusCode = 400;
    throw err;
  }

  if (buffer.length > MAX_BYTES) {
    const err = new Error("Ukuran gambar melebihi batas maksimum 50 MB");
    err.statusCode = 413;
    throw err;
  }

  const normalizedScale = normalizeScale(scale);
  const task = generateTaskId();
  const { token, csrf, ttfbMs: tokenTtfbMs } = await getToken();
  const server = getRandomServer();
  const headers = createHeaders(token, csrf);

  const { upload, ttfbMs: uploadTtfbMs } = await uploadImage(server, headers, buffer, filename, task);

  const form = new FormData();
  form.append("task", task);
  form.append("server_filename", upload.server_filename);
  form.append("scale", String(normalizedScale));

  const startTime = Date.now();
  const response = await axios.post(`https://${server}.iloveimg.com/v1/upscale`, form, {
    headers: {
      ...headers,
      ...form.getHeaders()
    },
    responseType: "arraybuffer",
    maxBodyLength: MAX_BYTES,
    maxContentLength: MAX_BYTES,
    maxRedirects: 3,
    validateStatus: (status) => status >= 200 && status < 300
  });
  const upscaleTtfbMs = Date.now() - startTime;

  const result = Buffer.from(response.data);
  if (!result.length) {
    const err = new Error("Hasil upscale kosong");
    err.statusCode = 502;
    throw err;
  }

  if (result.length > MAX_BYTES) {
    const err = new Error("Ukuran hasil upscale melebihi batas maksimum 50 MB");
    err.statusCode = 413;
    throw err;
  }

  return {
    buffer: result,
    scale: normalizedScale,
    ttfbMs: tokenTtfbMs + uploadTtfbMs + upscaleTtfbMs
  };
}

module.exports = function (app) {
  app.all("/api/img/upscale/image", async (req, res) => {
    try {
      const input = req.method === "GET" ? req.query : { ...req.query, ...req.body };
      const link = input?.link ? String(input.link).trim() : "";
      const scale = normalizeScale(input?.scale !== undefined ? input.scale : 2);

      const { buffer, filename } = await resolveImageFromLink(link);
      const upscaled = await upscaleImage(buffer, filename, scale);
      const resultFilename = randomFilename("jpg");
      const base64Image = `data:image/jpeg;base64,${upscaled.buffer.toString("base64")}`;

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result: {
          filename,
          result_filename: resultFilename,
          scale: upscaled.scale,
          size_bytes: upscaled.buffer.length,
          image_base64: base64Image
        }
      });
    } catch (err) {
      console.error("[/api/iloveimg/upscale/image]", err.message);
      const statusCode = err.statusCode || 500;
      const message =
        err.statusCode && err.statusCode < 500
          ? err.message
          : "Terjadi kesalahan saat memproses permintaan upscale gambar";

      return res.status(statusCode).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: message
      });
    }
  });
};


**/
Example:
/api/img/upscale/image?link=https://files.catbox.moe/huf3jy.jpg&scale=4
*/