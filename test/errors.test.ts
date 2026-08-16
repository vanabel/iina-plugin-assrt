import assert from "node:assert/strict";
import { test } from "node:test";
import { errorForStatus, messageForStatus } from "../src/errors.ts";

test("maps Assrt quota errors to a retryable message", () => {
  const error = errorForStatus(30900);
  assert.equal(error.retryable, true);
  assert.match(error.message, /配额/);
});

test("keeps unknown codes readable", () => {
  assert.equal(messageForStatus(12345, "custom"), "custom");
  assert.equal(messageForStatus(12345), "错误码 12345");
});
