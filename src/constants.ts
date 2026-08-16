export const PLUGIN_ID = "assrt";
export const PLUGIN_VERSION = "1.0.0";
export const USER_AGENT = `iina-plugin-assrt/${PLUGIN_VERSION}`;

/**
 * Same public token IINA ships for unregistered Assrt users.
 * Personal tokens from assrt.net are preferred; this is only a fallback.
 */
export const IINA_PUBLIC_ASSRT_TOKEN = "5IzWrb2J099vmA96ECQXwdRSe9xdoBUv";

/** Prefer HTTP: HTTPS advertises Alt-Svc h3, and assrt's HTTP/3 backend returns 500. */
export const DEFAULT_API_HOSTS = [
  "http://api.assrt.net",
  "http://api.makedie.me",
];

export const SUB_EXTS = ["srt", "ass", "ssa", "sub", "vtt", "sup"];
export const SYNCABLE_EXTS = ["srt", "ass", "ssa", "sub"];

export const MAX_RESULTS_PER_PAGE = 15;
export const MAX_EXPAND_FILES = 20;
export const MAX_AUTO_CANDIDATES = 2;
export const MAX_DOWNLOAD_FILES = 5;

export const RATE_LIMIT_STATUS = 30900;
export const MAX_RETRIES = 2;
export const RETRY_BASE_MS = 1500;
export const RATE_LIMIT_COOLDOWN_MS = 60000;
export const RATE_LIMIT_RETRY_MS = 12000;
export const SEARCH_CACHE_MS = 180000;

export const QUALITY_TAG =
  /\b(2160p|1080p|720p|480p|4k|bluray|blu-ray|webrip|web-dl|webdl|hdtv|dvdrip|remastered|x264|x265|h264|h265|hevc|hdr|web)\b/i;
