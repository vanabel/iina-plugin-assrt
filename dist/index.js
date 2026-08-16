"use strict";
(() => {
  // src/constants.ts
  var PLUGIN_ID = "assrt";
  var PLUGIN_VERSION = "1.0.0";
  var USER_AGENT = `iina-plugin-assrt/${PLUGIN_VERSION}`;
  var IINA_PUBLIC_ASSRT_TOKEN = "5IzWrb2J099vmA96ECQXwdRSe9xdoBUv";
  var DEFAULT_API_HOSTS = [
    "http://api.assrt.net",
    "http://api.makedie.me"
  ];
  var SUB_EXTS = ["srt", "ass", "ssa", "sub", "vtt", "sup"];
  var SYNCABLE_EXTS = ["srt", "ass", "ssa", "sub"];
  var MAX_RESULTS_PER_PAGE = 15;
  var MAX_EXPAND_FILES = 20;
  var MAX_AUTO_CANDIDATES = 2;
  var MAX_DOWNLOAD_FILES = 5;
  var RATE_LIMIT_STATUS = 30900;
  var MAX_RETRIES = 2;
  var RETRY_BASE_MS = 1500;
  var RATE_LIMIT_COOLDOWN_MS = 6e4;
  var RATE_LIMIT_RETRY_MS = 12e3;
  var SEARCH_CACHE_MS = 18e4;
  var QUALITY_TAG = /\b(2160p|1080p|720p|480p|4k|bluray|blu-ray|webrip|web-dl|webdl|hdtv|dvdrip|remastered|x264|x265|h264|h265|hevc|hdr|web)\b/i;

  // src/types.ts
  var AssrtError = class extends Error {
    constructor(message, status = null, retryable = false) {
      super(message);
      this.name = "AssrtError";
      this.status = status;
      this.retryable = retryable;
    }
  };

  // src/errors.ts
  var STATUS_MESSAGES = {
    1: "\u7528\u6237\u4E0D\u5B58\u5728",
    101: "\u5173\u952E\u8BCD\u592A\u77ED\uFF08\u9700\u5927\u4E8E 3 \u4E2A\u5B57\u7B26\uFF09",
    2e4: "\u8BF7\u6C42\u7F3A\u5C11\u53C2\u6570",
    20001: "Token \u65E0\u6548\uFF0C\u8BF7\u5728\u63D2\u4EF6\u8BBE\u7F6E\u4E2D\u91CD\u65B0\u586B\u5199",
    20400: "API \u7EC8\u7ED3\u70B9\u4E0D\u5B58\u5728",
    20900: "\u5B57\u5E55\u4E0D\u5B58\u5728",
    3e4: "\u670D\u52A1\u5668\u9519\u8BEF",
    30001: "\u6570\u636E\u5E93\u4E0D\u53EF\u7528",
    30002: "\u641C\u7D22\u5F15\u64CE\u4E0D\u53EF\u7528",
    30300: "API \u6682\u65F6\u4E0D\u53EF\u7528",
    [RATE_LIMIT_STATUS]: "\u914D\u989D\u8D85\u9650\uFF08\u65B0\u8D26\u53F7\u7EA6 5 \u6B21/\u5206\u949F\uFF0C\u8BF7\u7B49\u4E00\u5206\u949F\u518D\u641C\uFF09"
  };
  var RETRYABLE_STATUS = /* @__PURE__ */ new Set([
    3e4,
    30001,
    30002,
    30300,
    RATE_LIMIT_STATUS
  ]);
  function messageForStatus(status, errmsg) {
    return STATUS_MESSAGES[status] || errmsg || `\u9519\u8BEF\u7801 ${status}`;
  }
  function errorForStatus(status, errmsg) {
    return new AssrtError(
      messageForStatus(status, errmsg),
      status,
      RETRYABLE_STATUS.has(status)
    );
  }

  // src/prefs.ts
  function resolveToken(userToken) {
    const trimmed = (userToken || "").trim();
    if (/^[A-Za-z0-9]{32}$/.test(trimmed)) return trimmed;
    return IINA_PUBLIC_ASSRT_TOKEN;
  }
  function asString(value) {
    return typeof value === "string" ? value.trim() : "";
  }
  function asBool(value, fallback) {
    if (value === false || value === "false" || value === 0) return false;
    if (value === true || value === "true" || value === 1) return true;
    return fallback;
  }
  function asInt(value, fallback, min, max) {
    const parsed = typeof value === "number" ? value : parseInt(String(value || ""), 10);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(max, Math.max(min, parsed));
  }
  function getToken() {
    return resolveToken(asString(iina.preferences.get("token")));
  }
  function usingPersonalToken() {
    return /^[A-Za-z0-9]{32}$/.test(asString(iina.preferences.get("token")));
  }
  function getApiBases() {
    const custom = asString(iina.preferences.get("api_base")).replace(/\/+$/, "");
    if (custom) return [custom.replace(/^https:\/\//i, "http://")];
    return DEFAULT_API_HOSTS.slice();
  }
  function autoloadEnabled() {
    return asBool(iina.preferences.get("autoload"), true);
  }
  function saveBesideVideoEnabled() {
    return asBool(iina.preferences.get("save_beside_video"), true);
  }
  function autosyncEnabled() {
    return asBool(iina.preferences.get("autosync"), false);
  }
  function alassPath() {
    return asString(iina.preferences.get("alass_path"));
  }
  function noMuxerEnabled() {
    return asBool(iina.preferences.get("no_muxer"), true);
  }
  function maxPages() {
    return asInt(iina.preferences.get("max_pages"), 1, 1, 5);
  }

  // src/rewrite.ts
  var FILE_HOST = /^file\d*\.assrt\.net$/i;
  function forceHttp(url) {
    return url.replace(/^https:\/\//i, "http://");
  }
  function rewriteFileUrl(url) {
    const match = /^https?:\/\/([^/]+)(\/.*)?$/i.exec(url);
    if (!match) {
      return { url: forceHttp(url), headers: {}, rewritten: false };
    }
    const host = match[1];
    let path = match[2] || "/";
    if (!/%[0-9A-Fa-f]{2}/.test(path)) {
      path = encodeURI(path);
    }
    if (FILE_HOST.test(host)) {
      return {
        url: "http://api.assrt.net" + path,
        headers: { Host: host },
        rewritten: true
      };
    }
    return { url: forceHttp(url), headers: {}, rewritten: false };
  }

  // src/api.ts
  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
  function headers(extra) {
    const result = {
      "User-Agent": USER_AGENT,
      Accept: "application/json, text/plain, */*",
      Authorization: "Bearer " + getToken()
    };
    if (extra) {
      for (const key of Object.keys(extra)) result[key] = extra[key];
    }
    return result;
  }
  function buildUrl(base, path, params) {
    const qs = Object.keys(params).map((key) => key + "=" + encodeURIComponent(params[key])).join("&");
    return `${base.replace(/\/+$/, "")}${path}?${qs}`;
  }
  function parseBody(res) {
    if (res.data && typeof res.data === "object") {
      return res.data;
    }
    const text = res.text || (typeof res.data === "string" ? res.data : "");
    if (!text) throw new AssrtError("ASSRT \u65E0\u6709\u6548\u54CD\u5E94", 9e4);
    try {
      return JSON.parse(text);
    } catch (_error) {
      throw new AssrtError("ASSRT \u8FD4\u56DE\u65E0\u6CD5\u89E3\u6790", 9e4);
    }
  }
  function httpStatus(error) {
    if (!error || typeof error !== "object") return null;
    const record = error;
    if (typeof record.statusCode === "number") return record.statusCode;
    if (typeof record.status === "number") return record.status;
    return null;
  }
  function isRetryableHttp(status) {
    return status === 429 || status != null && status >= 500;
  }
  var cooldownUntil = 0;
  function assertNotCoolingDown() {
    const wait = cooldownUntil - Date.now();
    if (wait <= 0) return;
    const seconds = Math.max(1, Math.ceil(wait / 1e3));
    throw new AssrtError(
      "\u914D\u989D\u8D85\u9650\uFF08\u65B0\u8D26\u53F7\u7EA6 5 \u6B21/\u5206\u949F\uFF0C\u8BF7\u7B49 " + seconds + " \u79D2\u518D\u641C\uFF09",
      RATE_LIMIT_STATUS,
      true
    );
  }
  function markRateLimited() {
    cooldownUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS;
  }
  async function getOnce(base, path, params) {
    assertNotCoolingDown();
    const token = getToken();
    const url = buildUrl(base, path, { token, ...params });
    const res = await iina.http.get(url, {
      params: {},
      headers: headers(),
      data: {}
    });
    if (typeof res.statusCode === "number" && res.statusCode >= 400) {
      throw new AssrtError(
        "assrt HTTP " + res.statusCode,
        res.statusCode,
        isRetryableHttp(res.statusCode)
      );
    }
    return parseBody(res);
  }
  async function getWithRetry(path, params) {
    const bases = getApiBases();
    let lastError = new AssrtError("ASSRT \u8BF7\u6C42\u5931\u8D25");
    for (let hostIndex = 0; hostIndex < bases.length; hostIndex++) {
      const base = bases[hostIndex];
      for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        try {
          return await getOnce(base, path, params);
        } catch (error) {
          lastError = error;
          const status = error instanceof AssrtError ? error.status : httpStatus(error);
          if (status === RATE_LIMIT_STATUS) {
            if (attempt === 0) {
              iina.console.log("ASSRT 30900; wait " + RATE_LIMIT_RETRY_MS + "ms then retry once");
              await sleep(RATE_LIMIT_RETRY_MS);
              continue;
            }
            markRateLimited();
            if (error instanceof AssrtError) throw error;
            throw errorForStatus(RATE_LIMIT_STATUS);
          }
          const retryable = error instanceof AssrtError && error.retryable || isRetryableHttp(status);
          if (retryable && attempt < MAX_RETRIES) {
            const wait = RETRY_BASE_MS * (attempt + 1);
            iina.console.log(
              `ASSRT ${path} failed (${status || error}); retry ${attempt + 1} in ${wait}ms`
            );
            await sleep(wait);
            continue;
          }
          if (hostIndex < bases.length - 1 && status !== 20001 && status !== 101 && status !== RATE_LIMIT_STATUS) {
            iina.console.log(`ASSRT switching API host after error: ${status || error}`);
            break;
          }
          if (error instanceof AssrtError) throw error;
          throw new AssrtError(
            status ? "assrt HTTP " + status : String(error),
            status,
            isRetryableHttp(status)
          );
        }
      }
    }
    throw lastError instanceof Error ? lastError : new AssrtError(String(lastError));
  }
  async function apiGet(path, params) {
    const body = await getWithRetry(path, params);
    const status = typeof body.status === "number" ? body.status : 9e4;
    if (status === RATE_LIMIT_STATUS) markRateLimited();
    if (status !== 0) {
      throw errorForStatus(status, typeof body.errmsg === "string" ? body.errmsg : void 0);
    }
    return body;
  }
  var searchCache = /* @__PURE__ */ new Map();
  var inflight = /* @__PURE__ */ new Map();
  function searchKey(query, asFile) {
    return (asFile ? "f:" : "q:") + query;
  }
  async function searchSubsUncached(query, asFile) {
    const pages = maxPages();
    const items = [];
    const seen = /* @__PURE__ */ new Set();
    for (let page = 0; page < pages; page++) {
      const params = {
        q: query,
        cnt: String(MAX_RESULTS_PER_PAGE),
        pos: String(page * MAX_RESULTS_PER_PAGE),
        filelist: "1"
      };
      if (asFile) params.is_file = "1";
      if (noMuxerEnabled()) params.no_muxer = "1";
      iina.console.log(`ASSRT search page=${page} q=${query}`);
      const body = await apiGet("/v1/sub/search", params);
      const sub = body.sub || {};
      const subs = Array.isArray(sub.subs) ? sub.subs : [];
      if (subs.length === 0) break;
      for (const row of subs) {
        if (!row || typeof row.id !== "number" || seen.has(row.id)) continue;
        seen.add(row.id);
        items.push(row);
      }
      if (subs.length < MAX_RESULTS_PER_PAGE) break;
    }
    return items;
  }
  async function searchSubs(query, asFile) {
    const key = searchKey(query, asFile);
    const cached = searchCache.get(key);
    if (cached && Date.now() - cached.at < SEARCH_CACHE_MS) {
      iina.console.log("ASSRT search cache hit q=" + query);
      return cached.subs;
    }
    const pending = inflight.get(key);
    if (pending) return pending;
    const work = searchSubsUncached(query, asFile).then((subs) => {
      searchCache.set(key, { at: Date.now(), subs });
      return subs;
    }).finally(() => {
      inflight.delete(key);
    });
    inflight.set(key, work);
    return work;
  }
  async function fetchDetail(id) {
    const body = await apiGet("/v1/sub/detail", { id: String(id) });
    const sub = body.sub || {};
    const detail = Array.isArray(sub.subs) ? sub.subs[0] : void 0;
    if (!detail) throw new AssrtError("\u5B57\u5E55\u8BE6\u60C5\u4E3A\u7A7A", 20900);
    return detail;
  }
  function downloadOptions(extraHeaders) {
    return {
      method: "GET",
      headers: headers(extraHeaders),
      params: {},
      data: {}
    };
  }
  async function downloadToTemp(url, dest) {
    const rewritten = rewriteFileUrl(url);
    try {
      await iina.http.download(rewritten.url, dest, downloadOptions(rewritten.headers));
      return dest;
    } catch (error) {
      iina.console.log("ASSRT download rewrite failed: " + error);
      try {
        await iina.http.download(
          url.replace(/^https:\/\//i, "http://"),
          dest,
          downloadOptions()
        );
        return dest;
      } catch (fallbackError) {
        if (rewritten.rewritten) {
          await iina.http.download(rewritten.url, dest, downloadOptions());
          return dest;
        }
        throw fallbackError;
      }
    }
  }

  // src/parse.ts
  function fileExt(name) {
    const match = /\.([a-zA-Z0-9]{2,5})$/.exec(name || "");
    return match ? match[1].toLowerCase() : "";
  }
  function isSubtitleFile(name) {
    return SUB_EXTS.indexOf(fileExt(name)) >= 0;
  }
  function fileUrlToPath(url) {
    if (!url) return null;
    const trimmed = url.trim();
    if (trimmed.indexOf("file:") !== 0) return null;
    let value = trimmed.replace(/^file:\/\/localhost/i, "file://");
    try {
      value = decodeURIComponent(value.replace(/^file:\/\//, ""));
    } catch (_error) {
      value = value.replace(/^file:\/\//, "");
    }
    value = value.split(/[?#]/)[0];
    if (!value) return null;
    if (value.charAt(0) !== "/" && !/^[A-Za-z]:[\\/]/.test(value)) {
      value = "/" + value;
    }
    return value;
  }
  function parentDir(path) {
    const slash = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
    return slash >= 0 ? path.slice(0, slash) : "";
  }
  function basenameNoExt(pathOrUrl) {
    if (!pathOrUrl) return "";
    const fromFile = fileUrlToPath(pathOrUrl);
    let value = fromFile || pathOrUrl.split(/[?#]/)[0];
    const slash = Math.max(value.lastIndexOf("/"), value.lastIndexOf("\\"));
    const name = slash >= 0 ? value.slice(slash + 1) : value;
    const dot = name.lastIndexOf(".");
    return dot > 0 ? name.slice(0, dot) : name;
  }
  function mediaFilenameFrom(url, title = "") {
    let path = url || "";
    try {
      if (path.indexOf("file://") === 0) {
        path = decodeURIComponent(path.replace(/^file:\/\//, ""));
      }
    } catch (_error) {
      path = (url || "").replace(/^file:\/\//, "");
    }
    path = path.split(/[?#]/)[0];
    const slash = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
    const name = slash >= 0 ? path.slice(slash + 1) : path;
    if (name && !shouldSkipFilename(basenameNoExt(name))) return name;
    return title || name;
  }
  function shouldSkipFilename(name) {
    if (!name) return true;
    const lower = name.toLowerCase();
    if (/^\d{5,}$/.test(name)) return true;
    if (lower === "00000" || lower.indexOf("00000") === 0) return true;
    return false;
  }
  function sanitizeFilename(name) {
    return name.replace(/[\/\\?%*:|"<>]/g, "_");
  }
  function cleanTitle(value) {
    return value.replace(/[._\[\]()]+/g, " ").replace(/\s*-\s*$/, "").replace(/\s+/g, " ").trim();
  }
  function seasonEpisodeTag(season, episode) {
    return "S" + String(season).padStart(2, "0") + "E" + String(episode).padStart(2, "0");
  }
  function parseFilename(filename) {
    const noExt = filename.replace(/\.[^.]+$/, "");
    const se = /[Ss](\d{1,2})[\s._-]*[Ee](\d{1,3})/.exec(noExt);
    if (se) {
      const title2 = cleanTitle(noExt.slice(0, se.index));
      const season = parseInt(se[1], 10);
      const episode = parseInt(se[2], 10);
      return {
        query: (title2 + " " + seasonEpisodeTag(season, episode)).trim(),
        titleOnly: title2,
        filename,
        season,
        episode
      };
    }
    const nx = /(?:^|[^\d])(\d{1,2})x(\d{1,3})(?:[^\d]|$)/i.exec(noExt);
    if (nx) {
      const title2 = cleanTitle(noExt.slice(0, nx.index));
      const season = parseInt(nx[1], 10);
      const episode = parseInt(nx[2], 10);
      return {
        query: (title2 + " " + seasonEpisodeTag(season, episode)).trim(),
        titleOnly: title2,
        filename,
        season,
        episode
      };
    }
    const chineseEp = /第\s*(\d{1,3})\s*[集话話]/.exec(noExt);
    if (chineseEp) {
      const title2 = cleanTitle(noExt.slice(0, chineseEp.index));
      const episode = parseInt(chineseEp[1], 10);
      return {
        query: (title2 + " " + String(episode).padStart(2, "0")).trim(),
        titleOnly: title2,
        filename,
        season: null,
        episode
      };
    }
    const animeEp = /\s-\s(\d{1,3})\s*[\[(]/.exec(noExt);
    if (animeEp) {
      const title2 = cleanTitle(noExt.slice(0, animeEp.index));
      const episode = parseInt(animeEp[1], 10);
      return {
        query: (title2 + " " + String(episode).padStart(2, "0")).trim(),
        titleOnly: title2,
        filename,
        season: null,
        episode
      };
    }
    const cut = noExt.search(QUALITY_TAG);
    const title = cleanTitle(cut > 0 ? noExt.slice(0, cut) : noExt);
    return {
      query: title,
      titleOnly: title,
      filename,
      season: null,
      episode: null
    };
  }
  function matchesEpisode(name, season, episode) {
    const se = /[Ss](\d{1,2})[\s._-]*[Ee](\d{1,3})/.exec(name);
    if (se) {
      if (season != null && parseInt(se[1], 10) !== season) return false;
      return parseInt(se[2], 10) === episode;
    }
    const nx = /(?:^|[^\d])(\d{1,2})x(\d{1,3})(?:[^\d]|$)/i.exec(name);
    if (nx) {
      if (season != null && parseInt(nx[1], 10) !== season) return false;
      return parseInt(nx[2], 10) === episode;
    }
    const chineseEp = /第\s*0*(\d{1,3})\s*[集话話]/.exec(name);
    if (chineseEp) {
      return parseInt(chineseEp[1], 10) === episode;
    }
    if (season != null && season !== 1) return false;
    const padded = String(episode).padStart(2, "0");
    const loose = new RegExp(
      "(?:^|[^\\d])(?:E|EP)?0*" + episode + "(?:[^\\d]|$)",
      "i"
    );
    const dashed = new RegExp("(?:^|[\\s._-])0*" + padded + "(?:[\\s._\\[(-]|$)");
    return loose.test(name) || dashed.test(name);
  }
  function formatLang(lang) {
    if (!lang) return "";
    const desc = typeof lang.desc === "string" ? lang.desc.trim() : "";
    if (desc) return desc;
    const list = lang.langlist || {};
    const parts = [];
    if (list.langdou) parts.push("\u53CC\u8BED");
    if (list.langchs || list.langchn || list.langchi) parts.push("\u7B80");
    if (list.langcht) parts.push("\u7E41");
    if (list.langeng) parts.push("\u82F1");
    if (list.langjap) parts.push("\u65E5");
    if (list.langkor) parts.push("\u97E9");
    return parts.join(" ");
  }
  function looksChinese(lang) {
    if (!lang) return false;
    const list = lang.langlist || {};
    if (list.langchs || list.langcht || list.langdou || list.langchn || list.langchi) {
      return true;
    }
    return /[简繁中双]/.test(lang.desc || "");
  }

  // src/pick.ts
  function usableDownloadFiles(files) {
    return (files || []).filter((file) => isSubtitleFile(file.f || "") && Boolean(file.url));
  }
  function pickFiles(detail, candidate) {
    const files = usableDownloadFiles(detail.filelist);
    if (files.length === 0) {
      if (detail.url && isSubtitleFile(detail.filename || candidate.fileName)) {
        return [{ url: detail.url, f: detail.filename || candidate.fileName }];
      }
      return [];
    }
    if (candidate.fileName) {
      const byName = files.filter((file) => file.f === candidate.fileName);
      if (byName.length > 0) return byName.slice(0, 1);
    }
    if (candidate.fileName && candidate.fileIndex >= 0 && candidate.fileIndex < files.length && !candidate.archiveOnly) {
      return [files[candidate.fileIndex]];
    }
    const parsed = candidate.parsed;
    if (parsed.episode != null) {
      const matched = files.filter(
        (file) => matchesEpisode(file.f, parsed.season, parsed.episode)
      );
      if (matched.length > 0) return matched.slice(0, MAX_DOWNLOAD_FILES);
    }
    return files.slice(0, MAX_DOWNLOAD_FILES);
  }

  // src/save.ts
  function currentVideoPath() {
    return fileUrlToPath(iina.core.status.url || "");
  }
  function subtitleLangTag(text) {
    const blob = (text || "").toLowerCase();
    if (/cht|zh-hant|zh-tw|繁|big5|\btw\b/.test(blob)) return "cht";
    if (/chs|zh-hans|zh-cn|简|gb|\bcn\b/.test(blob)) return "chs";
    if (/[中]|chi|zho|\bzh\b/.test(blob)) return "zh";
    return "zh";
  }
  function sidecarFilename(videoPath, originalName, langHint, index, total) {
    const videoStem = sanitizeFilename(basenameNoExt(videoPath) || "video");
    const ext = fileExt(originalName) || "srt";
    const fromName = subtitleLangTag(originalName);
    const tag = fromName !== "zh" ? fromName : langHint || "zh";
    if (total <= 1 || fromName !== "zh") return videoStem + "." + tag + "." + ext;
    return videoStem + "." + String(index + 1).padStart(2, "0") + "." + ext;
  }
  function uniqueSidecarPath(dir, name, taken) {
    const join = dir + "/" + name;
    if (!taken.has(join)) return join;
    const dot = name.lastIndexOf(".");
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : "";
    for (let n = 2; n < 50; n++) {
      const candidate = dir + "/" + stem + "." + n + ext;
      if (!taken.has(candidate)) return candidate;
    }
    return dir + "/" + stem + "." + Date.now() + ext;
  }
  function copyWithHandle(src, dest) {
    const reader = iina.file.handle(src, "read");
    const data = reader.readToEnd();
    reader.close();
    if (!data || data.length === 0) return false;
    if (iina.file.exists(dest)) iina.file.delete(dest);
    const writer = iina.file.handle(dest, "write");
    writer.write(data);
    writer.close();
    return iina.file.exists(dest);
  }
  async function copyWithCp(src, dest) {
    const result = await iina.utils.exec("/bin/cp", ["-f", src, dest]);
    return result.status === 0 && iina.file.exists(dest);
  }
  async function copyFile(src, dest) {
    try {
      if (copyWithHandle(src, dest)) return true;
    } catch (error) {
      iina.console.log("ASSRT file.handle copy failed: " + error);
    }
    try {
      return await copyWithCp(src, dest);
    } catch (error) {
      iina.console.log("ASSRT cp failed: " + error);
      return false;
    }
  }
  async function saveBesideVideo(paths, candidate, originalNames = []) {
    if (!saveBesideVideoEnabled()) return paths;
    const videoPath = currentVideoPath();
    if (!videoPath) return paths;
    const dir = parentDir(videoPath);
    if (!dir) return paths;
    const langHint = subtitleLangTag(
      [candidate.lang, candidate.subtype, candidate.title, candidate.fileName].join(" ")
    );
    const saved = [];
    const taken = /* @__PURE__ */ new Set();
    for (let index = 0; index < paths.length; index++) {
      const src = paths[index];
      const originalName = originalNames[index] || candidate.fileName || src;
      const name = sidecarFilename(videoPath, originalName, langHint, index, paths.length);
      const dest = uniqueSidecarPath(dir, name, taken);
      taken.add(dest);
      const ok = await copyFile(src, dest);
      if (ok) {
        iina.console.log("ASSRT saved beside video: " + dest);
        saved.push(dest);
      } else {
        iina.console.log("ASSRT could not write " + dest + "; keep temp file");
        saved.push(src);
      }
    }
    return saved;
  }

  // src/download.ts
  async function alassSync(videoPath, subPath) {
    const ext = fileExt(subPath);
    if (SYNCABLE_EXTS.indexOf(ext) < 0) return null;
    const outPath = subPath.replace(/\.[^.]+$/, ".synced." + ext);
    const customPath = alassPath();
    const script = 'export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"; ALASS="${4:-$(command -v alass-cli || true)}"; [ -x "$ALASS" ] || exit 86; exec "$ALASS" "$1" "$2" "$3"';
    try {
      const result = await iina.utils.exec("/bin/sh", [
        "-c",
        script,
        "_",
        videoPath,
        subPath,
        outPath,
        customPath
      ]);
      if (result.status === 86) {
        iina.console.log("alass-cli not found; skip autosync");
        return null;
      }
      if (result.status !== 0) {
        iina.console.log("alass failed: " + (result.stderr || "").slice(0, 300));
        return null;
      }
      return outPath;
    } catch (error) {
      iina.console.log("alass exec error: " + error);
      return null;
    }
  }
  async function downloadCandidate(candidate, silent = false) {
    const detail = await fetchDetail(candidate.id);
    const files = pickFiles(detail, candidate);
    if (files.length === 0) {
      if (!silent) {
        iina.core.osd("Assrt: \u8BE5\u6761\u76EE\u662F\u538B\u7F29\u5305\uFF0C\u4E14\u6CA1\u6709\u53EF\u76F4\u63A5\u4E0B\u8F7D\u7684\u5B57\u5E55\u6587\u4EF6");
      }
      throw new AssrtError("\u538B\u7F29\u5305\u65E0\u53EF\u76F4\u63A5\u4E0B\u8F7D\u7684\u5B57\u5E55\u6587\u4EF6", 20900);
    }
    const names = [];
    const paths = [];
    for (let index = 0; index < files.length; index++) {
      const file = files[index];
      if (!file.url) continue;
      const dest = "@tmp/assrt-" + candidate.id + "-" + Date.now() + "-" + index + "-" + sanitizeFilename(file.f);
      iina.console.log("ASSRT download " + file.f);
      const saved2 = await downloadToTemp(file.url, dest);
      paths.push(iina.utils.resolvePath(saved2));
      names.push(file.f);
    }
    if (paths.length === 0) {
      throw new AssrtError("\u4E0B\u8F7D\u5931\u8D25\uFF1A\u6CA1\u6709\u6709\u6548\u5730\u5740", 90001);
    }
    const videoPath = currentVideoPath();
    if (autosyncEnabled() && videoPath) {
      if (!silent) iina.core.osd("Assrt: \u6B63\u5728\u7528 alass \u5BF9\u8F74\u2026");
      for (let index = 0; index < paths.length; index++) {
        const synced = await alassSync(videoPath, paths[index]);
        if (synced) paths[index] = synced;
      }
    }
    const saved = await saveBesideVideo(paths, candidate, names);
    const beside = saved.some((path, index) => path !== paths[index]);
    if (beside && !silent) iina.core.osd("Assrt: \u5B57\u5E55\u5DF2\u4FDD\u5B58\u5230\u5F71\u7247\u76EE\u5F55");
    return saved;
  }

  // src/expand.ts
  function extFromName(name, fallback) {
    const ext = fileExt(name);
    if (ext) return ext;
    const wrapped = /\(([a-zA-Z0-9]+)\)/.exec(fallback || "");
    if (wrapped) return wrapped[1].toLowerCase();
    return (fallback || "srt").slice(0, 12).toLowerCase();
  }
  function usableFiles(files) {
    if (!files || files.length === 0) return [];
    return files.filter((file) => isSubtitleFile(file.f || ""));
  }
  function filterByEpisode(files, parsed) {
    if (parsed.episode == null) return files;
    const matched = files.filter(
      (file) => matchesEpisode(file.f, parsed.season, parsed.episode)
    );
    return matched.length > 0 ? matched : files;
  }
  function baseCandidate(sub, parsed) {
    return {
      id: sub.id,
      title: sub.native_name || sub.videoname || String(sub.id),
      lang: formatLang(sub.lang),
      release: sub.release_site || "",
      vote: typeof sub.vote_score === "number" ? sub.vote_score : 0,
      uploadTime: sub.upload_time || "",
      subtype: sub.subtype || "",
      videoname: sub.videoname || "",
      parsed
    };
  }
  function expandSub(sub, parsed) {
    const base = baseCandidate(sub, parsed);
    const files = filterByEpisode(usableFiles(sub.filelist), parsed).slice(
      0,
      MAX_EXPAND_FILES
    );
    if (files.length > 0) {
      return files.map((file, index) => ({
        ...base,
        fileIndex: index,
        fileName: file.f,
        format: extFromName(file.f, sub.subtype || ""),
        fromArchive: (sub.filelist || []).length > 1,
        archiveOnly: false
      }));
    }
    const fallbackName = sub.filename || sub.videoname || sub.native_name || `assrt-${sub.id}`;
    const archiveOnly = !isSubtitleFile(fallbackName) && !sub.url;
    return [
      {
        ...base,
        fileIndex: 0,
        fileName: fallbackName,
        format: extFromName(fallbackName, sub.subtype || ""),
        fromArchive: Boolean(sub.filelist && sub.filelist.length > 0) || archiveOnly,
        archiveOnly
      }
    ];
  }
  function expandSubs(subs, parsed) {
    const items = [];
    const seen = /* @__PURE__ */ new Set();
    for (const sub of subs) {
      for (const row of expandSub(sub, parsed)) {
        const key = `${row.id}#${row.fileName}`;
        if (seen.has(key)) continue;
        seen.add(key);
        items.push(row);
      }
    }
    return items;
  }

  // src/provider.ts
  function currentFilename() {
    return mediaFilenameFrom(iina.core.status.url || "", iina.core.status.title || "");
  }
  function parsedFromPlayer() {
    const filename = currentFilename();
    if (!filename) {
      return {
        query: "",
        titleOnly: "",
        filename: "",
        season: null,
        episode: null
      };
    }
    const parsed = parseFilename(filename);
    const title = (iina.core.status.title || "").trim();
    if (!parsed.query && title.length >= 4) {
      parsed.query = title;
      parsed.titleOnly = title;
    }
    return parsed;
  }
  async function searchWithFallback(parsed) {
    const queries = [];
    if (parsed.query) queries.push({ q: parsed.query, asFile: false });
    if (parsed.titleOnly && parsed.titleOnly !== parsed.query) {
      queries.push({ q: parsed.titleOnly, asFile: false });
    }
    let lastError = null;
    for (const item of queries) {
      if (item.q.length < 3) continue;
      try {
        const subs = await searchSubs(item.q, item.asFile);
        if (subs.length > 0) return subs;
      } catch (error) {
        lastError = error;
        iina.console.log("ASSRT search fallback: " + error);
        if (error instanceof AssrtError && (error.status === 20001 || error.status === 101 || error.status === 30900)) {
          throw error;
        }
      }
    }
    if (lastError) throw lastError;
    return [];
  }
  async function resolveManualQuery() {
    const parsed = parsedFromPlayer();
    if (parsed.query.length >= 3) return parsed;
    const input = iina.utils.prompt("\u641C\u7D22\u5173\u952E\u8BCD\u81F3\u5C11 3 \u4E2A\u5B57\u7B26\uFF08\u7247\u540D / SxxExx\uFF09");
    const query = (input || "").trim();
    if (query.length < 3) {
      return parsed;
    }
    return {
      query,
      titleOnly: query,
      filename: parsed.filename,
      season: parsed.season,
      episode: parsed.episode
    };
  }
  function describe(item) {
    const data = item.data;
    const name = data.fileName || data.title || "\u5B57\u5E55";
    const left = [data.lang, data.format].filter(Boolean).join(" \xB7 ") || " ";
    const rightParts = [];
    if (data.release) rightParts.push(data.release);
    if (data.vote) rightParts.push("\u8BC4\u5206 " + data.vote);
    if (data.fromArchive) rightParts.push("\u5305\u5185\u6587\u4EF6");
    if (data.archiveOnly) rightParts.push("\u538B\u7F29\u5305");
    if (data.uploadTime) rightParts.push(data.uploadTime);
    return { name, left, right: rightParts.join(" \xB7 ") || " " };
  }
  function registerAssrtProvider() {
    iina.subtitle.registerProvider(PLUGIN_ID, {
      search: async () => {
        try {
          const parsed = await resolveManualQuery();
          if (!parsed.query || parsed.query.length < 3) {
            iina.core.osd("Assrt: \u5173\u952E\u8BCD\u592A\u77ED\uFF0C\u5DF2\u53D6\u6D88");
            return [];
          }
          iina.console.log(
            "ASSRT search token=" + (usingPersonalToken() ? "personal" : "shared")
          );
          iina.core.osd("Assrt \u641C\u7D22\uFF1A" + parsed.query.slice(0, 40));
          let subs = await searchWithFallback(parsed);
          let items = expandSubs(subs, parsed);
          if (items.length === 0) {
            const input = iina.utils.prompt(
              "\u672A\u627E\u5230\u5B57\u5E55\u3002\u53EF\u6539\u7528\u4E2D\u6587\u7247\u540D\u518D\u641C\uFF08\u4F8B\u5982\uFF1A\u653E\u725B\u73ED\u7684\u6625\u5929\uFF09"
            );
            const retry = (input || "").trim();
            if (retry.length >= 3 && retry !== parsed.query) {
              parsed.query = retry;
              parsed.titleOnly = retry;
              iina.core.osd("Assrt \u641C\u7D22\uFF1A" + retry.slice(0, 40));
              subs = await searchWithFallback(parsed);
              items = expandSubs(subs, parsed);
            }
          }
          if (items.length === 0) {
            iina.core.osd("Assrt: \u672A\u627E\u5230\u5B57\u5E55\uFF08" + parsed.query.slice(0, 40) + "\uFF09");
            return [];
          }
          iina.core.osd("Assrt: \u627E\u5230 " + items.length + " \u6761");
          return items.map((row) => iina.subtitle.item(row));
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          iina.console.log("ASSRT search error: " + message);
          iina.core.osd("Assrt: " + message);
          return [];
        }
      },
      description: describe,
      download: async (item) => {
        try {
          iina.core.osd("Assrt \u4E0B\u8F7D\u4E2D\u2026");
          const paths = await downloadCandidate(item.data);
          iina.core.osd("Assrt \u4E0B\u8F7D\u5B8C\u6210");
          return paths;
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          iina.console.log("ASSRT download error: " + message);
          iina.core.osd("Assrt \u4E0B\u8F7D\u5931\u8D25\uFF1A" + message);
          return [];
        }
      }
    });
  }

  // src/ranking.ts
  function scoreSub(sub, parsed) {
    let score = 0;
    if (looksChinese(sub.lang)) score += 100;
    if (/srt|ssa|ass/i.test(sub.subtype || "")) score += 20;
    score += Math.min(sub.vote_score || 0, 100) / 10;
    const year = parseInt((sub.upload_time || "").slice(0, 4), 10);
    if (year >= 2020) score += 10;
    if (parsed.episode != null) {
      const name = (sub.videoname || "") + " " + (sub.native_name || "");
      if (matchesEpisode(name, parsed.season, parsed.episode)) score += 30;
    }
    const files = sub.filelist || [];
    if (files.length > 0) score += 15;
    return score;
  }
  function rankSubs(subs, parsed) {
    return subs.map((sub) => ({ sub, score: scoreSub(sub, parsed) })).sort((a, b) => b.score - a.score).map((row) => row.sub);
  }

  // src/autoload.ts
  function hasChineseSubtitle() {
    const tracks = iina.core.subtitle.tracks || [];
    for (let index = 0; index < tracks.length; index++) {
      const track = tracks[index];
      const lang = (track.lang || "").toLowerCase();
      const title = track.title || track.formattedTitle || "";
      if (/^(chi|zho|zh)/.test(lang)) return true;
      if (/[简繁中]|chs|cht|chi|zh/i.test(title)) return true;
    }
    return false;
  }
  function isLocalFile() {
    const url = iina.core.status.url || "";
    if (iina.core.status.isNetworkResource) return false;
    return url.indexOf("file://") === 0;
  }
  var lastAutoUrl = null;
  var autoRunning = false;
  async function autoLoadSubtitle() {
    if (!autoloadEnabled()) return;
    if (!getToken()) return;
    if (!isLocalFile()) return;
    if (autoRunning) return;
    const url = iina.core.status.url;
    if (!url || url === lastAutoUrl) return;
    if (hasChineseSubtitle()) {
      lastAutoUrl = url;
      iina.console.log("ASSRT auto: Chinese subtitle already present");
      return;
    }
    const parsed = parsedFromPlayer();
    if (!parsed.query || parsed.query.length < 3) return;
    autoRunning = true;
    try {
      const subs = await searchWithFallback(parsed);
      if (subs.length === 0) {
        iina.console.log("ASSRT auto: no result for " + parsed.query);
        return;
      }
      const ranked = rankSubs(subs, parsed).slice(0, MAX_AUTO_CANDIDATES);
      for (let index = 0; index < ranked.length; index++) {
        const sub = ranked[index];
        iina.console.log("ASSRT auto: trying #" + sub.id);
        try {
          const paths = await downloadCandidate(
            {
              id: sub.id,
              fileIndex: 0,
              fileName: "",
              title: sub.native_name || "",
              lang: "",
              format: "",
              release: "",
              vote: 0,
              uploadTime: "",
              subtype: sub.subtype || "",
              videoname: sub.videoname || "",
              fromArchive: false,
              archiveOnly: false,
              parsed
            },
            true
          );
          if (paths.length > 0) {
            lastAutoUrl = url;
            for (let p = 0; p < paths.length; p++) {
              iina.core.subtitle.loadTrack(paths[p]);
            }
            const videoDir = parentDir(currentVideoPath() || "");
            const saved = Boolean(videoDir && paths[0].indexOf(videoDir + "/") === 0);
            iina.core.osd(saved ? "Assrt: \u5DF2\u52A0\u8F7D\u5E76\u4FDD\u5B58\u5B57\u5E55" : "Assrt: \u5DF2\u81EA\u52A8\u52A0\u8F7D\u5B57\u5E55");
            return;
          }
        } catch (error) {
          iina.console.log("ASSRT auto candidate failed: " + error);
        }
      }
      iina.console.log("ASSRT auto: no usable candidate");
    } catch (error) {
      iina.console.log("ASSRT auto error: " + error);
    } finally {
      autoRunning = false;
    }
  }
  function registerAutoload() {
    iina.event.on("mpv.file-loaded", () => {
      setTimeout(() => {
        void autoLoadSubtitle();
      }, 1200);
    });
  }

  // src/index.ts
  registerAssrtProvider();
  registerAutoload();
  iina.console.log("Assrt subtitle provider registered");
})();
