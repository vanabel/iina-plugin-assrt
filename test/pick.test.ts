import assert from "node:assert/strict";
import { test } from "node:test";
import { parseFilename } from "../src/parse.ts";
import { pickFiles } from "../src/pick.ts";
import type { AssrtSub, SubtitleCandidate } from "../src/types.ts";

function candidate(
  parsedName: string,
  extra: Partial<SubtitleCandidate> = {},
): SubtitleCandidate {
  return {
    id: 1,
    fileIndex: 0,
    fileName: "",
    title: "Show",
    lang: "简体",
    format: "ass",
    release: "",
    vote: 0,
    uploadTime: "",
    subtype: "ass",
    videoname: "",
    fromArchive: false,
    archiveOnly: false,
    parsed: parseFilename(parsedName),
    ...extra,
  };
}

test("auto mode picks the matching episode from a season pack", () => {
  const detail: AssrtSub = {
    id: 1,
    filelist: [
      { f: "Show.S01E01.ass", url: "http://file1.assrt.net/1.ass" },
      { f: "Show.S01E02.ass", url: "http://file1.assrt.net/2.ass" },
    ],
  };
  const files = pickFiles(detail, candidate("Show.S01E02.mkv"));
  assert.equal(files.length, 1);
  assert.equal(files[0].f, "Show.S01E02.ass");
});

test("manual mode downloads the selected archive member by name", () => {
  const detail: AssrtSub = {
    id: 1,
    filelist: [
      { f: "Show.S01E01.ass", url: "http://file1.assrt.net/1.ass" },
      { f: "Show.S01E02.ass", url: "http://file1.assrt.net/2.ass" },
    ],
  };
  const files = pickFiles(
    detail,
    candidate("Show.S01E01.mkv", { fileName: "Show.S01E02.ass", fileIndex: 1 }),
  );
  assert.equal(files[0].f, "Show.S01E02.ass");
});

test("falls back to the detail url when the pack has no file list", () => {
  const detail: AssrtSub = {
    id: 1,
    filename: "movie.srt",
    url: "http://file1.assrt.net/movie.srt",
  };
  const files = pickFiles(detail, candidate("movie.2020.mkv"));
  assert.equal(files.length, 1);
  assert.equal(files[0].url, "http://file1.assrt.net/movie.srt");
});
