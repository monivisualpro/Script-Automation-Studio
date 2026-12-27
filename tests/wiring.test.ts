import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

/**
 * server.ts and agentRoutes.ts are only connected through the `deps` object, which the other tests fake.
 * This guard fails when a dependency is required by the routes but not passed by server.ts (or the other way round),
 * the kind of mistake that crashes the app at start-up.
 */
test("every dependency the agent routes require is passed by server.ts, and every used dep is declared", () => {
  const routes = fs.readFileSync("server/agentRoutes.ts", "utf8");
  const server = fs.readFileSync("server.ts", "utf8");

  const iface = /export interface AgentRouteDeps \{([\s\S]*?)\n\}/.exec(routes);
  assert.ok(iface, "AgentRouteDeps interface found");
  const declared = [...iface![1].matchAll(/^\s{2}([A-Za-z0-9_]+)\??:/gm)].map((m) => m[1]);
  const required = [...iface![1].matchAll(/^\s{2}([A-Za-z0-9_]+):/gm)].map((m) => m[1]);

  const call = /registerAgentRoutes\(app, \{([\s\S]*?)\n\}\);/.exec(server);
  assert.ok(call, "registerAgentRoutes(app, {...}) call found");
  const provided = [...call![1].matchAll(/^\s{2}([A-Za-z0-9_]+)\s*[:,]/gm)].map((m) => m[1]);

  for (const key of required) assert.ok(provided.includes(key), `server.ts must pass "${key}" to registerAgentRoutes`);
  const used = new Set([...routes.matchAll(/\bdeps\.([A-Za-z0-9_]+)/g)].map((m) => m[1]));
  for (const key of used) assert.ok(declared.includes(key), `agentRoutes.ts uses deps.${key} but AgentRouteDeps does not declare it`);
});

test("no route is registered with an undefined handler name left over from a removed helper", () => {
  const server = fs.readFileSync("server.ts", "utf8");
  for (const removed of ["writeRateLimiter", "aiBurstLimiter", "apiRateLimiter"]) {
    assert.ok(!server.includes(removed), `${removed} was removed but is still referenced in server.ts`);
  }
});
