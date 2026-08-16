import { basenameNoExt, fileExt, fileUrlToPath, parentDir, sanitizeFilename } from "./parse.ts";
import { saveBesideVideoEnabled } from "./prefs.ts";
import type { SubtitleCandidate } from "./types.ts";

export function currentVideoPath(): string | null {
  return fileUrlToPath(iina.core.status.url || "");
}

export function subtitleLangTag(text: string): string {
  const blob = (text || "").toLowerCase();
  if (/cht|zh-hant|zh-tw|繁|big5|\btw\b/.test(blob)) return "cht";
  if (/chs|zh-hans|zh-cn|简|gb|\bcn\b/.test(blob)) return "chs";
  if (/[中]|chi|zho|\bzh\b/.test(blob)) return "zh";
  return "zh";
}

export function sidecarFilename(
  videoPath: string,
  originalName: string,
  langHint: string,
  index: number,
  total: number,
): string {
  const videoStem = sanitizeFilename(basenameNoExt(videoPath) || "video");
  const ext = fileExt(originalName) || "srt";
  const fromName = subtitleLangTag(originalName);
  const tag = fromName !== "zh" ? fromName : langHint || "zh";
  if (total <= 1 || fromName !== "zh") return videoStem + "." + tag + "." + ext;
  return videoStem + "." + String(index + 1).padStart(2, "0") + "." + ext;
}

export function uniqueSidecarPath(dir: string, name: string, taken: Set<string>): string {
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

function copyWithHandle(src: string, dest: string): boolean {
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

async function copyWithCp(src: string, dest: string): Promise<boolean> {
  const result = await iina.utils.exec("/bin/cp", ["-f", src, dest]);
  return result.status === 0 && iina.file.exists(dest);
}

async function copyFile(src: string, dest: string): Promise<boolean> {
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

export async function saveBesideVideo(
  paths: string[],
  candidate: SubtitleCandidate,
  originalNames: string[] = [],
): Promise<string[]> {
  if (!saveBesideVideoEnabled()) return paths;
  const videoPath = currentVideoPath();
  if (!videoPath) return paths;
  const dir = parentDir(videoPath);
  if (!dir) return paths;

  const langHint = subtitleLangTag(
    [candidate.lang, candidate.subtype, candidate.title, candidate.fileName].join(" "),
  );
  const saved: string[] = [];
  const taken = new Set<string>();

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
