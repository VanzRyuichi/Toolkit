/**
* Name: Topup Ewallet  Dana, Gopay, & Shopeepay
* Support Check Status, & Cancel Sisanya Cek sndri
* Base: https://shinkyreal(.my.id
* ©: Vanzz Ryuichi
* Note: Error Fix Sendiri Yak😹
* Saluran: https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35
*/

const axios = require("axios");
const crypto = require("crypto");
const dns = require("dns").promises;
const net = require("net");
const { URL } = require("url");

const MAX_BYTES = 50 * 1024 * 1024;
const CREATOR = "Vanzz Ryuichi";
const TARGET_BASE = "https://shinkyreal.my.id";
const DEFAULT_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept: "application/json, text/html, */*"
};

const LOCAL_ORDERS = new Map();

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

async function fetchUrlBuffer(rawUrl, method = "GET", postBody = null) {
  const startTime = Date.now();
  const startHr = process.hrtime.bigint();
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

  const config = {
    method,
    url: parsed.toString(),
    responseType: "arraybuffer",
    maxContentLength: MAX_BYTES,
    maxBodyLength: MAX_BYTES,
    maxRedirects: 3,
    headers: { ...DEFAULT_HEADERS }
  };

  if (method === "POST") {
    config.headers["Content-Type"] = "application/json";
    config.data = postBody || {};
  }

  let res;
  try {
    res = await axios(config);
  } catch (axErr) {
    if (axErr && axErr.response) {
      const err = new Error(`Target mengembalikan status ${axErr.response.status}`);
      err.statusCode = axErr.response.status >= 400 && axErr.response.status < 500 ? axErr.response.status : 502;
      throw err;
    }
    const err = new Error("Gagal menghubungi server target");
    err.statusCode = 502;
    throw err;
  }

  if (res.status < 200 || res.status >= 300) {
    const err = new Error(`Respons tidak valid dari target (${res.status})`);
    err.statusCode = 502;
    throw err;
  }

  const ttfbHrMs = Number(process.hrtime.bigint() - startHr) / 1e6;
  const ttfbMs = Date.now() - startTime;
  const buf = Buffer.from(res.data);
  if (buf.length > MAX_BYTES) {
    const err = new Error("Ukuran respons melebihi batas maksimum 50 MB");
    err.statusCode = 413;
    throw err;
  }

  return { buf, ttfbMs, ttfbHrMs };
}

function elapsedMs(startHr) {
  return Number(process.hrtime.bigint() - startHr) / 1e6;
}

function normalizePhone(raw) {
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const cleaned = String(raw).trim().replace(/[\s\-()]/g, "");
  if (!/^(?:\+?62|0)8[1-9][0-9]{6,12}$/.test(cleaned)) return null;
  if (cleaned.startsWith("+62")) return cleaned.slice(1);
  if (cleaned.startsWith("0")) return "62" + cleaned.slice(1);
  return cleaned;
}

function toLocalPhone(intlPhone) {
  if (!intlPhone) return null;
  const s = String(intlPhone);
  if (s.startsWith("62")) return "0" + s.slice(2);
  return s;
}

function isValidCode(code) {
  if (typeof code !== "string") return false;
  return /^[A-Za-z0-9_-]{3,64}$/.test(code.trim());
}

function extractNominalNumber(text) {
  const cleaned = String(text || "").replace(/\./g, "").replace(/,/g, "");
  const matches = cleaned.match(/\d{3,9}/g);
  if (!matches || !matches.length) return null;
  const num = Number(matches[0]);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function parseAmountQuery(rawAmount) {
  if (rawAmount === undefined || rawAmount === null || String(rawAmount).trim() === "") return null;
  const str = String(rawAmount).trim();
  const digits = str.replace(/\D/g, "");
  if (!digits) return null;
  const num = Number(digits);
  if (!Number.isSafeInteger(num) || num <= 0) return null;
  return { raw: str, value: num };
}

async function fetchShinkyCatalog() {
  const pageRes = await fetchUrlBuffer(`${TARGET_BASE}/`, "GET");
  const catRes = await fetchUrlBuffer(`${TARGET_BASE}/api/katalog`, "GET");

  let parsedCat = null;
  try {
    parsedCat = JSON.parse(catRes.buf.toString("utf-8"));
  } catch {
    const err = new Error("Format data katalog dari target tidak valid");
    err.statusCode = 502;
    throw err;
  }

  const rawProducts = Array.isArray(parsedCat && parsedCat.products) ? parsedCat.products : [];
  const rawGames = Array.isArray(parsedCat && parsedCat.games) ? parsedCat.games : [];

  return {
    rawProducts,
    rawGames,
    pageBytes: pageRes.buf.length,
    pageTtfbMs: pageRes.ttfbHrMs,
    catalogTtfbMs: catRes.ttfbHrMs
  };
}

function detectProvider(text) {
  const s = String(text || "").toLowerCase();
  if (/go\s*-?\s*pay|gopay/i.test(s)) return "GOPAY";
  if (/shopee\s*-?\s*pay|shopeepay|shopay/i.test(s)) return "SHOPEEPAY";
  if (/dana/i.test(s)) return "DANA";
  return "OTHER";
}

function mapCategoryProducts(rawProducts, rawGames, categoryKey, amountObj) {
  const gameMap = new Map();
  for (const g of rawGames) {
    if (g && g.brand) {
      gameMap.set(String(g.brand).toLowerCase().trim(), g);
    }
    if (g && g.slug) {
      gameMap.set(String(g.slug).toLowerCase().trim(), g);
    }
  }

  const items = [];
  for (const p of rawProducts) {
    if (!p || !p.sku_code || !p.name) continue;
    const gameKey = String(p.game || "").toLowerCase().trim();
    const gInfo = gameMap.get(gameKey) || {};
    const combinedText = `${p.name} ${p.game || ""} ${p.sku_code || ""} ${gInfo.nama || ""} ${gInfo.kategori || ""}`.toLowerCase();

    const provider = detectProvider(combinedText);
    if (provider.toLowerCase() !== categoryKey) continue;

    const nominal = extractNominalNumber(p.name);
    if (amountObj) {
      const matchNum = nominal === amountObj.value;
      const matchText = combinedText.includes(amountObj.raw.toLowerCase()) || combinedText.includes(String(amountObj.value));
      if (!matchNum && !matchText) continue;
    }

    items.push({
      sku: String(p.sku_code).trim(),
      name: String(p.name).trim(),
      provider,
      nominal,
      price: Number(p.price) || 0,
      normal_price: p.normal != null ? Number(p.normal) : Number(p.price) || 0,
      status: "available"
    });
  }

  return items;
}

function sendErr(res, tag, err, ttfbMs) {
  console.error(`[${tag}]`, err && err.message ? err.message : "Unknown error");
  const statusCode = err && err.statusCode ? err.statusCode : 500;
  const message =
    err && err.statusCode && err.statusCode < 500
      ? err.message
      : "Terjadi kesalahan saat memproses permintaan";

  const payload = {
    status: false,
    creator: CREATOR,
    error: message
  };

  if (typeof ttfbMs === "number" && Number.isFinite(ttfbMs)) {
    payload.ttfb = `${ttfbMs.toFixed(2)}ms`;
  }

  return res.status(statusCode).json(payload);
}

async function handleListRoute(req, res, categoryKey) {
  const t0 = process.hrtime.bigint();
  const { amount } = req.query;

  let amountObj = null;
  if (amount !== undefined && String(amount).trim() !== "") {
    amountObj = parseAmountQuery(amount);
    if (!amountObj) {
      return res.status(400).json({
        status: false,
        creator: CREATOR,
        error: "Parameter 'amount' harus berupa nominal angka yang valid",
        ttfb: `${elapsedMs(t0).toFixed(2)}ms`
      });
    }
  }

  try {
    const catData = await fetchShinkyCatalog();
    const list = mapCategoryProducts(catData.rawProducts, catData.rawGames, categoryKey, amountObj);

    return res.json({
      status: true,
      creator: CREATOR,
      target: TARGET_BASE,
      category: categoryKey,
      amount: amountObj ? amountObj.value : null,
      total: list.length,
      data: list,
      upstream_ttfb: {
        page: `${catData.pageTtfbMs.toFixed(2)}ms`,
        catalog: `${catData.catalogTtfbMs.toFixed(2)}ms`
      },
      ttfb: `${elapsedMs(t0).toFixed(2)}ms`
    });
  } catch (err) {
    return sendErr(res, `/api/list/${categoryKey}`, err, elapsedMs(t0));
  }
}

async function handleTopupRoute(req, res, categoryKey) {
  const t0 = process.hrtime.bigint();
  const { amount, target, wabuyer, email, qty } = req.query;

  const amountObj = parseAmountQuery(amount);
  if (!amountObj) {
    return res.status(400).json({
      status: false,
      creator: CREATOR,
      error: "Parameter 'amount' wajib diisi dengan nominal angka yang valid",
      ttfb: `${elapsedMs(t0).toFixed(2)}ms`
    });
  }

  const targetPhone = normalizePhone(target);
  if (!targetPhone) {
    return res.status(400).json({
      status: false,
      creator: CREATOR,
      error: "Parameter 'target' harus berupa nomor tujuan e-wallet yang valid",
      ttfb: `${elapsedMs(t0).toFixed(2)}ms`
    });
  }

  const buyerWa = normalizePhone(wabuyer);
  if (!buyerWa) {
    return res.status(400).json({
      status: false,
      creator: CREATOR,
      error: "Parameter 'wabuyer' wajib diisi dengan nomor WhatsApp yang valid",
      ttfb: `${elapsedMs(t0).toFixed(2)}ms`
    });
  }

  if (email !== undefined && String(email).trim() !== "") {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email).trim()) || String(email).length > 120) {
      return res.status(400).json({
        status: false,
        creator: CREATOR,
        error: "Format 'email' tidak valid",
        ttfb: `${elapsedMs(t0).toFixed(2)}ms`
      });
    }
  }

  const parsedQty = qty === undefined ? 1 : Number(qty);
  if (!Number.isInteger(parsedQty) || parsedQty < 1 || parsedQty > 50) {
    return res.status(400).json({
      status: false,
      creator: CREATOR,
      error: "Parameter 'qty' harus bilangan bulat antara 1 sampai 50",
      ttfb: `${elapsedMs(t0).toFixed(2)}ms`
    });
  }

  try {
    const catData = await fetchShinkyCatalog();
    const matched = mapCategoryProducts(catData.rawProducts, catData.rawGames, categoryKey, amountObj);

    if (!matched.length) {
      return res.status(404).json({
        status: false,
        creator: CREATOR,
        error: "tidak menemukan produk silahkan get list sesuai produk",
        ttfb: `${elapsedMs(t0).toFixed(2)}ms`
      });
    }

    const selectedSku = matched[0];
    const localTarget = toLocalPhone(targetPhone);
    const intlWa = buyerWa;

    const payloadBody = {
      sku_code: selectedSku.sku,
      target_id: localTarget,
      wa: intlWa,
      qty: parsedQty,
      metode: "qris"
    };

    if (email && String(email).trim() !== "") {
      payloadBody.email = String(email).trim();
    }

    const orderRes = await fetchUrlBuffer(`${TARGET_BASE}/api/buat-order`, "POST", payloadBody);
    const upstreamTtfbMs = orderRes.ttfbHrMs;

    let upstreamData = null;
    try {
      upstreamData = JSON.parse(orderRes.buf.toString("utf-8"));
    } catch {
      const err = new Error("Format respons order dari target tidak valid");
      err.statusCode = 502;
      throw err;
    }

    if (!upstreamData || upstreamData.result !== true) {
      return res.status(400).json({
        status: false,
        creator: CREATOR,
        target: TARGET_BASE,
        category: categoryKey,
        error: (upstreamData && upstreamData.msg) || "Gagal membuat pesanan pada target",
        upstream: upstreamData,
        upstream_ttfb: `${upstreamTtfbMs.toFixed(2)}ms`,
        ttfb: `${elapsedMs(t0).toFixed(2)}ms`
      });
    }

    const orderCode =
      upstreamData.order_code
        ? String(upstreamData.order_code)
        : `SR-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;

    const record = {
      order_code: orderCode,
      category: categoryKey,
      provider: selectedSku.provider,
      sku: selectedSku.sku,
      product_name: selectedSku.name,
      amount: amountObj.value,
      target_id: localTarget,
      wabuyer: intlWa,
      email: email && String(email).trim() !== "" ? String(email).trim() : null,
      qty: parsedQty,
      payment: "qris",
      price: selectedSku.price,
      total: upstreamData.total != null ? Number(upstreamData.total) : selectedSku.price * parsedQty,
      status: "Menunggu Bayar",
      upstream: upstreamData,
      updated_at: new Date().toISOString()
    };

    LOCAL_ORDERS.set(orderCode, record);

    return res.json({
      status: true,
      creator: CREATOR,
      target: TARGET_BASE,
      category: categoryKey,
      data: record,
      upstream_ttfb: `${upstreamTtfbMs.toFixed(2)}ms`,
      ttfb: `${elapsedMs(t0).toFixed(2)}ms`
    });
  } catch (err) {
    return sendErr(res, `/api/topup/${categoryKey}`, err, elapsedMs(t0));
  }
}

module.exports = function (app) {
  app.get("/api/list/dana", async (req, res) => {
    return handleListRoute(req, res, "dana");
  });

  app.get("/api/list/gopay", async (req, res) => {
    return handleListRoute(req, res, "gopay");
  });

  app.get("/api/list/shopeepay", async (req, res) => {
    return handleListRoute(req, res, "shopeepay");
  });

  app.get("/api/topup/dana", async (req, res) => {
    return handleTopupRoute(req, res, "dana");
  });

  app.get("/api/topup/gopay", async (req, res) => {
    return handleTopupRoute(req, res, "gopay");
  });

  app.get("/api/topup/shopeepay", async (req, res) => {
    return handleTopupRoute(req, res, "shopeepay");
  });

  app.get("/api/cancel/:category", async (req, res) => {
    const t0 = process.hrtime.bigint();
    const rawCat = String(req.params.category || "").trim().toLowerCase();
    const { code, target_id } = req.query;

    if (!["dana", "gopay", "shopeepay"].includes(rawCat)) {
      return res.status(400).json({
        status: false,
        creator: CREATOR,
        error: "Kategori tidak valid. Gunakan: dana, gopay, atau shopeepay",
        ttfb: `${elapsedMs(t0).toFixed(2)}ms`
      });
    }

    if (!isValidCode(code)) {
      return res.status(400).json({
        status: false,
        creator: CREATOR,
        error: "Parameter 'code' wajib diisi dan harus valid",
        ttfb: `${elapsedMs(t0).toFixed(2)}ms`
      });
    }

    const normTarget = target_id !== undefined ? normalizePhone(target_id) : null;
    if (target_id !== undefined && !normTarget) {
      return res.status(400).json({
        status: false,
        creator: CREATOR,
        error: "Parameter 'target_id' tidak valid",
        ttfb: `${elapsedMs(t0).toFixed(2)}ms`
      });
    }

    try {
      const cleanCode = String(code).trim();
      const localTarget = normTarget ? toLocalPhone(normTarget) : "";
      let upstreamData = null;
      let upstreamTtfbMs = null;

      try {
        const cancelRes = await fetchUrlBuffer(`${TARGET_BASE}/api/batal`, "POST", {
          order_code: cleanCode,
          target_id: localTarget
        });
        upstreamTtfbMs = cancelRes.ttfbHrMs;
        upstreamData = JSON.parse(cancelRes.buf.toString("utf-8"));
      } catch {
        upstreamData = null;
      }

      const local = LOCAL_ORDERS.get(cleanCode);
      if (local) {
        local.status = "Dibatalkan";
        local.updated_at = new Date().toISOString();
        LOCAL_ORDERS.set(cleanCode, local);
      }

      if (!upstreamData && !local) {
        return res.status(404).json({
          status: false,
          creator: CREATOR,
          error: "Pesanan tidak ditemukan atau tidak dapat dibatalkan",
          ttfb: `${elapsedMs(t0).toFixed(2)}ms`
        });
      }

      return res.json({
        status: true,
        creator: CREATOR,
        target: TARGET_BASE,
        category: rawCat,
        data: {
          order_code: cleanCode,
          status: upstreamData && upstreamData.result ? "Dibatalkan" : (local ? local.status : "Diproses"),
          upstream: upstreamData,
          record: local || null
        },
        upstream_ttfb: upstreamTtfbMs != null ? `${upstreamTtfbMs.toFixed(2)}ms` : null,
        ttfb: `${elapsedMs(t0).toFixed(2)}ms`
      });
    } catch (err) {
      return sendErr(res, "/api/cancel/:category", err, elapsedMs(t0));
    }
  });

  app.get("/api/status/:category", async (req, res) => {
    const t0 = process.hrtime.bigint();
    const rawCat = String(req.params.category || "").trim().toLowerCase();
    const { code } = req.query;

    if (!["dana", "gopay", "shopeepay"].includes(rawCat)) {
      return res.status(400).json({
        status: false,
        creator: CREATOR,
        error: "Kategori tidak valid. Gunakan: dana, gopay, atau shopeepay",
        ttfb: `${elapsedMs(t0).toFixed(2)}ms`
      });
    }

    if (!isValidCode(code)) {
      return res.status(400).json({
        status: false,
        creator: CREATOR,
        error: "Parameter 'code' wajib diisi dan harus valid",
        ttfb: `${elapsedMs(t0).toFixed(2)}ms`
      });
    }

    try {
      const cleanCode = String(code).trim();
      const cekUrl = `${TARGET_BASE}/api/cek?code=${encodeURIComponent(cleanCode)}`;
      let upstreamData = null;
      let upstreamTtfbMs = null;

      try {
        const cekRes = await fetchUrlBuffer(cekUrl, "GET");
        upstreamTtfbMs = cekRes.ttfbHrMs;
        upstreamData = JSON.parse(cekRes.buf.toString("utf-8"));
      } catch {
        upstreamData = null;
      }

      const local = LOCAL_ORDERS.get(cleanCode) || null;
      if (!upstreamData && !local) {
        return res.status(404).json({
          status: false,
          creator: CREATOR,
          error: "Invoice tidak ditemukan",
          ttfb: `${elapsedMs(t0).toFixed(2)}ms`
        });
      }

      return res.json({
        status: true,
        creator: CREATOR,
        target: TARGET_BASE,
        category: rawCat,
        data: {
          order_code: cleanCode,
          upstream: upstreamData,
          record: local
        },
        upstream_ttfb: upstreamTtfbMs != null ? `${upstreamTtfbMs.toFixed(2)}ms` : null,
        ttfb: `${elapsedMs(t0).toFixed(2)}ms`
      });
    } catch (err) {
      return sendErr(res, "/api/status/:category", err, elapsedMs(t0));
    }
  });
};

/**
Example:
//Produk Topup Tersedia
/api/list/dana?q=10.000
/api/list/gopay?q=10.000
/api/list/shopeepay?q=10.000

//Dana
/api/topup/dana?amount=10000&target=081234456777&wabuyer=081234456777&email=emailmu@gmail.com&qty=1
/api/cancel/dana?code=DGMXM58L1TYI44&target_id=081234456777
/api/status/dana?code=DGMXM58L1TYI44

//Gopay
/api/topup/gopay?amount=10000&target=081234456777&wabuyer=081234456777&email=emailmu@gmail.com&qty=1
/api/cancel/dana?code=DGMXM5E91SDF19&target_id=081234456777
/api/status/dana?code=DGMXM5E91SDF19

//ShopeePay
/api/topup/shopeepay?amount=10000&target=081234456777&wabuyer=081234456777&email=emailmu@gmail.com&qty=1
/api/cancel/dana?code=DGMXM5E91OPI19&target_id=081234456777
/api/status/dana?code=DGMXM5E91OPI19
*/
