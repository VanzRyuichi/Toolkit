/**
Name: Am Prem Bill 1 September
Saluran: https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35
*/

const http = require("http");
const https = require("https");
const axios = require("axios");

const BASE_URL = "https://am.noxxyrorr.biz.id";
const API_SEND = `${BASE_URL}/api/send-link`;
const API_VERIFY = `${BASE_URL}/api/verify-link`;

const client = axios.create({
  timeout: 0,
  httpAgent: new http.Agent({ keepAlive: true }),
  httpsAgent: new https.Agent({ keepAlive: true }),
  maxRedirects: 5,
  validateStatus: () => true,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json, text/plain, */*",
    Origin: BASE_URL,
    Referer: `${BASE_URL}/`,
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
  }
});

async function sendLink(email) {
  if (!email || typeof email !== "string" || !email.trim()) {
    throw new Error("Email tidak boleh kosong!");
  }

  const res = await client.post(
    API_SEND,
    { email: email.trim() },
    { responseType: "text" }
  );

  const rawText = typeof res.data === "string" ? res.data : JSON.stringify(res.data ?? "");
  let data = null;
  try {
    data = JSON.parse(rawText);
  } catch (_) {}

  if (res.status < 200 || res.status >= 300) {
    throw new Error(`API Error HTTP ${res.status}: ${data?.message || data?.error || rawText.slice(0, 300)}`);
  }

  return data || { result: rawText };
}

async function verifyLink(email, magicLink, cookie) {
  if (!email || !magicLink || !cookie) {
    throw new Error("Parameter 'email', 'link' (magicLink), dan 'cookie' wajib diisi!");
  }

  const payload = {
    email: String(email).trim(),
    magicLink: String(magicLink).trim(),
    cookie: String(cookie).trim()
  };

  const res = await client.post(API_VERIFY, payload, { responseType: "text" });

  const rawText = typeof res.data === "string" ? res.data : JSON.stringify(res.data ?? "");
  let data = null;
  try {
    data = JSON.parse(rawText);
  } catch (_) {}

  if (res.status < 200 || res.status >= 300) {
    throw new Error(`API Error HTTP ${res.status}: ${data?.message || data?.error || rawText.slice(0, 300)}`);
  }

  return data || { result: rawText };
}

module.exports = function (app) {
  app.get("/api/alightmotion/member/send", async (req, res) => {
    const { email, mail } = req.query;
    const targetEmail = email || mail;

    if (!targetEmail || !String(targetEmail).trim()) {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter 'email' wajib diisi"
      });
    }

    try {
      const result = await sendLink(String(targetEmail).trim());
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result
      });
    } catch (err) {
      return res.status(500).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: err.message
      });
    }
  });

  app.get("/api/alightmotion/member/verify", async (req, res) => {
    const { email, mail, link, magicLink, magic_link, url, cookie, session } = req.query;
    const targetEmail = email || mail;
    const targetLink = link || magicLink || magic_link || url;
    const targetCookie = cookie || session;

    if (!targetEmail || !targetLink || !targetCookie) {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter 'email', 'link', dan 'cookie' wajib diisi"
      });
    }

    try {
      const result = await verifyLink(
        String(targetEmail).trim(),
        String(targetLink).trim(),
        String(targetCookie).trim()
      );
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result
      });
    } catch (err) {
      return res.status(500).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: err.message
      });
    }
  });
};


/**
Example:
/api/alightmotion/member/send?email=emailmu@gmail.com
/api/alightmotion/member/verify&email=emailmu@gmail.com&magicLink=https://alight-creative.firebaseapp.com/__/auth/links?link=https://alightcreative.com/auth_action/?apiKey%xxxxx
*/