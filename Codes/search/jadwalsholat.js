/**
Name: Jadwal Sholat
Base: https://equran.)id
©: Zenpic
*/


const axios = require("axios");
const dns = require("dns").promises;
const net = require("net");

const MAX_BYTES = 50 * 1024 * 1024;
const BASE_URL = "https://equran.id/api/v2/shalat";
const REFERER = "https://equran.id/shalat";
const USER_AGENT =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36";
const TIMEZONE = "Asia/Jakarta";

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
    parsed = new URL(String(rawUrl || "").trim());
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

const getNowWIB = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const pick = (type) => Number(parts.find((p) => p.type === type).value);
  return { tahun: pick("year"), bulan: pick("month"), tanggal: pick("day") };
};

const normalize = (text) => String(text || "").replace(/\+/g, " ").trim();

async function fetchJsonBounded(rawUrl, headers = {}, redirectCount = 0) {
  if (redirectCount > 5) {
    const err = new Error("Terlalu banyak pengalihan URL");
    err.statusCode = 400;
    throw err;
  }

  const safeUrl = await validateTargetUrl(rawUrl);
  const startTime = Date.now();

  const res = await axios.get(safeUrl, {
    headers,
    responseType: "arraybuffer",
    maxContentLength: MAX_BYTES,
    maxBodyLength: MAX_BYTES,
    maxRedirects: 0,
    validateStatus: (status) => status >= 100 && status < 600
  });

  if (res.status >= 300 && res.status < 400) {
    const loc = res.headers?.location;
    if (!loc) {
      return { status: res.status, data: null, ttfbMs: Date.now() - startTime };
    }
    const nextUrl = new URL(loc, safeUrl).toString();
    return fetchJsonBounded(nextUrl, headers, redirectCount + 1);
  }

  const ttfbMs = Date.now() - startTime;
  const buf = Buffer.from(res.data || []);
  if (buf.length > MAX_BYTES) {
    const err = new Error("Ukuran respons melebihi batas maksimum 50 MB");
    err.statusCode = 413;
    throw err;
  }

  let parsed = null;
  try {
    parsed = JSON.parse(buf.toString("utf8"));
  } catch {
    parsed = null;
  }

  if (res.status < 200 || res.status >= 300) {
    const err = new Error(
      (parsed && parsed.message) || `Gagal mengambil jadwal sholat (HTTP ${res.status})`
    );
    err.statusCode = res.status >= 400 && res.status < 500 ? res.status : 502;
    throw err;
  }

  return { status: res.status, data: parsed, ttfbMs };
}

async function getJadwalSholat(params = {}) {
  const now = getNowWIB();

  const provinsi = normalize(params.provinsi || "DKI Jakarta");
  const kabkota = normalize(params.kabkota || "Kota Jakarta");
  const bulan = params.bulan !== undefined && String(params.bulan).trim() !== ""
    ? Number(params.bulan)
    : now.bulan;
  const tahun = params.tahun !== undefined && String(params.tahun).trim() !== ""
    ? Number(params.tahun)
    : now.tahun;

  if (!provinsi || !kabkota) {
    const err = new Error("Parameter 'provinsi' dan 'kabkota' tidak boleh kosong");
    err.statusCode = 400;
    throw err;
  }

  if (!Number.isInteger(bulan) || bulan < 1 || bulan > 12) {
    const err = new Error("Parameter 'bulan' tidak valid, harus angka 1-12");
    err.statusCode = 400;
    throw err;
  }

  if (!Number.isInteger(tahun) || tahun < 2000 || tahun > 2100) {
    const err = new Error("Parameter 'tahun' tidak valid (2000-2100)");
    err.statusCode = 400;
    throw err;
  }

  const targetUrl = new URL(BASE_URL);
  targetUrl.searchParams.set("provinsi", provinsi);
  targetUrl.searchParams.set("kabkota", kabkota);
  targetUrl.searchParams.set("bulan", String(bulan));
  targetUrl.searchParams.set("tahun", String(tahun));

  const { data: body, ttfbMs } = await fetchJsonBounded(targetUrl.toString(), {
    "user-agent": USER_AGENT,
    accept: "*/*",
    "accept-language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
    referer: REFERER,
    "sec-fetch-site": "same-origin",
    "sec-fetch-mode": "cors",
    "sec-fetch-dest": "empty"
  });

  if (!body || body.code !== 200 || !body.data || !Array.isArray(body.data.jadwal)) {
    const err = new Error((body && body.message) || "Jadwal sholat tidak ditemukan");
    err.statusCode = 404;
    throw err;
  }

  const { data } = body;
  const isCurrentMonth = data.bulan === now.bulan && data.tahun === now.tahun;
  const hariIni = isCurrentMonth
    ? data.jadwal.find((item) => item.tanggal === now.tanggal) || null
    : null;

  return {
    result: {
      provinsi: data.provinsi,
      kabkota: data.kabkota,
      bulan: data.bulan,
      bulanNama: data.bulan_nama,
      tahun: data.tahun,
      hariIni,
      jadwal: data.jadwal
    },
    ttfbMs
  };
}

module.exports = function (app) {
  const handler = async (req, res) => {
    try {
      const provinsi = req.query?.provinsi || req.query?.prov || "DKI Jakarta";
      const kabkota = req.query?.kabkota || req.query?.kota || req.query?.kab || "Kota Jakarta";
      const bulan = req.query?.bulan;
      const tahun = req.query?.tahun;

      const { result } = await getJadwalSholat({ provinsi, kabkota, bulan, tahun });

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        query: {
          provinsi: normalize(provinsi),
          kabkota: normalize(kabkota),
          bulan: result.bulan,
          tahun: result.tahun
        },
        result
      });
    } catch (err) {
      console.error("[/vsunseeV8/islamic/jadwalsholat]", err.message);
      const statusCode =
        err.statusCode && Number.isInteger(err.statusCode) && err.statusCode >= 400 && err.statusCode < 600
          ? err.statusCode
          : 500;
      const message =
        statusCode < 500 && err.message
          ? err.message
          : "Terjadi kesalahan saat mengambil jadwal sholat";

      return res.status(statusCode).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: message
      });
    }
  };

  app.get("/api/islami/jadwalsholat", handler);
};

/**
Example:
/api/islami/jadwalsholat?provinsi=DKI+Jakarta&kota=Kota+Jakarta
*/
