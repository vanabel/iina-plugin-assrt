import assert from "node:assert/strict";
import { test } from "node:test";
import { parseFilename } from "../src/parse.ts";
import { rankSubs } from "../src/ranking.ts";
import type { AssrtSub } from "../src/types.ts";

test("ranks Chinese text subs with file lists above English archives", () => {
  const parsed = parseFilename("Show.S01E01.mkv");
  const englishArchive: AssrtSub = {
    id: 1,
    native_name: "English",
    subtype: "rar",
    lang: { desc: "英语", langlist: { langeng: true } },
    vote_score: 90,
    upload_time: "2014-01-01",
  };
  const chinese: AssrtSub = {
    id: 2,
    native_name: "Show S01E01",
    videoname: "Show.S01E01",
    subtype: "ass",
    lang: { desc: "简体", langlist: { langchs: true } },
    vote_score: 10,
    upload_time: "2024-01-01",
    filelist: [{ f: "Show.S01E01.ass" }],
  };
  const ranked = rankSubs([englishArchive, chinese], parsed);
  assert.equal(ranked[0].id, 2);
});
