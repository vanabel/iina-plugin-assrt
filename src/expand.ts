import { MAX_EXPAND_FILES } from "./constants.ts";
import {
  fileExt,
  formatLang,
  isSubtitleFile,
  matchesEpisode,
} from "./parse.ts";
import type { AssrtFile, AssrtSub, ParsedMedia, SubtitleCandidate } from "./types.ts";

function extFromName(name: string, fallback: string): string {
  const ext = fileExt(name);
  if (ext) return ext;
  const wrapped = /\(([a-zA-Z0-9]+)\)/.exec(fallback || "");
  if (wrapped) return wrapped[1].toLowerCase();
  return (fallback || "srt").slice(0, 12).toLowerCase();
}

function usableFiles(files: AssrtFile[] | undefined): AssrtFile[] {
  if (!files || files.length === 0) return [];
  return files.filter((file) => isSubtitleFile(file.f || ""));
}

function filterByEpisode(files: AssrtFile[], parsed: ParsedMedia): AssrtFile[] {
  if (parsed.episode == null) return files;
  const matched = files.filter((file) =>
    matchesEpisode(file.f, parsed.season, parsed.episode as number),
  );
  return matched.length > 0 ? matched : files;
}

function baseCandidate(sub: AssrtSub, parsed: ParsedMedia): Omit<
  SubtitleCandidate,
  "fileIndex" | "fileName" | "format" | "fromArchive" | "archiveOnly"
> {
  return {
    id: sub.id,
    title: sub.native_name || sub.videoname || String(sub.id),
    lang: formatLang(sub.lang),
    release: sub.release_site || "",
    vote: typeof sub.vote_score === "number" ? sub.vote_score : 0,
    uploadTime: sub.upload_time || "",
    subtype: sub.subtype || "",
    videoname: sub.videoname || "",
    parsed,
  };
}

/**
 * Expand an Assrt search hit into one row per downloadable file.
 * Season packs keep only the current episode when that can be inferred.
 */
export function expandSub(sub: AssrtSub, parsed: ParsedMedia): SubtitleCandidate[] {
  const base = baseCandidate(sub, parsed);
  const files = filterByEpisode(usableFiles(sub.filelist), parsed).slice(
    0,
    MAX_EXPAND_FILES,
  );

  if (files.length > 0) {
    return files.map((file, index) => ({
      ...base,
      fileIndex: index,
      fileName: file.f,
      format: extFromName(file.f, sub.subtype || ""),
      fromArchive: (sub.filelist || []).length > 1,
      archiveOnly: false,
    }));
  }

  const fallbackName =
    sub.filename || sub.videoname || sub.native_name || `assrt-${sub.id}`;
  const archiveOnly = !isSubtitleFile(fallbackName) && !sub.url;

  return [
    {
      ...base,
      fileIndex: 0,
      fileName: fallbackName,
      format: extFromName(fallbackName, sub.subtype || ""),
      fromArchive: Boolean(sub.filelist && sub.filelist.length > 0) || archiveOnly,
      archiveOnly,
    },
  ];
}

export function expandSubs(subs: AssrtSub[], parsed: ParsedMedia): SubtitleCandidate[] {
  const items: SubtitleCandidate[] = [];
  const seen = new Set<string>();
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
