import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeProps, hasAnalyticsConsent } from "../src/lib/analytics";
test("analytics strips PII and requires consent", () => {
  assert.deepEqual(sanitizeProps({ item_id: "x", phone: "010", budget: 5, karat: 21 }), { item_id: "x", karat: 21 });
  assert.equal(hasAnalyticsConsent({ getItem: () => null }), false);
  assert.equal(hasAnalyticsConsent({ getItem: () => "granted" }), true);
});
