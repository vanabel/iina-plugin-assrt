import assert from "node:assert/strict";
import { test } from "node:test";
import { expandSub, expandSubs } from "../src/expand.ts";
import { parseFilename } from "../src/parse.ts";
import type { AssrtSub } from "../src/types.ts";

const parsed = parseFilename("Show.Name.S01E02.1080p.mkv");

test("expands archive file lists into selectable rows", () => {
  const sub: AssrtSub = {
    id: 1,
    native_name: "Show Name",
    subtype: "ass",
    lang: { desc: "简体" },
    filelist: [
      { f: "Show.Name.S01E01.ass" },
      { f: "Show.Name.S01E02.ass" },
      { f: "Show.Name.S01E03.ass" },
    ],
  };
  const rows = expandSub(sub, parsed);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].fileName, "Show.Name.S01E02.ass");
  assert.equal(rows[0].fromArchive, true);
  assert.equal(rows[0].archiveOnly, false);
});

test("keeps a single archive-only row when no subtitle files are listed", () => {
  const sub: AssrtSub = {
    id: 2,
    native_name: "Old pack",
    filename: "season1.rar",
    filelist: [{ f: "season1.rar" }],
  };
  const rows = expandSub(sub, parsed);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].archiveOnly, true);
  assert.equal(rows[0].fileName, "season1.rar");
});

test("deduplicates expanded search hits", () => {
  const sub: AssrtSub = {
    id: 3,
    native_name: "Movie",
    filename: "movie.srt",
    filelist: [{ f: "movie.srt" }, { f: "movie.srt" }],
  };
  const rows = expandSubs([sub, sub], parseFilename("Movie.2020.mkv"));
  assert.equal(rows.length, 1);
});
