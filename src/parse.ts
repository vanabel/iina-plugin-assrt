import { QUALITY_TAG, SUB_EXTS } from "./constants.ts";
import type { ParsedMedia } from "./types.ts";

export function fileExt(name: string): string {
  const match = /\.([a-zA-Z0-9]{2,5})$/.exec(name || "");
  return match ? match[1].toLowerCase() : "";
}

export function isSubtitleFile(name: string): boolean {
  return SUB_EXTS.indexOf(fileExt(name)) >= 0;
}

export function fileUrlToPath(url: string): string | null {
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

export function parentDir(path: string): string {
  const slash = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  return slash >= 0 ? path.slice(0, slash) : "";
}

export function basenameNoExt(pathOrUrl: string): string {
  if (!pathOrUrl) return "";
  const fromFile = fileUrlToPath(pathOrUrl);
  let value = fromFile || pathOrUrl.split(/[?#]/)[0];
  const slash = Math.max(value.lastIndexOf("/"), value.lastIndexOf("\\"));
  const name = slash >= 0 ? value.slice(slash + 1) : value;
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

export function mediaFilenameFrom(url: string, title = ""): string {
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

export function shouldSkipFilename(name: string): boolean {
  if (!name) return true;
  const lower = name.toLowerCase();
  if (/^\d{5,}$/.test(name)) return true;
  if (lower === "00000" || lower.indexOf("00000") === 0) return true;
  return false;
}

export function sanitizeFilename(name: string): string {
  return name.replace(/[\/\\?%*:|"<>]/g, "_");
}

export function cleanTitle(value: string): string {
  return value
    .replace(/[._\[\]()]+/g, " ")
    .replace(/\s*-\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function seasonEpisodeTag(season: number, episode: number): string {
  return (
    "S" +
    String(season).padStart(2, "0") +
    "E" +
    String(episode).padStart(2, "0")
  );
}

/**
 * Turn a media filename into a search query plus optional season/episode.
 */
export function parseFilename(filename: string): ParsedMedia {
  const noExt = filename.replace(/\.[^.]+$/, "");
  const se = /[Ss](\d{1,2})[\s._-]*[Ee](\d{1,3})/.exec(noExt);
  if (se) {
    const title = cleanTitle(noExt.slice(0, se.index));
    const season = parseInt(se[1], 10);
    const episode = parseInt(se[2], 10);
    return {
      query: (title + " " + seasonEpisodeTag(season, episode)).trim(),
      titleOnly: title,
      filename,
      season,
      episode,
    };
  }

  const nx = /(?:^|[^\d])(\d{1,2})x(\d{1,3})(?:[^\d]|$)/i.exec(noExt);
  if (nx) {
    const title = cleanTitle(noExt.slice(0, nx.index));
    const season = parseInt(nx[1], 10);
    const episode = parseInt(nx[2], 10);
    return {
      query: (title + " " + seasonEpisodeTag(season, episode)).trim(),
      titleOnly: title,
      filename,
      season,
      episode,
    };
  }

  const chineseEp = /第\s*(\d{1,3})\s*[集话話]/.exec(noExt);
  if (chineseEp) {
    const title = cleanTitle(noExt.slice(0, chineseEp.index));
    const episode = parseInt(chineseEp[1], 10);
    return {
      query: (title + " " + String(episode).padStart(2, "0")).trim(),
      titleOnly: title,
      filename,
      season: null,
      episode,
    };
  }

  const animeEp = /\s-\s(\d{1,3})\s*[\[(]/.exec(noExt);
  if (animeEp) {
    const title = cleanTitle(noExt.slice(0, animeEp.index));
    const episode = parseInt(animeEp[1], 10);
    return {
      query: (title + " " + String(episode).padStart(2, "0")).trim(),
      titleOnly: title,
      filename,
      season: null,
      episode,
    };
  }

  const cut = noExt.search(QUALITY_TAG);
  const title = cleanTitle(cut > 0 ? noExt.slice(0, cut) : noExt);
  return {
    query: title,
    titleOnly: title,
    filename,
    season: null,
    episode: null,
  };
}

export function matchesEpisode(
  name: string,
  season: number | null,
  episode: number,
): boolean {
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
    "i",
  );
  const dashed = new RegExp("(?:^|[\\s._-])0*" + padded + "(?:[\\s._\\[(-]|$)");
  return loose.test(name) || dashed.test(name);
}

export function formatLang(lang: { desc?: string; langlist?: Record<string, unknown> } | undefined): string {
  if (!lang) return "";
  const desc = typeof lang.desc === "string" ? lang.desc.trim() : "";
  if (desc) return desc;

  const list = lang.langlist || {};
  const parts: string[] = [];
  if (list.langdou) parts.push("双语");
  if (list.langchs || list.langchn || list.langchi) parts.push("简");
  if (list.langcht) parts.push("繁");
  if (list.langeng) parts.push("英");
  if (list.langjap) parts.push("日");
  if (list.langkor) parts.push("韩");
  return parts.join(" ");
}

export function looksChinese(lang: { desc?: string; langlist?: Record<string, unknown> } | undefined): boolean {
  if (!lang) return false;
  const list = lang.langlist || {};
  if (list.langchs || list.langcht || list.langdou || list.langchn || list.langchi) {
    return true;
  }
  return /[简繁中双]/.test(lang.desc || "");
}
