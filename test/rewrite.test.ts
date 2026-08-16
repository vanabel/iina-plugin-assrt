import assert from "node:assert/strict";
import { test } from "node:test";
import { forceHttp, rewriteFileUrl } from "../src/rewrite.ts";

test("rewrites fileN.assrt.net downloads onto api.assrt.net", () => {
  const result = rewriteFileUrl("http://file1.assrt.net/download/foo.srt");
  assert.equal(result.rewritten, true);
  assert.equal(result.url, "http://api.assrt.net/download/foo.srt");
  assert.equal(result.headers.Host, "file1.assrt.net");
});

test("percent-encodes non-ASCII download paths", () => {
  const result = rewriteFileUrl("https://file3.assrt.net/字幕/第01集.srt");
  assert.equal(result.rewritten, true);
  assert.equal(result.url.indexOf("http://api.assrt.net/") === 0, true);
  assert.match(result.url, /%/);
  assert.equal(result.headers.Host, "file3.assrt.net");
});

test("keeps already encoded paths", () => {
  const result = rewriteFileUrl("http://file2.assrt.net/%E4%B8%AD%E6%96%87.srt");
  assert.equal(result.url, "http://api.assrt.net/%E4%B8%AD%E6%96%87.srt");
});

test("forces HTTP on api hosts to avoid HTTP/3 500s", () => {
  assert.equal(forceHttp("https://api.assrt.net/v1/sub/search"), "http://api.assrt.net/v1/sub/search");
  const result = rewriteFileUrl("https://api.assrt.net/v1/sub/detail");
  assert.equal(result.rewritten, false);
  assert.equal(result.url, "http://api.assrt.net/v1/sub/detail");
});
