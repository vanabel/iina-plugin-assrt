import { PLUGIN_ID } from "./constants.ts";
import { searchSubs } from "./api.ts";
import { downloadCandidate } from "./download.ts";
import { expandSubs } from "./expand.ts";
import { mediaFilenameFrom, parseFilename } from "./parse.ts";
import { usingPersonalToken } from "./prefs.ts";
import { AssrtError, type AssrtSub, type ParsedMedia, type SubtitleCandidate } from "./types.ts";

function currentFilename(): string {
  return mediaFilenameFrom(iina.core.status.url || "", iina.core.status.title || "");
}

function parsedFromPlayer(): ParsedMedia {
  const filename = currentFilename();
  if (!filename) {
    return {
      query: "",
      titleOnly: "",
      filename: "",
      season: null,
      episode: null,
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

async function searchWithFallback(parsed: ParsedMedia): Promise<AssrtSub[]> {
  const queries: { q: string; asFile: boolean }[] = [];
  if (parsed.query) queries.push({ q: parsed.query, asFile: false });
  if (parsed.titleOnly && parsed.titleOnly !== parsed.query) {
    queries.push({ q: parsed.titleOnly, asFile: false });
  }

  let lastError: unknown = null;
  for (const item of queries) {
    if (item.q.length < 3) continue;
    try {
      const subs = await searchSubs(item.q, item.asFile);
      if (subs.length > 0) return subs;
    } catch (error) {
      lastError = error;
      iina.console.log("ASSRT search fallback: " + error);
      if (
        error instanceof AssrtError &&
        (error.status === 20001 || error.status === 101 || error.status === 30900)
      ) {
        throw error;
      }
    }
  }
  if (lastError) throw lastError;
  return [];
}

async function resolveManualQuery(): Promise<ParsedMedia> {
  const parsed = parsedFromPlayer();
  if (parsed.query.length >= 3) return parsed;

  const input = iina.utils.prompt("搜索关键词至少 3 个字符（片名 / SxxExx）");
  const query = (input || "").trim();
  if (query.length < 3) {
    return parsed;
  }
  return {
    query,
    titleOnly: query,
    filename: parsed.filename,
    season: parsed.season,
    episode: parsed.episode,
  };
}

function describe(item: { data: SubtitleCandidate }): { name: string; left: string; right: string } {
  const data = item.data;
  const name = data.fileName || data.title || "字幕";
  const left = [data.lang, data.format].filter(Boolean).join(" · ") || " ";
  const rightParts: string[] = [];
  if (data.release) rightParts.push(data.release);
  if (data.vote) rightParts.push("评分 " + data.vote);
  if (data.fromArchive) rightParts.push("包内文件");
  if (data.archiveOnly) rightParts.push("压缩包");
  if (data.uploadTime) rightParts.push(data.uploadTime);
  return { name, left, right: rightParts.join(" · ") || " " };
}

export function registerAssrtProvider(): void {
  iina.subtitle.registerProvider(PLUGIN_ID, {
    search: async () => {
      try {
        const parsed = await resolveManualQuery();
        if (!parsed.query || parsed.query.length < 3) {
          iina.core.osd("Assrt: 关键词太短，已取消");
          return [];
        }
        iina.console.log(
          "ASSRT search token=" + (usingPersonalToken() ? "personal" : "shared"),
        );
        iina.core.osd("Assrt 搜索：" + parsed.query.slice(0, 40));
        let subs = await searchWithFallback(parsed);
        let items = expandSubs(subs, parsed);
        if (items.length === 0) {
          const input = iina.utils.prompt(
            "未找到字幕。可改用中文片名再搜（例如：放牛班的春天）",
          );
          const retry = (input || "").trim();
          if (retry.length >= 3 && retry !== parsed.query) {
            parsed.query = retry;
            parsed.titleOnly = retry;
            iina.core.osd("Assrt 搜索：" + retry.slice(0, 40));
            subs = await searchWithFallback(parsed);
            items = expandSubs(subs, parsed);
          }
        }
        if (items.length === 0) {
          iina.core.osd("Assrt: 未找到字幕（" + parsed.query.slice(0, 40) + "）");
          return [];
        }
        iina.core.osd("Assrt: 找到 " + items.length + " 条");
        return items.map((row) => iina.subtitle.item(row));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        iina.console.log("ASSRT search error: " + message);
        iina.core.osd("Assrt: " + message);
        return [];
      }
    },
    description: describe as never,
    download: async (item) => {
      try {
        iina.core.osd("Assrt 下载中…");
        const paths = await downloadCandidate(item.data as SubtitleCandidate);
        iina.core.osd("Assrt 下载完成");
        return paths;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        iina.console.log("ASSRT download error: " + message);
        iina.core.osd("Assrt 下载失败：" + message);
        return [];
      }
    },
  });
}

export { parsedFromPlayer, searchWithFallback };
