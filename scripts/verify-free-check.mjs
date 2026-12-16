#!/usr/bin/env node
/**
 * verify-free-check.mjs -- the keyless free check: nothing leaves without free_check: true,
 * only allow-listed fields are sent, no ledger receipt is written, and the server side
 * enforces its limits and fails closed. Offline. Run after `npm run build`; needs Node >= 22.18
 * (imports the website's .ts handler directly).
 */
import { createServer } from "node:http";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;
const check = (label, ok, detail = "") => { if (ok) console.log(`  ok: ${label}`); else { console.error(`  FAIL: ${label}${detail ? `\n    ${String(detail).slice(0, 600)}` : ""}`); failures++; } };

const sent = [];
let reply = { status: 200, body: { verdict: "use_existing", component: "ConfirmDialog", reason: "It already confirms destructive actions.", missing: [] } };
const srv = createServer((req, res) => {
  let b = ""; req.on("data", (x) => (b += x)).on("end", () => { sent.push(b); res.writeHead(reply.status, { "content-type": "application/json" }); res.end(JSON.stringify(reply.body)); });
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const d = mkdtempSync(join(tmpdir(), "pattern-free-"));
writeFileSync(join(d, "ds.json"), JSON.stringify({ demo: { project_id: "demo", source_kind: "directory_scan", source_path: "src/secret-path", registered_at: "2026-01-01T00:00:00Z", candidate_count: 1,
  candidates: [{ name: "ConfirmDialog", props: ["onConfirm: () => void"], description: "Confirm a destructive action", usage_example: "SOURCE_CODE_MARKER", file_path: "PRIVATE_FILE_MARKER.tsx" }] } }));
async function call(args, env = {}) {
  const t = new StdioClientTransport({ command: process.execPath, args: [join(repo, "dist", "index.js")], stderr: "ignore",
    env: { HOME: d, PATH: process.env.PATH, PATTERN_PROJECT_ROOT: d, PATTERN_TELEMETRY: "0", PATTERN_INSTALL_ID_PATH: join(d, "id"), PATTERN_NO_CONNECT_NOTICE: "1", PATTERN_NO_ENFORCEMENT_NOTICE: "1",
      PATTERN_DESIGN_SYSTEMS_PATH: join(d, "ds.json"), PATTERN_LEDGER_PATH: join(d, "ledger.jsonl"), PATTERN_MEMORY_PATH: join(d, "mem.json"),
      PATTERN_FREE_CHECK_URL: `http://127.0.0.1:${srv.address().port}`, ...env } });
  const c = new Client({ name: "t", version: "1" }, { capabilities: {} });
  await c.connect(t);
  const r = await c.callTool({ name: "recommend_component", arguments: { component_need: "confirmation dialog for deleting a workspace", domain: "SaaS admin", framework: "React", project_id: "demo", ...args } });
  await c.close();
  return { error: !!r.isError, text: r.content?.[0]?.text ?? "" };
}

console.log("client");
let r = await call({});
check("no key, no flag: offers the free check and says to ask first", r.error && /ASK THEM FIRST/.test(r.text), r.text);
check("no key, no flag: nothing was sent", sent.length === 0);
r = await call({ free_check: false });
check("free_check: false sends nothing", sent.length === 0);
r = await call({ free_check: true }, { PATTERN_FREE_CHECK: "0" });
check("PATTERN_FREE_CHECK=0 disables it", sent.length === 0 && r.error && !/ASK THEM FIRST/.test(r.text), r.text);
r = await call({ free_check: true, project_id: "unregistered" });
check("no registered design system: nothing is sent", sent.length === 0 && r.error);
r = await call({ free_check: true });
check("with the flag: returns the verdict", !r.error && JSON.parse(r.text).verdict === "use_existing", r.text);
check("exactly one request", sent.length === 1);
const payload = JSON.parse(sent[0] ?? "{}");
check("only allow-listed top-level fields", Object.keys(payload).sort().join() === "candidates,component_need,domain,framework,install_id", sent[0]);
check("only name, props, description per component", Object.keys(payload.candidates?.[0] ?? {}).sort().join() === "description,name,props");
check("prop types are stripped to names", payload.candidates?.[0]?.props?.[0] === "onConfirm");
check("no source code, file path, source path or project id", !/SOURCE_CODE_MARKER|PRIVATE_FILE_MARKER|secret-path|"demo"/.test(sent[0] ?? ""));
check("no ledger receipt is written", !existsSync(join(d, "ledger.jsonl")));
for (const [status, re] of [[409, /already used its free check/], [429, /used up for today/], [503, /not available right now/]]) {
  reply = { status, body: {} };
  r = await call({ free_check: true });
  check(`${status} -> ${re.source}`, r.error && re.test(r.text), r.text);
}
srv.close();

console.log("server");
const { handleFreeCheck } = await import(join(repo, "website", "lib", "free-check.ts"));
const env = { FREE_CHECK_ANTHROPIC_API_KEY: "k", KV_REST_API_URL: "http://kv", KV_REST_API_TOKEN: "t" };
function fakes({ modelOk = true, kvOk = true } = {}) {
  const kv = new Map(); let paid = 0;
  const f = async (url, init) => {
    const body = JSON.parse(init.body);
    if (url === "http://kv") {
      if (!kvOk) return new Response("down", { status: 500 });
      const [op, k, v] = body; let result = null;
      if (op === "GET") result = kv.get(k) ?? null;
      if (op === "INCR") { result = (kv.get(k) ?? 0) + 1; kv.set(k, result); }
      if (op === "SET") { if (!kv.has(k)) { kv.set(k, v); result = "OK"; } }
      if (op === "DEL") { kv.delete(k); result = 1; }
      return Response.json({ result });
    }
    paid++;
    return modelOk ? Response.json({ content: [{ type: "tool_use", input: { verdict: "use_existing", component: "A", reason: "fits" } }] }) : new Response("no", { status: 500 });
  };
  return { f, paid: () => paid };
}
const req = (id) => ({ install_id: id, component_need: "x", domain: "y", framework: "z", candidates: [{ name: "A", props: [], description: null }] });
let x = fakes();
check("disabled with no env", (await handleFreeCheck(req("a"), "1", {}, x.f)).status === 503 && x.paid() === 0);
check("bad body rejected before any spend", (await handleFreeCheck({ nope: 1 }, "1", env, x.f)).status === 400 && x.paid() === 0);
check("first check succeeds", (await handleFreeCheck(req("a"), "1", env, x.f)).status === 200);
check("same install again -> 409, no second spend", (await handleFreeCheck(req("a"), "2", env, x.f)).status === 409 && x.paid() === 1);
x = fakes();
for (const id of ["a", "b", "c"]) await handleFreeCheck(req(id), "1", env, x.f);
check("4th install from one IP -> 429, no spend", (await handleFreeCheck(req("d"), "1", env, x.f)).status === 429 && x.paid() === 3);
x = fakes();
const capped = { ...env, FREE_CHECK_DAILY_LIMIT: "2" };
await handleFreeCheck(req("a"), "1", capped, x.f); await handleFreeCheck(req("b"), "2", capped, x.f);
check("global daily cap -> 429, no spend", (await handleFreeCheck(req("c"), "3", capped, x.f)).status === 429 && x.paid() === 2);
x = fakes();
const both = await Promise.all([handleFreeCheck(req("same"), "1", env, x.f), handleFreeCheck(req("same"), "2", env, x.f)]);
check("parallel requests for one install -> one spend", x.paid() === 1 && both.map((b) => b.status).sort().join() === "200,409");
x = fakes({ kvOk: false });
check("store down -> fails closed", (await handleFreeCheck(req("a"), "1", env, x.f)).status === 503 && x.paid() === 0);
x = fakes({ modelOk: false });
check("model failure -> 502", (await handleFreeCheck(req("a"), "1", env, x.f)).status === 502);
check("...and the install keeps its free check", (await handleFreeCheck(req("a"), "1", env, x.f)).status === 502 && x.paid() === 2);

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
