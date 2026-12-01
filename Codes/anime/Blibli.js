/**
* Name: BiliBili 
* Base : https://play.google.com/store/apps/details?id=com.bstar.intl
* Creator: https://github.com/ayashiiiyo
* Reshare: https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35
*/

const API = "https://api.bilibili.tv";
const GATEWAY = "/intl/gateway/web/v2";
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const REFERER = "https://www.bilibili.tv/";

class BilibiliError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = "BilibiliError";
    this.code = details.code;
    this.status = details.status;
    this.url = details.url;
    this.body = details.body;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const extractAid = (input) => {
  const raw = String(input || "").trim();
  if (!raw) return "";
  const match = raw.match(/\/video\/(\d+)/i);
  if (match) return match[1];
  return raw;
};

const extractEpId = (input) => {
  const raw = String(input || "").trim();
  if (!raw) return "";
  const match = raw.match(/\/play\/\d+\/(\d+)/i);
  if (match) return match[1];
  return raw;
};

const extractSeasonId = (input) => {
  const raw = String(input || "").trim();
  if (!raw) return "";
  const match = raw.match(/\/play\/(\d+)/i);
  if (match) return match[1];
  return raw;
};

function buildUrl(path, params, prefix, locale) {
  const url = new URL(API + prefix + path);
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    url.searchParams.set(key, String(value));
  }
  url.searchParams.set("s_locale", locale || "id_ID");
  url.searchParams.set("platform", "web");
  return url;
}

async function request(path, params = {}, options = {}) {
  const { prefix = GATEWAY, retries = 2, locale = "id_ID" } = options;
  const url = buildUrl(path, params, prefix, locale);
  let lastError = null;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: {
          accept: "application/json",
          "user-agent": USER_AGENT,
          referer: REFERER,
          "accept-language": "en-US,en;q=0.9"
        }
      });

      if (res.status === 429 || res.status >= 500) {
        lastError = new BilibiliError(`HTTP ${res.status}`, {
          code: res.status,
          status: res.status,
          url: url.href
        });
        if (attempt < retries) {
          await sleep(400 * (attempt + 1));
          continue;
        }
        throw lastError;
      }

      const text = await res.text();
      let body = text;
      try {
        body = JSON.parse(text);
      } catch {}

      if (!res.ok) {
        throw new BilibiliError(`HTTP ${res.status}`, {
          code: res.status,
          status: res.status,
          url: url.href,
          body
        });
      }

      if (!body || typeof body !== "object" || Number(body.code) !== 0) {
        throw new BilibiliError(body?.message || "request failed", {
          code: body?.code ?? "invalid_response",
          status: res.status,
          url: url.href,
          body
        });
      }

      return body.data;
    } catch (error) {
      if (error instanceof BilibiliError) throw error;
      lastError = new BilibiliError(error.message || "network error", {
        code: "network_error",
        url: url.href
      });
      if (attempt < retries) {
        await sleep(400 * (attempt + 1));
        continue;
      }
      throw lastError;
    }
  }

  throw lastError;
}

function watchUrl(aid) {
  return aid ? `https://www.bilibili.tv/en/video/${aid}` : null;
}

function playLink(seasonId) {
  return seasonId ? `https://www.bilibili.tv/en/play/${seasonId}` : null;
}

function highlights(list) {
  return (list || []).map((h) => ({ text: h.str, match: h.match === true }));
}

function normalizeAuthor(author) {
  if (!author) return null;
  return {
    mid: author.mid || null,
    name: author.nickname || author.name || null,
    avatar: author.avatar || null
  };
}

function normalizeCard(card) {
  if (!card) return null;
  const aid = card.aid || card.avid || null;
  const seasonId = card.season_id || card.seasonId || null;
  const episodeId = card.episode_id || card.episodeId || null;
  return {
    type: card.type || null,
    cardType: card.card_type || null,
    title: card.title || null,
    cover: card.cover || null,
    link: watchUrl(aid) || playLink(seasonId),
    aid,
    seasonId,
    episodeId,
    view: card.view || null,
    duration: card.duration || null,
    indexShow: card.index_show || null,
    styles: card.style_list || card.styles || [],
    rank: card.rank_info?.rank ?? null,
    unavailable: card.unavailable === true,
    author: normalizeAuthor(card.author)
  };
}

async function searchBilibili(keyword, options = {}) {
  const {
    type = "video",
    page = 1,
    pageSize = 20,
    qid,
    sort = 0,
    durationType = 0,
    locale = "id_ID"
  } = options;

  if (!keyword || typeof keyword !== "string") {
    throw new BilibiliError("Parameter 'q' wajib diisi", { code: "no_keyword" });
  }
  if (!["video", "anime", "creator"].includes(type)) {
    throw new BilibiliError("Parameter 'type' harus video, anime, atau creator", {
      code: "invalid_type"
    });
  }

  const path = type === "video" ? "/search_v2" : `/search_v2/${type}`;
  const data = await request(
    path,
    {
      keyword,
      highlight: 1,
      pn: page,
      ps: pageSize,
      qid,
      sort,
      duration_type: durationType
    },
    { locale }
  );

  const items = [];
  for (const mod of data?.modules || []) {
    for (const item of mod.items || []) {
      const mapped = normalizeCard(item);
      items.push({
        module: mod.type || null,
        ...mapped,
        highlights: highlights(item.highlights)
      });
    }
  }

  for (const item of data?.items || []) {
    if (type === "creator") {
      items.push({
        module: "creator",
        mid: item.mid || null,
        name: item.nickname || null,
        avatar: item.avatar || null,
        fans: item.fans || null,
        archiveCount: item.archive_num || null,
        identity: item.identity || null,
        highlights: highlights(item.highlights)
      });
    } else {
      items.push({
        module: type,
        ...normalizeCard(item),
        highlights: highlights(item.highlights)
      });
    }
  }

  return {
    type,
    keyword,
    page: Number(page),
    pageSize: Number(pageSize),
    qid: data?.qid || null,
    hasNext: data?.has_next === true,
    items
  };
}

async function suggestBilibili(keyword, locale = "id_ID") {
  if (!keyword || typeof keyword !== "string") {
    throw new BilibiliError("Parameter 'q' wajib diisi", { code: "no_keyword" });
  }
  const data = await request("/search_v2/suggest", { keyword }, { locale });
  return {
    trackId: data?.track_id || null,
    items: (data?.items || []).map((item) => ({
      keyword: item.keyword,
      type: item.type || null,
      highlights: highlights(item.match)
    }))
  };
}

async function videoDetail(aid, locale = "id_ID") {
  if (!aid) throw new BilibiliError("Parameter 'aid' atau 'link' wajib diisi", { code: "no_aid" });
  const data = await request("/ugc/play/info", { aid }, { locale });
  const a = data?.archive || {};
  return {
    aid: a.aid || String(aid),
    title: a.title || null,
    cover: a.cover || null,
    description: a.desc || null,
    duration: a.duration ?? null,
    pubDate: a.formatted_pub_date || a.pub_date || null,
    state: a.state ?? null,
    link: watchUrl(a.aid || aid),
    uploader: {
      mid: a.uploader?.mid || null,
      name: a.uploader?.name || null,
      avatar: a.uploader?.avatar || null
    },
    stats: {
      views: a.stat?.views || null,
      likes: a.stat?.like_count || null,
      followers: a.stat?.followers || null,
      videos: a.stat?.arcs || null,
      fans: a.stat?.fans || null
    },
    rights: {
      download: a.rights?.download ?? null
    }
  };
}

async function getSubtitles(aid, locale = "id_ID") {
  if (!aid) throw new BilibiliError("Parameter 'aid' wajib diisi", { code: "no_aid" });
  const data = await request("/subtitle", { aid }, { locale });
  const mapList = (list) =>
    (list || []).map((s) => ({
      id: s.id ?? null,
      language: s.lang ?? s.language ?? null,
      languageCode: s.lang_code ?? s.language_code ?? null,
      title: s.title ?? null,
      url: s.url ?? null,
      isMachine: s.is_machine === true
    }));
  return {
    subtitles: mapList(data?.subtitles),
    videoSubtitles: mapList(data?.video_subtitle)
  };
}

async function getPlayurl(aid, options = {}) {
  const { quality = 64, cid, epId, locale = "id_ID" } = options;
  if (!aid && !epId) {
    throw new BilibiliError("Parameter 'aid', 'epId', atau 'link' wajib diisi", {
      code: "no_aid"
    });
  }

  const data = await request(
    "/playurl",
    {
      aid,
      cid,
      ep_id: epId,
      qn: quality,
      type: 0,
      device: "wap",
      tf: 0
    },
    { prefix: "/intl/gateway/web", locale }
  );

  const p = data?.playurl || {};
  const videos = (p.video || []).map((item) => {
    const v = item.video_resource || {};
    const s = item.stream_info || {};
    return {
      quality: s.quality ?? v.quality ?? null,
      qualityName: s.desc_words || null,
      width: v.width ?? null,
      height: v.height ?? null,
      codec: v.codecs || null,
      bandwidth: v.bandwidth ?? null,
      size: v.size ?? null,
      duration: v.duration ?? null,
      mimeType: v.mime_type || null,
      url: v.url || null,
      backupUrls: v.backup_url || [],
      id: v.id || null
    };
  });

  const audios = (p.audio_resource || []).map((a) => ({
    quality: a.quality ?? null,
    bandwidth: a.bandwidth ?? null,
    size: a.size ?? null,
    duration: a.duration ?? null,
    codecId: a.codec_id ?? null,
    mimeType: a.mime_type || null,
    url: a.url || null,
    backupUrls: a.backup_url || [],
    id: a.id || null
  }));

  const usable = videos.filter((v) => v.url);
  const bestVideo =
    usable.sort(
      (a, b) =>
        (b.quality || 0) - (a.quality || 0) ||
        (b.bandwidth || 0) - (a.bandwidth || 0)
    )[0] || null;

  const usableAudio = audios.filter((a) => a.url);
  const bestAudio =
    usableAudio.sort(
      (a, b) =>
        (b.quality || 0) - (a.quality || 0) ||
        (b.bandwidth || 0) - (a.bandwidth || 0)
    )[0] || null;

  return {
    quality: p.quality ?? Number(quality),
    duration: p.duration ?? null,
    expireAt: p.expire_at ?? null,
    videos,
    audios,
    bestVideo,
    bestAudio
  };
}

async function getComments(aid, options = {}) {
  const { page = 1, pageSize = 20, sort = "best", locale = "id_ID" } = options;
  if (!aid) throw new BilibiliError("Parameter 'aid' atau 'link' wajib diisi", { code: "no_aid" });
  const sortType = sort === "recent" ? 2 : 1;
  const data = await request(
    "/reply/web/root",
    { oid: aid, type: 1, pn: page, ps: pageSize, sort_type: sortType },
    { prefix: "", locale }
  );
  const mapReply = (r) => ({
    rpid: r.rpid || null,
    parent: r.parent || null,
    root: r.root || null,
    message: r.content?.message || null,
    likeCount: Number(r.like_count || 0),
    replyCount: Number(r.count || 0),
    time: r.ctime_text || null,
    isTop: r.is_top === 1,
    member: {
      mid: r.member?.mid || null,
      name: r.member?.name || null,
      avatar: r.member?.face || null
    },
    replies: (r.replies || []).map(mapReply)
  });

  return {
    total: data?.total ?? null,
    totalText: data?.total_text || null,
    cursor: data?.cursor ?? null,
    tabs: (data?.tabs || []).map((t) => ({
      type: t.type,
      name: t.name,
      selected: t.select === true
    })),
    replies: (data?.replies || []).map(mapReply)
  };
}

async function getUser(mid, locale = "id_ID") {
  if (!mid) throw new BilibiliError("Parameter 'mid' wajib diisi", { code: "no_mid" });
  const data = await request("/user/card", { mid }, { locale });
  return {
    mid: data?.mid || String(mid),
    nickname: data?.nickname || null,
    signature: data?.sign || null,
    avatar: data?.avatar || null,
    fans: data?.fans ?? null,
    likes: data?.like ?? null,
    archiveCount: data?.archive_num ?? null,
    isFollowed: data?.is_followed === true,
    isSelf: data?.is_self === true
  };
}

async function getTrendingOgv(locale = "id_ID") {
  const data = await request("/home/ogv/trending", {}, { locale });
  return (data?.cards || []).map(normalizeCard);
}

async function getAnimeTop(locale = "id_ID") {
  const data = await request("/anime/top_hits", {}, { locale });
  return (data?.cards || []).map(normalizeCard);
}

async function getAnimeTimeline(locale = "id_ID") {
  const data = await request("/anime/timeline", {}, { locale });
  return (data?.items || []).map((day) => ({
    day: day.day_of_week || null,
    dayName: day.full_day_of_week || null,
    date: day.full_date_text || null,
    isToday: day.is_today === true,
    cards: (day.cards || []).map(normalizeCard)
  }));
}

async function getSeason(seasonId, locale = "id_ID") {
  if (!seasonId) {
    throw new BilibiliError("Parameter 'seasonId' wajib diisi", { code: "no_season" });
  }
  const data = await request(
    "/ogv/play/season_info",
    { season_id: seasonId },
    { locale }
  );
  const s = data?.season || {};
  return {
    seasonId: s.season_id || String(seasonId),
    title: s.title || null,
    originalTitle: s.origin_name || null,
    alias: s.alias_name || null,
    type: s.season_type || null,
    area: s.area_names || [],
    styles: s.styles || [],
    description: s.description || null,
    cover: s.horizontal_cover || s.vertical_cover || null,
    view: s.view || null,
    episodesText: s.total_episodes_text || null,
    payPolicy: s.pay_policy || null,
    finished: s.is_finished === true,
    link: playLink(s.season_id || seasonId)
  };
}

async function getEpisodes(seasonId, locale = "id_ID") {
  if (!seasonId) {
    throw new BilibiliError("Parameter 'seasonId' wajib diisi", { code: "no_season" });
  }
  const data = await request(
    "/ogv/play/episodes",
    { season_id: seasonId },
    { locale }
  );
  return (data?.sections || []).map((section) => ({
    title: section.title || null,
    range: section.ep_list_title || null,
    episodes: (section.episodes || []).map((ep) => ({
      episodeId: ep.episode_id || null,
      title: ep.title_display || ep.short_title_display || null,
      cover: ep.cover || null,
      publishTime: ep.publish_time || null,
      limit: ep.limit ?? null,
      limitText: ep.limit_text || null,
      premium: ep.limit_text === "Premium" || (ep.limit ?? 0) > 0
    }))
  }));
}

module.exports = function (app) {
  app.get("/api/bilibili/search", async (req, res) => {
    const {
      q,
      query,
      keyword,
      type = "video",
      page = 1,
      pageSize = 20,
      qid,
      sort = 0,
      durationType = 0,
      locale = "id_ID"
    } = req.query;

    const searchKeyword = String(q || query || keyword || "").trim();
    if (!searchKeyword) {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter 'q' wajib diisi"
      });
    }

    try {
      const result = await searchBilibili(searchKeyword, {
        type: String(type).trim(),
        page: Number(page) || 1,
        pageSize: Number(pageSize) || 20,
        qid: qid ? String(qid).trim() : undefined,
        sort: Number(sort) || 0,
        durationType: Number(durationType) || 0,
        locale: String(locale || "id_ID").trim()
      });
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result
      });
    } catch (err) {
      return res.status(err.status || 500).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: err.message
      });
    }
  });

  app.get("/api/bilibili/suggest", async (req, res) => {
    const { q, query, keyword, locale = "id_ID" } = req.query;
    const searchKeyword = String(q || query || keyword || "").trim();

    if (!searchKeyword) {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter 'q' wajib diisi"
      });
    }

    try {
      const result = await suggestBilibili(
        searchKeyword,
        String(locale || "id_ID").trim()
      );
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result
      });
    } catch (err) {
      return res.status(err.status || 500).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: err.message
      });
    }
  });

  app.get("/api/bilibili/detail", async (req, res) => {
    const { aid, id, link, url, locale = "id_ID" } = req.query;
    const targetAid = extractAid(aid || id || link || url);
    const activeLocale = String(locale || "id_ID").trim();

    if (!targetAid) {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter 'aid' atau 'link' wajib diisi"
      });
    }

    try {
      const [info, subs] = await Promise.all([
        videoDetail(targetAid, activeLocale),
        getSubtitles(targetAid, activeLocale).catch(() => ({
          subtitles: [],
          videoSubtitles: []
        }))
      ]);

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result: {
          ...info,
          ...subs
        }
      });
    } catch (err) {
      return res.status(err.status || 500).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: err.message
      });
    }
  });

  app.get("/api/bilibili/download", async (req, res) => {
    const {
      aid,
      id,
      epId,
      epid,
      ep_id,
      cid,
      link,
      url,
      quality = 64,
      locale = "id_ID"
    } = req.query;

    const rawLink = String(link || url || "").trim();
    const targetAid = extractAid(aid || id || (rawLink.includes("/video/") ? rawLink : ""));
    const targetEpId = extractEpId(
      epId || epid || ep_id || (rawLink.includes("/play/") ? rawLink : "")
    );
    const activeLocale = String(locale || "id_ID").trim();

    if (!targetAid && !targetEpId) {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter 'aid', 'epId', atau 'link' wajib diisi"
      });
    }

    try {
      const stream = await getPlayurl(targetAid || null, {
        epId: targetEpId || undefined,
        cid: cid ? String(cid).trim() : undefined,
        quality: Number(quality) || 64,
        locale: activeLocale
      });

      const info = targetAid
        ? await videoDetail(targetAid, activeLocale).catch(() => null)
        : null;

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result: {
          ...(info
            ? {
                aid: info.aid,
                title: info.title,
                cover: info.cover,
                uploader: info.uploader
              }
            : {}),
          ...stream
        }
      });
    } catch (err) {
      return res.status(err.status || 500).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: err.message
      });
    }
  });

  app.get("/api/bilibili/comments", async (req, res) => {
    const {
      aid,
      id,
      link,
      url,
      page = 1,
      pageSize = 20,
      sort = "best",
      locale = "id_ID"
    } = req.query;

    const targetAid = extractAid(aid || id || link || url);
    if (!targetAid) {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter 'aid' atau 'link' wajib diisi"
      });
    }

    try {
      const result = await getComments(targetAid, {
        page: Number(page) || 1,
        pageSize: Number(pageSize) || 20,
        sort: String(sort || "best").trim(),
        locale: String(locale || "id_ID").trim()
      });
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result
      });
    } catch (err) {
      return res.status(err.status || 500).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: err.message
      });
    }
  });

  app.get("/api/bilibili/user", async (req, res) => {
    const { mid, uid, id, locale = "id_ID" } = req.query;
    const targetMid = String(mid || uid || id || "").trim();

    if (!targetMid) {
      return res.status(400).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: "Parameter 'mid' wajib diisi"
      });
    }

    try {
      const result = await getUser(targetMid, String(locale || "id_ID").trim());
      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result
      });
    } catch (err) {
      return res.status(err.status || 500).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: err.message
      });
    }
  });

  app.get("/api/bilibili/anime", async (req, res) => {
    const {
      mode = "trending",
      type,
      seasonId,
      seasonid,
      season_id,
      link,
      locale = "id_ID"
    } = req.query;

    const activeMode = String(type || mode || "trending")
      .trim()
      .toLowerCase();
    const activeLocale = String(locale || "id_ID").trim();
    const targetSeason = extractSeasonId(
      seasonId || seasonid || season_id || link
    );

    try {
      let result;
      if (activeMode === "trending") {
        result = await getTrendingOgv(activeLocale);
      } else if (activeMode === "top") {
        result = await getAnimeTop(activeLocale);
      } else if (activeMode === "timeline") {
        result = await getAnimeTimeline(activeLocale);
      } else if (activeMode === "season") {
        result = await getSeason(targetSeason, activeLocale);
      } else if (activeMode === "episodes") {
        result = await getEpisodes(targetSeason, activeLocale);
      } else {
        return res.status(400).json({
          status: false,
          creator: "Vanzz Ryuichi",
          error:
            "Parameter 'mode' harus salah satu dari: trending, top, timeline, season, episodes"
        });
      }

      return res.json({
        status: true,
        creator: "Vanzz Ryuichi",
        result
      });
    } catch (err) {
      return res.status(err.status || 500).json({
        status: false,
        creator: "Vanzz Ryuichi",
        error: err.message
      });
    }
  });
};


/**
Example:
/api/bilibili/search?q=naruto&type=video
/api/bilibili/suggest?q=naruto
/api/bilibili/detail?aid=4789673881371648
/api/bilibili/download?aid=4789673881371648&quality=64
/api/bilibili/comments?aid=4789673881371648&sort=recent
/api/bilibili/user?mid=1683310124
/api/bilibili/anime?mode=trending
*/