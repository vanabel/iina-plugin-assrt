import {
  MAX_RETRIES,
  MAX_RESULTS_PER_PAGE,
  RATE_LIMIT_COOLDOWN_MS,
  RATE_LIMIT_RETRY_MS,
  RATE_LIMIT_STATUS,
  RETRY_BASE_MS,
  SEARCH_CACHE_MS,
  USER_AGENT,
} from "./constants.ts";
import { errorForStatus } from "./errors.ts";
import { getApiBases, getToken, maxPages, noMuxerEnabled } from "./prefs.ts";
import { rewriteFileUrl } from "./rewrite.ts";
import { AssrtError, type AssrtSub } from "./types.ts";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function headers(extra?: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = {
    "User-Agent": USER_AGENT,
    Accept: "application/json, text/plain, */*",
    Authorization: "Bearer " + getToken(),
  };
  if (extra) {
    for (const key of Object.keys(extra)) result[key] = extra[key];
  }
  return result;
}

function buildUrl(base: string, path: string, params: Record<string, string>): string {
  const qs = Object.keys(params)
    .map((key) => key + "=" + encodeURIComponent(params[key]))
    .join("&");
  return `${base.replace(/\/+$/, "")}${path}?${qs}`;
}

function parseBody(res: { data?: unknown; text?: string }): Record<string, unknown> {
  if (res.data && typeof res.data === "object") {
    return res.data as Record<string, unknown>;
  }
  const text = res.text || (typeof res.data === "string" ? res.data : "");
  if (!text) throw new AssrtError("ASSRT 无有效响应", 90000);
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch (_error) {
    throw new AssrtError("ASSRT 返回无法解析", 90000);
  }
}

function httpStatus(error: unknown): number | null {
  if (!error || typeof error !== "object") return null;
  const record = error as { statusCode?: number; status?: number };
  if (typeof record.statusCode === "number") return record.statusCode;
  if (typeof record.status === "number") return record.status;
  return null;
}

function isRetryableHttp(status: number | null): boolean {
  return status === 429 || (status != null && status >= 500);
}

let cooldownUntil = 0;

function assertNotCoolingDown(): void {
  const wait = cooldownUntil - Date.now();
  if (wait <= 0) return;
  const seconds = Math.max(1, Math.ceil(wait / 1000));
  throw new AssrtError(
    "配额超限（新账号约 5 次/分钟，请等 " + seconds + " 秒再搜）",
    RATE_LIMIT_STATUS,
    true,
  );
}

function markRateLimited(): void {
  cooldownUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS;
}

async function getOnce(
  base: string,
  path: string,
  params: Record<string, string>,
): Promise<Record<string, unknown>> {
  assertNotCoolingDown();
  const token = getToken();
  const url = buildUrl(base, path, { token, ...params });
  const res = await iina.http.get(url, {
    params: {},
    headers: headers(),
    data: {},
  });
  if (typeof res.statusCode === "number" && res.statusCode >= 400) {
    throw new AssrtError(
      "assrt HTTP " + res.statusCode,
      res.statusCode,
      isRetryableHttp(res.statusCode),
    );
  }
  return parseBody(res);
}

async function getWithRetry(
  path: string,
  params: Record<string, string>,
): Promise<Record<string, unknown>> {
  const bases = getApiBases();
  let lastError: unknown = new AssrtError("ASSRT 请求失败");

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

        const retryable =
          (error instanceof AssrtError && error.retryable) ||
          isRetryableHttp(status);

        if (retryable && attempt < MAX_RETRIES) {
          const wait = RETRY_BASE_MS * (attempt + 1);
          iina.console.log(
            `ASSRT ${path} failed (${status || error}); retry ${attempt + 1} in ${wait}ms`,
          );
          await sleep(wait);
          continue;
        }

        if (
          hostIndex < bases.length - 1 &&
          status !== 20001 &&
          status !== 101 &&
          status !== RATE_LIMIT_STATUS
        ) {
          iina.console.log(`ASSRT switching API host after error: ${status || error}`);
          break;
        }

        if (error instanceof AssrtError) throw error;
        throw new AssrtError(
          status ? "assrt HTTP " + status : String(error),
          status,
          isRetryableHttp(status),
        );
      }
    }
  }

  throw lastError instanceof Error ? lastError : new AssrtError(String(lastError));
}

async function apiGet(path: string, params: Record<string, string>): Promise<Record<string, unknown>> {
  const body = await getWithRetry(path, params);
  const status = typeof body.status === "number" ? body.status : 90000;
  if (status === RATE_LIMIT_STATUS) markRateLimited();
  if (status !== 0) {
    throw errorForStatus(status, typeof body.errmsg === "string" ? body.errmsg : undefined);
  }
  return body;
}

const searchCache = new Map<string, { at: number; subs: AssrtSub[] }>();
const inflight = new Map<string, Promise<AssrtSub[]>>();

function searchKey(query: string, asFile: boolean): string {
  return (asFile ? "f:" : "q:") + query;
}

async function searchSubsUncached(query: string, asFile: boolean): Promise<AssrtSub[]> {
  const pages = maxPages();
  const items: AssrtSub[] = [];
  const seen = new Set<number>();

  for (let page = 0; page < pages; page++) {
    const params: Record<string, string> = {
      q: query,
      cnt: String(MAX_RESULTS_PER_PAGE),
      pos: String(page * MAX_RESULTS_PER_PAGE),
      filelist: "1",
    };
    if (asFile) params.is_file = "1";
    if (noMuxerEnabled()) params.no_muxer = "1";

    iina.console.log(`ASSRT search page=${page} q=${query}`);
    const body = await apiGet("/v1/sub/search", params);
    const sub = (body.sub || {}) as { subs?: AssrtSub[] | Record<string, unknown> };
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

export async function searchSubs(
  query: string,
  asFile: boolean,
): Promise<AssrtSub[]> {
  const key = searchKey(query, asFile);
  const cached = searchCache.get(key);
  if (cached && Date.now() - cached.at < SEARCH_CACHE_MS) {
    iina.console.log("ASSRT search cache hit q=" + query);
    return cached.subs;
  }

  const pending = inflight.get(key);
  if (pending) return pending;

  const work = searchSubsUncached(query, asFile)
    .then((subs) => {
      searchCache.set(key, { at: Date.now(), subs });
      return subs;
    })
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, work);
  return work;
}

export async function fetchDetail(id: number): Promise<AssrtSub> {
  const body = await apiGet("/v1/sub/detail", { id: String(id) });
  const sub = (body.sub || {}) as { subs?: AssrtSub[] };
  const detail = Array.isArray(sub.subs) ? sub.subs[0] : undefined;
  if (!detail) throw new AssrtError("字幕详情为空", 20900);
  return detail;
}

function downloadOptions(extraHeaders?: Record<string, string>) {
  return {
    method: "GET",
    headers: headers(extraHeaders),
    params: {},
    data: {},
  };
}

export async function downloadToTemp(
  url: string,
  dest: string,
): Promise<string> {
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
        downloadOptions(),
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
