import { MAX_DOWNLOAD_FILES } from "./constants.ts";
import { isSubtitleFile, matchesEpisode } from "./parse.ts";
import type { AssrtFile, AssrtSub, SubtitleCandidate } from "./types.ts";

export function usableDownloadFiles(files: AssrtFile[] | undefined): AssrtFile[] {
  return (files || []).filter((file) => isSubtitleFile(file.f || "") && Boolean(file.url));
}

export function pickFiles(detail: AssrtSub, candidate: SubtitleCandidate): AssrtFile[] {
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

  if (
    candidate.fileName &&
    candidate.fileIndex >= 0 &&
    candidate.fileIndex < files.length &&
    !candidate.archiveOnly
  ) {
    return [files[candidate.fileIndex]];
  }

  const parsed = candidate.parsed;
  if (parsed.episode != null) {
    const matched = files.filter((file) =>
      matchesEpisode(file.f, parsed.season, parsed.episode as number),
    );
    if (matched.length > 0) return matched.slice(0, MAX_DOWNLOAD_FILES);
  }

  return files.slice(0, MAX_DOWNLOAD_FILES);
}
