import assert from "node:assert/strict";
import { test } from "node:test";
import {
  matchesEpisode,
  mediaFilenameFrom,
  parseFilename,
  shouldSkipFilename,
} from "../src/parse.ts";

test("parses TV filenames into title plus SxxExx", () => {
  const parsed = parseFilename("Halt and Catch Fire - S01E01 - I O.mkv");
  assert.equal(parsed.query, "Halt and Catch Fire S01E01");
  assert.equal(parsed.season, 1);
  assert.equal(parsed.episode, 1);
});

test("strips quality tags from movie names and keeps the year", () => {
  const parsed = parseFilename("High.Fidelity.2000.1080p.BluRay.x265-RARBG.mp4");
  assert.equal(parsed.query, "High Fidelity 2000");
  assert.equal(parsed.episode, null);
});

test("parses 1x02 season-episode tags", () => {
  const parsed = parseFilename("The.Office.1x02.HDTV.mkv");
  assert.equal(parsed.season, 1);
  assert.equal(parsed.episode, 2);
});

test("parses Chinese episode markers", () => {
  const parsed = parseFilename("庆余年 第08集 1080p.mkv");
  assert.equal(parsed.episode, 8);
  assert.match(parsed.titleOnly, /庆余年/);
});

test("parses anime-style episode numbers", () => {
  const parsed = parseFilename("[Nekomoe kissaten] Spy x Family - 07 [WebRip 1080p].mkv");
  assert.equal(parsed.episode, 7);
  assert.match(parsed.query, /Spy x Family/);
});

test("skips disc image style numeric names", () => {
  assert.equal(shouldSkipFilename("00000"), true);
  assert.equal(shouldSkipFilename("12345"), true);
  assert.equal(shouldSkipFilename("Movie.2020"), false);
});

test("extracts a media filename from file URLs", () => {
  const name = mediaFilenameFrom(
    "file:///Users/me/Movies/Show%20Name.S02E10.mkv",
    "ignored",
  );
  assert.equal(name, "Show Name.S02E10.mkv");
});

test("matches episode files inside season packs", () => {
  assert.equal(matchesEpisode("Show.S01E02.chs.srt", 1, 2), true);
  assert.equal(matchesEpisode("Show.S01E03.chs.srt", 1, 2), false);
  assert.equal(matchesEpisode("第02集.srt", 1, 2), true);
  assert.equal(matchesEpisode("Show 1x02.srt", 1, 2), true);
});
