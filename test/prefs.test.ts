import assert from "node:assert/strict";
import { test } from "node:test";
import { IINA_PUBLIC_ASSRT_TOKEN } from "../src/constants.ts";
import { resolveToken } from "../src/prefs.ts";

test("falls back to IINA's public Assrt token when the user token is empty", () => {
  assert.equal(resolveToken(""), IINA_PUBLIC_ASSRT_TOKEN);
  assert.equal(resolveToken("  "), IINA_PUBLIC_ASSRT_TOKEN);
});

test("keeps a 32-character personal token", () => {
  const token = "A".repeat(32);
  assert.equal(resolveToken(token), token);
});
