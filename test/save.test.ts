import assert from "node:assert/strict";
import { test } from "node:test";
import { fileUrlToPath, parentDir } from "../src/parse.ts";
import { sidecarFilename, subtitleLangTag, uniqueSidecarPath } from "../src/save.ts";

test("converts file URLs to local paths", () => {
  assert.equal(
    fileUrlToPath("file:///Users/me/Movies/Show%20Name.mkv"),
    "/Users/me/Movies/Show Name.mkv",
  );
  assert.equal(
    fileUrlToPath("file://localhost/Volumes/Data/film.mkv"),
    "/Volumes/Data/film.mkv",
  );
  assert.equal(fileUrlToPath("https://example.com/a.mkv"), null);
});

test("parentDir keeps the video folder", () => {
  assert.equal(parentDir("/Users/me/Movies/a.mkv"), "/Users/me/Movies");
});

test("picks chs/cht tags from subtitle names", () => {
  assert.equal(subtitleLangTag("简体"), "chs");
  assert.equal(subtitleLangTag("繁體中文"), "cht");
  assert.equal(subtitleLangTag("Chinese"), "zh");
});

test("names a single sidecar after the video", () => {
  const name = sidecarFilename(
    "/Movies/Les.Choristes.2004.mkv",
    "放牛班的春天.ass",
    "chs",
    0,
    1,
  );
  assert.equal(name, "Les.Choristes.2004.chs.ass");
});

test("uses language tags from archive file names", () => {
  const name = sidecarFilename(
    "/Movies/Show.S01E02.mkv",
    "Show.S01E02.简体.srt",
    "zh",
    0,
    2,
  );
  assert.equal(name, "Show.S01E02.chs.srt");
});

test("disambiguates colliding sidecar names in one download", () => {
  const taken = new Set<string>(["/Movies/Show.chs.srt"]);
  assert.equal(uniqueSidecarPath("/Movies", "Show.chs.srt", taken), "/Movies/Show.chs.2.srt");
});
