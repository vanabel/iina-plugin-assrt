import { looksChinese, matchesEpisode } from "./parse.ts";
import type { AssrtSub, ParsedMedia } from "./types.ts";

export interface RankedSub {
  sub: AssrtSub;
  score: number;
}

export function scoreSub(sub: AssrtSub, parsed: ParsedMedia): number {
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

export function rankSubs(subs: AssrtSub[], parsed: ParsedMedia): AssrtSub[] {
  return subs
    .map((sub) => ({ sub, score: scoreSub(sub, parsed) }))
    .sort((a, b) => b.score - a.score)
    .map((row) => row.sub);
}
