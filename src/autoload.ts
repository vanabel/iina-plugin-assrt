import { MAX_AUTO_CANDIDATES } from "./constants.ts";
import { downloadCandidate } from "./download.ts";
import { autoloadEnabled, getToken } from "./prefs.ts";
import { parsedFromPlayer, searchWithFallback } from "./provider.ts";
import { rankSubs } from "./ranking.ts";
import { currentVideoPath } from "./save.ts";
import { parentDir } from "./parse.ts";

function hasChineseSubtitle(): boolean {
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

function isLocalFile(): boolean {
  const url = iina.core.status.url || "";
  if (iina.core.status.isNetworkResource) return false;
  return url.indexOf("file://") === 0;
}

let lastAutoUrl: string | null = null;
let autoRunning = false;

export async function autoLoadSubtitle(): Promise<void> {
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
            parsed,
          },
          true,
        );
        if (paths.length > 0) {
          lastAutoUrl = url;
          for (let p = 0; p < paths.length; p++) {
            iina.core.subtitle.loadTrack(paths[p]);
          }
          const videoDir = parentDir(currentVideoPath() || "");
          const saved = Boolean(videoDir && paths[0].indexOf(videoDir + "/") === 0);
          iina.core.osd(saved ? "Assrt: 已加载并保存字幕" : "Assrt: 已自动加载字幕");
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

export function registerAutoload(): void {
  iina.event.on("mpv.file-loaded", () => {
    setTimeout(() => {
      void autoLoadSubtitle();
    }, 1200);
  });
}
