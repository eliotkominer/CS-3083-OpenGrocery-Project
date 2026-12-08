import assert from "node:assert/strict";
import { test } from "node:test";
import { sessionState, withFailure, withSuccess } from "../src/features/lists/customerActionState.js";

test("a failed list action is shown until a later success in the same session", () => {
  const session = sessionState(302);
  const failed = withFailure(session, session.scope, "List name is required");
  assert.deepEqual(failed.lastError, { kind: "error", text: "Your last action failed: List name is required" });
  assert.equal(withSuccess(failed, session.scope).lastError, null);
});

test("a delayed response from an earlier session never changes the current session", () => {
  const earlier = sessionState(302);
  const sameAccountAgain = sessionState(302);
  const otherAccount = sessionState(301);
  for (const current of [sameAccountAgain, otherAccount]) {
    assert.equal(withFailure(current, earlier.scope, "Late failure"), current);
    const failed = withFailure(current, current.scope, "Current failure");
    assert.equal(withSuccess(failed, earlier.scope), failed);
  }
});
