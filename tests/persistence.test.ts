import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

test("critical persistence does not rely on timers", () => {
  const src = readFileSync("src/lib/pg-sync.ts", "utf8");
  assert.equal(src.includes("setInterval("), false);
  assert.match(src, /durableMutation/);
  assert.match(src, /await flushToPostgres\(\)/);
});

test("every API mutation route is wrapped in durableMutation", () => {
  const routes = walk("src/app/api").filter((f) => f.endsWith("route.ts"));
  assert.ok(routes.length > 20);
  for (const f of routes) {
    const src = readFileSync(f, "utf8");
    if (/async function (POST|PATCH|PUT|DELETE)_handler/.test(src)) {
      assert.match(src, /durableMutation/, f);
    }
  }
});
