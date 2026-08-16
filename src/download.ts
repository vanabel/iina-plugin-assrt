import { SYNCABLE_EXTS } from "./constants.ts";
import { downloadToTemp, fetchDetail } from "./api.ts";
import { fileExt, sanitizeFilename } from "./parse.ts";
import { pickFiles } from "./pick.ts";
import { alassPath, autosyncEnabled } from "./prefs.ts";
import { currentVideoPath, saveBesideVideo } from "./save.ts";
import { AssrtError, type SubtitleCandidate } from "./types.ts";

async function alassSync(videoPath: string, subPath: string): Promise<string | null> {
  const ext = fileExt(subPath);
  if (SYNCABLE_EXTS.indexOf(ext) < 0) return null;
  const outPath = subPath.replace(/\.[^.]+$/, ".synced." + ext);
  const customPath = alassPath();
  const script =
    'export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"; ' +
    'ALASS="${4:-$(command -v alass-cli || true)}"; ' +
    '[ -x "$ALASS" ] || exit 86; ' +
    'exec "$ALASS" "$1" "$2" "$3"';
  try {
    const result = await iina.utils.exec("/bin/sh", [
      "-c",
      script,
      "_",
      videoPath,
      subPath,
      outPath,
      customPath,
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

export async function downloadCandidate(
  candidate: SubtitleCandidate,
  silent = false,
): Promise<string[]> {
  const detail = await fetchDetail(candidate.id);
  const files = pickFiles(detail, candidate);

  if (files.length === 0) {
    if (!silent) {
      iina.core.osd("Assrt: 该条目是压缩包，且没有可直接下载的字幕文件");
    }
    throw new AssrtError("压缩包无可直接下载的字幕文件", 20900);
  }

  const names: string[] = [];
  const paths: string[] = [];
  for (let index = 0; index < files.length; index++) {
    const file = files[index];
    if (!file.url) continue;
    const dest =
      "@tmp/assrt-" +
      candidate.id +
      "-" +
      Date.now() +
      "-" +
      index +
      "-" +
      sanitizeFilename(file.f);
    iina.console.log("ASSRT download " + file.f);
    const saved = await downloadToTemp(file.url, dest);
    paths.push(iina.utils.resolvePath(saved));
    names.push(file.f);
  }

  if (paths.length === 0) {
    throw new AssrtError("下载失败：没有有效地址", 90001);
  }

  const videoPath = currentVideoPath();
  if (autosyncEnabled() && videoPath) {
    if (!silent) iina.core.osd("Assrt: 正在用 alass 对轴…");
    for (let index = 0; index < paths.length; index++) {
      const synced = await alassSync(videoPath, paths[index]);
      if (synced) paths[index] = synced;
    }
  }

  const saved = await saveBesideVideo(paths, candidate, names);
  const beside = saved.some((path, index) => path !== paths[index]);
  if (beside && !silent) iina.core.osd("Assrt: 字幕已保存到影片目录");
  return saved;
}
