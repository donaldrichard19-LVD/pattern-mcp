// The guided steps of `npx pattern-mcp init` that sit around client
// connection (client-connect.ts): check the keys, register the user's design
// system, optionally turn on the enforcement gate, and say exactly what is
// and isn't ready at the end. Everything here is a small function with its
// network / registration / filesystem dependencies passed in, so it can be
// tested without a real client, key or Figma file.

import { existsSync, statSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { askLine, askSecret, confirm, promptText, type PromptOptions } from "./prompt.js";

export type WizardEnv = Record<string, string>;

/** What `init --design-system <path>` / `init --figma <link>` ask for, so one unattended command can finish setup. */
export interface InitFlags {
  designSystem?: string;
  figma?: string;
}

const ENV_KEYS = ["ANTHROPIC_API_KEY", "ANTHROPIC_WORKSPACE_ID", "FIGMA_ACCESS_TOKEN"] as const;

/** The keys already set in this shell, so a non-interactive run can write them into the client config. */
export function pickEnvKeys(src: NodeJS.ProcessEnv = process.env): WizardEnv {
  const out: WizardEnv = {};
  for (const k of ENV_KEYS) {
    const v = src[k]?.trim();
    if (v) out[k] = v;
  }
  return out;
}

export type RegisterRequest =
  | { kind: "figma"; fileKey: string; token: string; replace?: boolean; excludePages?: string[] }
  | { kind: "directory"; path: string; replace?: boolean; summarizeWith?: { apiKey: string; workspaceId?: string } }
  | { kind: "manifest"; path: string; replace?: boolean };

export interface RegisterResult {
  candidateCount: number;
  source: string;
  /** Present when capability summaries were written. */
  summaries?: { generated: number; costUsd: number };
  /** Present when summaries were attempted and failed; the registration itself is saved. */
  summaryError?: string;
}

export interface WizardDeps {
  projectId: string;
  /** Registers a design system for `projectId`; throws with the registrar's own message on failure. */
  register(req: RegisterRequest): Promise<RegisterResult>;
  /** Defaults to global fetch; overridable in tests. */
  fetchImpl?: typeof fetch;
}

export interface WizardState {
  anthropicKey: "valid" | "unverified" | "invalid" | "missing";
  figmaToken: "valid" | "unverified" | "invalid" | "missing";
  /** A client's config for Pattern exists. */
  clientConnected: boolean;
  /** A client's own health check connected to Pattern. Only Claude Code can be asked. */
  clientVerified: boolean;
  skill: string | null;
  designSystem: { source: string; candidateCount: number } | null;
  gate: "set up" | "skipped" | "not asked";
  summaries: number | null;
  /** True when the user said their design system is not in Figma, so step 2 has nothing to do. */
  figmaNotNeeded: boolean;
  /** Did a throwaway copy of the server complete initialize + tools/list? "skipped" when no client was connected. */
  selfTest: "passed" | "failed" | "skipped";
}

export function newWizardState(): WizardState {
  return { anthropicKey: "missing", figmaToken: "missing", clientConnected: false, clientVerified: false, skill: null, designSystem: null, gate: "not asked", summaries: null, figmaNotNeeded: false, selfTest: "skipped" };
}

// Accepts a bare key or any figma.com/design|file|proto|board URL.
export function parseFigmaFileKey(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  const url = text.match(/figma\.com\/(?:design|file|proto|board|make)\/([A-Za-z0-9]{10,})/);
  if (url) return url[1];
  return /^[A-Za-z0-9]{10,}$/.test(text) ? text : null;
}

export type KeyCheck = { status: "valid" | "invalid" | "unverified"; message: string; needsWorkspace?: boolean };

export async function checkAnthropicKey(key: string, fetchImpl: typeof fetch = fetch, workspaceId?: string): Promise<KeyCheck> {
  if (!/^sk-ant-/.test(key)) {
    return { status: "invalid", message: 'does not start with "sk-ant-" (bad paste?)' };
  }
  const base = process.env.PATTERN_ANTHROPIC_URL ?? "https://api.anthropic.com";
  try {
    const res = await fetchImpl(`${base}/v1/models?limit=1`, {
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", ...(workspaceId ? { "anthropic-workspace-id": workspaceId } : {}) },
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return { status: "valid", message: "accepted by the Anthropic API" };
    if (res.status === 401 || res.status === 403) return { status: "invalid", message: `rejected by the Anthropic API (${res.status})` };
    if (res.status === 400) {
      // Keys that are not scoped to a workspace must send the workspace id with every request.
      const body = typeof res.text === "function" ? await res.text().catch(() => "") : "";
      if (/workspace/i.test(body)) {
        return { status: workspaceId ? "invalid" : "unverified", needsWorkspace: !workspaceId, message: workspaceId ? "the Anthropic API did not accept that workspace id" : "this key is not scoped to a workspace, so Anthropic needs a workspace id with it" };
      }
    }
    return { status: "unverified", message: `the Anthropic API answered ${res.status}, so the key could not be confirmed` };
  } catch (err) {
    return { status: "unverified", message: `could not reach the Anthropic API (${err instanceof Error ? err.message : String(err)})` };
  }
}

export async function checkFigmaToken(token: string, fetchImpl: typeof fetch = fetch): Promise<KeyCheck> {
  if (token !== token.trim() || /["'\s]/.test(token) || !/^[\x21-\x7e]+$/.test(token)) {
    return { status: "invalid", message: "contains whitespace, quotes or odd characters (bad paste?)" };
  }
  if (!token.startsWith("figd_")) return { status: "invalid", message: 'does not start with "figd_"' };
  const base = process.env.FIGMA_API_URL ?? "https://api.figma.com";
  try {
    const res = await fetchImpl(`${base}/v1/me`, { headers: { "X-Figma-Token": token }, signal: AbortSignal.timeout(15_000) });
    if (res.ok) return { status: "valid", message: "accepted by Figma" };
    if (res.status === 403) return { status: "invalid", message: "rejected by Figma (403); make a new token with the file_content:read scope" };
    return { status: "unverified", message: `Figma answered ${res.status}, so the token could not be confirmed` };
  } catch (err) {
    return { status: "unverified", message: `could not reach Figma (${err instanceof Error ? err.message : String(err)})` };
  }
}

function stepHeader(n: number, total: number, title: string): void {
  console.log(`\n[${n}/${total}] ${title}`);
}

export const WIZARD_STEPS = 5;

export function wizardIntro(): string {
  return [
    "Pattern setup. Five short steps, each skippable:",
    "  1. Anthropic key   (needed to score components and write build lists)",
    "  2. Figma token     (only if your design system lives in Figma)",
    "  3. Connect         (Claude Code, Claude Desktop, Cursor)",
    "  4. Design system   (the thing Pattern judges every request against)",
    "  5. Enforcement     (optional: make the check mandatory)",
  ].join("\n");
}

export async function askKey(
  label: string,
  hint: string,
  check: (k: string) => Promise<KeyCheck>,
  options: PromptOptions,
): Promise<{ value: string | null; status: WizardState["anthropicKey"]; needsWorkspace?: boolean }> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const answer = (await askSecret(`${hint ? `${hint}\n` : ""}  Paste your ${label} (input is hidden), or press Enter to skip: `)).trim();
    if (!answer) return { value: null, status: "missing" };
    process.stdout.write("  Checking it... ");
    const result = await check(answer);
    console.log(result.status === "valid" ? `ok (${result.message}).` : `${result.message}.`);
    if (result.status === "valid") return { value: answer, status: "valid" };
    if (result.needsWorkspace) return { value: answer, status: "unverified", needsWorkspace: true };
    const keep = await confirm(
      result.status === "invalid" ? "  That key looks wrong. Use it anyway?" : "  Could not confirm it. Use it anyway?",
      options,
      result.status === "unverified",
    );
    if (keep) return { value: answer, status: result.status };
  }
  console.log("  Skipping. You can add it to the server's env block later.");
  return { value: null, status: "missing" };
}

export async function runKeysSteps(
  options: PromptOptions,
  state: WizardState,
  fetchImpl?: typeof fetch,
): Promise<WizardEnv> {
  const env: WizardEnv = {};
  if (options.yes) {
    // Non-interactive: nothing to ask, but a key already exported in this shell is
    // exactly what the user would have pasted, so carry it into the client config
    // (in plain text, same as the interactive path) instead of dropping it.
    const picked = pickEnvKeys();
    for (const [k, v] of Object.entries(picked)) {
      env[k] = v;
      console.log(`  Using ${k} from your environment (written into the client config in plain text).`);
    }
    if (picked.ANTHROPIC_API_KEY) {
      const r = await checkAnthropicKey(picked.ANTHROPIC_API_KEY, fetchImpl, picked.ANTHROPIC_WORKSPACE_ID);
      state.anthropicKey = r.status;
      console.log(`  ANTHROPIC_API_KEY: ${r.status === "valid" ? "ok" : r.status === "invalid" ? "WRONG" : "not confirmed"} (${r.message}).`);
    }
    if (picked.FIGMA_ACCESS_TOKEN) {
      const r = await checkFigmaToken(picked.FIGMA_ACCESS_TOKEN, fetchImpl);
      state.figmaToken = r.status;
      console.log(`  FIGMA_ACCESS_TOKEN: ${r.status === "valid" ? "ok" : r.status === "invalid" ? "WRONG" : "not confirmed"} (${r.message}).`);
    }
    if (!picked.ANTHROPIC_API_KEY) console.log("  No ANTHROPIC_API_KEY in your environment. Add it afterward with: npx pattern-mcp keys");
    return env;
  }

  stepHeader(1, WIZARD_STEPS, "Anthropic key");
  console.log(
    "  Written in plain text into the client configs you set up below (the client passes it to\n" +
      "  Pattern; Pattern never reads a project .env). Create one at console.anthropic.com.",
  );
  const a = await askKey("ANTHROPIC_API_KEY", "", (k) => checkAnthropicKey(k, fetchImpl), options);
  state.anthropicKey = a.status;
  if (a.value) env.ANTHROPIC_API_KEY = a.value;
  if (a.value && a.needsWorkspace) {
    console.log("  Anthropic keys that are not tied to one workspace must be sent with a workspace id (wrkspc_...,");
    console.log("  from console.anthropic.com > Settings > Workspaces). Pattern passes it as ANTHROPIC_WORKSPACE_ID.");
    for (let attempt = 0; attempt < 3; attempt++) {
      const id = (await askLine("  Paste the workspace id, or press Enter to skip: ")).trim();
      if (!id) break;
      process.stdout.write("  Checking it... ");
      const again = await checkAnthropicKey(a.value, fetchImpl, id);
      console.log(again.status === "valid" ? "ok (key and workspace accepted)." : `${again.message}.`);
      if (again.status === "valid") {
        env.ANTHROPIC_WORKSPACE_ID = id;
        state.anthropicKey = "valid";
        break;
      }
    }
  }

  stepHeader(2, WIZARD_STEPS, "Figma token (optional)");
  const usesFigma = await confirm("  Is your design system in Figma?", options, false);
  if (usesFigma) {
    const f = await askKey(
      "FIGMA_ACCESS_TOKEN",
      "  Figma > Settings > Security > Personal access tokens, scope file_content:read.",
      (k) => checkFigmaToken(k, fetchImpl),
      options,
    );
    state.figmaToken = f.status;
    if (f.value) env.FIGMA_ACCESS_TOKEN = f.value;
  } else {
    state.figmaNotNeeded = true;
    console.log("  Skipped.");
  }
  return env;
}

const COMMON_COMPONENT_DIRS = [
  "src/components/ui",
  "components/ui",
  "src/components",
  "components",
  "app/components",
  "packages/ui/src",
  "packages/ui",
];

export function guessComponentsDir(root: string): string | null {
  for (const d of COMMON_COMPONENT_DIRS) {
    try {
      if (statSync(join(root, d)).isDirectory()) return d;
    } catch {
      // not there
    }
  }
  return null;
}

// Paths the registrar accepts are relative to the project root and inside it.
function toRootRelative(root: string, input: string): { rel: string } | { error: string } {
  const abs = isAbsolute(input) ? input : resolve(root, input);
  const rel = relative(root, abs);
  if (rel.startsWith("..") || isAbsolute(rel)) return { error: `${input} is outside the project (${root}); Pattern only reads inside it.` };
  if (!existsSync(abs)) return { error: `${input} does not exist.` };
  return { rel: rel || "." };
}

// The registrar's "over the N limit" error lists the biggest pages as
// `"Name" (count), ...`. Pull them out so the wizard can offer to skip them.
export function parseOversizedPages(message: string): { name: string; count: number }[] | null {
  if (!/over the \d+ limit/.test(message)) return null;
  const tail = message.split("Biggest pages:")[1];
  if (!tail) return null;
  const pages: { name: string; count: number }[] = [];
  for (const m of tail.matchAll(/"([^"]+)" \((\d+)\)/g)) pages.push({ name: m[1], count: Number(m[2]) });
  return pages.length > 0 ? pages : null;
}

async function registerWithReplacePrompt(
  deps: WizardDeps,
  req: RegisterRequest,
  options: PromptOptions,
  depth = 0,
): Promise<RegisterResult | null> {
  try {
    return await deps.register(req);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const pages = req.kind === "figma" ? parseOversizedPages(message) : null;
    if (pages && req.kind === "figma" && depth < 2) {
      console.log("  That file has too many components to score (icon libraries are the usual cause). Biggest pages:");
      for (const p of pages) console.log(`    ${p.name} (${p.count})`);
      const icons = pages.filter((p) => /icon/i.test(p.name)).map((p) => p.name);
      const raw = await promptText("  Pages to leave out, comma-separated", icons.join(", "), options);
      const exclude = raw.split(",").map((x) => x.trim()).filter(Boolean);
      if (exclude.length === 0) return null;
      console.log("  Fetching again without them...");
      return registerWithReplacePrompt(deps, { ...req, excludePages: [...(req.excludePages ?? []), ...exclude] }, options, depth + 1);
    }
    if (/replace: true/.test(message)) {
      console.log(`  A different design system is already registered for "${deps.projectId}".`);
      const ok = await confirm("  Replace it with this one? (the old one is overwritten)", options, false);
      if (!ok) return null;
      return deps.register({ ...req, replace: true });
    }
    console.log(`  Registration failed: ${message}`);
    return null;
  }
}

export async function runDesignSystemStep(
  root: string,
  deps: WizardDeps,
  env: WizardEnv,
  state: WizardState,
  options: PromptOptions,
  flags: InitFlags = {},
): Promise<void> {
  stepHeader(4, WIZARD_STEPS, "Your design system");
  if (options.yes) {
    const req = flagRegisterRequest(root, env, flags);
    if (typeof req === "string") {
      console.log(`  ${req}`);
      return;
    }
    if (!req) {
      console.log(
        "  Skipped: --yes cannot ask where your design system lives. Pass --design-system <components folder> or\n" +
          "  --figma <file link>, run `npx pattern-mcp init` for the guided version, or ask your agent to register one.",
      );
      return;
    }
    console.log(req.kind === "figma" ? "  Fetching the file from Figma (large files take a minute)..." : "  Reading your components...");
    await finishRegistration(deps, req, state, options);
    return;
  }
  console.log(
    "  Pattern judges every request against ONE design system: yours. It never falls back to\n" +
      "  outside libraries. Where does yours live?\n" +
      "    1. A Figma file\n" +
      "    2. A components folder in this repo\n" +
      "    3. A manifest (JSON list or Storybook index)\n" +
      "    4. Skip for now",
  );
  const guess = guessComponentsDir(root);
  const choice = (await askLine(`  Choose 1-4 [${guess ? "2" : "4"}]: `)).trim() || (guess ? "2" : "4");

  let req: RegisterRequest | null = null;
  if (choice === "1") {
    const token = env.FIGMA_ACCESS_TOKEN ?? process.env.FIGMA_ACCESS_TOKEN;
    if (!token) {
      console.log("  Registering a Figma file needs a Figma token (step 2). Re-run init and add one, or choose a folder.");
      return;
    }
    const link = (await askLine("  Paste the Figma file link (or its file key): ")).trim();
    const fileKey = parseFigmaFileKey(link);
    if (!fileKey) {
      console.log("  That does not look like a Figma file link. Skipping; you can paste it to your agent later.");
      return;
    }
    req = { kind: "figma", fileKey, token };
  } else if (choice === "2" || choice === "3") {
    const kind = choice === "2" ? "directory" : "manifest";
    const def = kind === "directory" ? (guess ?? ".") : "";
    const raw = def ? await promptText(`  Path to the ${kind === "directory" ? "components folder" : "manifest file"}`, def, options) : (await askLine("  Path to the manifest file: ")).trim();
    if (!raw) {
      console.log("  Skipped.");
      return;
    }
    const rel = toRootRelative(root, raw);
    if ("error" in rel) {
      console.log(`  ${rel.error} Skipping.`);
      return;
    }
    const next: RegisterRequest = { kind, path: rel.rel };
    req = next;
    const key = env.ANTHROPIC_API_KEY ?? process.env.ANTHROPIC_API_KEY;
    if (kind === "directory" && key && process.env.PATTERN_NO_SUMMARIES !== "1") {
      console.log(
        "  Pattern can write a short summary of what each component does, which makes matching\n" +
          "  noticeably more accurate. That sends up to 8000 characters of each component file to\n" +
          "  api.anthropic.com (Claude Haiku), about 0.2 cents per file, cached so re-runs only pay for changes.",
      );
      if (next.kind === "directory" && (await confirm("  Write summaries?", options, true))) next.summarizeWith = { apiKey: key, workspaceId: env.ANTHROPIC_WORKSPACE_ID ?? process.env.ANTHROPIC_WORKSPACE_ID };
    }
  } else {
    console.log("  Skipped. Until one is registered, recommend_component returns an error saying so.");
    return;
  }
  if (!req) return;

  console.log(choice === "1" ? "  Fetching the file from Figma (large files take a minute)..." : "  Reading your components...");
  await finishRegistration(deps, req, state, options);
}

// Turns --figma / --design-system into a registration request. A string is a
// message to print instead (bad input); null means no flag was given.
function flagRegisterRequest(root: string, env: WizardEnv, flags: InitFlags): RegisterRequest | string | null {
  if (flags.figma) {
    const token = env.FIGMA_ACCESS_TOKEN ?? process.env.FIGMA_ACCESS_TOKEN;
    if (!token) return "--figma needs FIGMA_ACCESS_TOKEN in your environment (or run `npx pattern-mcp keys`). Skipping.";
    const fileKey = parseFigmaFileKey(flags.figma);
    if (!fileKey) return `"${flags.figma}" does not look like a Figma file link or key. Skipping.`;
    return { kind: "figma", fileKey, token };
  }
  if (flags.designSystem) {
    const rel = toRootRelative(root, flags.designSystem);
    if ("error" in rel) return `${rel.error} Skipping.`;
    const isFile = statSync(join(root, rel.rel)).isFile();
    return { kind: isFile ? "manifest" : "directory", path: rel.rel };
  }
  return null;
}

async function finishRegistration(deps: WizardDeps, req: RegisterRequest, state: WizardState, options: PromptOptions): Promise<void> {
  const result = await registerWithReplacePrompt(deps, req, options);
  if (!result) {
    console.log("  Nothing registered. Your agent can register one later; the tool explains what it needs.");
    return;
  }
  state.designSystem = { source: result.source, candidateCount: result.candidateCount };
  console.log(`  Registered ${result.candidateCount} component${result.candidateCount === 1 ? "" : "s"} from ${result.source} for project "${deps.projectId}".`);
  if (result.summaries) {
    console.log(`  Wrote ${result.summaries.generated} summar${result.summaries.generated === 1 ? "y" : "ies"} (about $${result.summaries.costUsd.toFixed(3)}).`);
    state.summaries = result.summaries.generated;
  }
  if (result.summaryError) {
    console.log(`  Summaries failed (${result.summaryError}). The registration is saved and works without them; ask your agent to re-register to retry.`);
  }
  if (result.candidateCount === 0) {
    console.log("  Zero components were found, so every request will come back as \"build new\". Check the path or page names.");
  }
}


// The five steps announced in wizardIntro, in order. Optional ones count: a step
// the user chose not to do (enforcement) is still a step that is not done yet.
export function stepsDone(state: WizardState): boolean[] {
  return [
    state.anthropicKey === "valid" || state.anthropicKey === "unverified",
    state.figmaToken === "valid" || state.figmaToken === "unverified" || state.figmaNotNeeded,
    state.clientConnected,
    state.designSystem !== null,
    state.gate === "set up",
  ];
}

export interface SetupGaps {
  client: boolean;
  key: boolean;
  designSystem: boolean;
}

/** What still blocks a first successful recommend_component. A Jev-scored setup needs no Anthropic key. */
export function setupGaps(state: WizardState, env: NodeJS.ProcessEnv = process.env): SetupGaps {
  const jev = env.PATTERN_SCORER === "jev" || (env.PATTERN_SCORER !== "anthropic" && !!env.TYPESAFE_API_KEY);
  return {
    client: !state.clientConnected,
    key: !jev && !(state.anthropicKey === "valid" || state.anthropicKey === "unverified"),
    designSystem: state.designSystem === null,
  };
}

export function setupStatusLine(state: WizardState): string {
  const g = setupGaps(state);
  const missing = [g.client && "a connected client", g.key && (state.anthropicKey === "invalid" ? "a working ANTHROPIC_API_KEY (the saved one was rejected)" : "ANTHROPIC_API_KEY"), g.designSystem && "a registered design system"].filter(Boolean);
  if (missing.length === 0) {
    return state.clientVerified
      ? "Status: SETUP COMPLETE -- restart your client, then paste the prompt below."
      : "Status: SETUP NOT VERIFIED -- the config is written, but no client has been seen connecting to Pattern. Restart your client and paste the prompt below to confirm it works.";
  }
  return `Status: SETUP INCOMPLETE -- missing: ${missing.join(", ")}. Pattern will not give verdicts until these are done.`;
}

/** The one thing to type after setup, so "connected" leads to a first real call. */
export function firstPrompt(state: WizardState): string {
  return state.designSystem
    ? '"Use Pattern to check whether I should build a confirm dialog or reuse one we already have."'
    : '"Use Pattern to register the components in this project, then check whether I should build a confirm dialog or reuse one we already have."';
}

export function wizardSummary(state: WizardState, projectId: string): string {
  const mark = (ok: boolean) => (ok ? "[x]" : "[ ]");
  const done = stepsDone(state).filter(Boolean).length;
  const keyLine = state.anthropicKey === "valid" ? "Anthropic key checked" : state.anthropicKey === "unverified" ? "Anthropic key saved (not confirmed)" : state.anthropicKey === "invalid" ? "Anthropic key saved but looks wrong" : "Anthropic key not set";
  const lines = [
    `\nSetup: ${done} of ${WIZARD_STEPS} steps done`,
    `  ${mark(state.anthropicKey === "valid" || state.anthropicKey === "unverified")} 1. ${keyLine}`,
    `  ${mark(stepsDone(state)[1])} 2. ${state.figmaToken === "missing" && state.figmaNotNeeded ? "Figma token not needed" : state.figmaToken === "missing" ? "Figma token not set" : "Figma token saved"}`,
    `  ${mark(state.clientConnected)} 3. ${state.clientVerified ? "Client connected" : state.clientConnected ? "Client configured (connection not verified)" : "Client connected"}${state.selfTest === "passed" ? " (server startup check passed)" : state.selfTest === "failed" ? " (server startup check FAILED)" : ""}`,
    `      ${mark(state.skill === "installed" || state.skill === "updated" || state.skill === "current")} Agent skill installed`,
    `  ${mark(state.designSystem !== null)} 4. Design system registered${state.designSystem ? ` (${state.designSystem.candidateCount} components${state.summaries ? `, ${state.summaries} summarised` : ""}, project "${projectId}")` : ""}`,
    `  ${mark(state.gate === "set up")} 5. Enforcement ${state.gate === "set up" ? "on" : "off (optional, turn it on any time)"}`,
  ];
  const todo: string[] = [];
  if (setupGaps(state).key) todo.push("Add ANTHROPIC_API_KEY: run `npx pattern-mcp keys` (it writes the key into your client config; never paste it into chat).");
  if (!state.clientConnected) todo.push("Connect a client: see the README's \"Connect Pattern to your MCP client\".");
  if (!state.designSystem) todo.push("Register a design system: `npx pattern-mcp init --yes --design-system <components folder>`, or paste a Figma link to your agent (needs FIGMA_ACCESS_TOKEN: `npx pattern-mcp keys`).");
  if (state.selfTest === "failed") todo.push("Pattern's own startup check failed: run `npx -p pattern-mcp pattern doctor` to see why.");
  todo.push("Restart your client so it loads Pattern.");
  lines.push("\n" + setupStatusLine(state), "\nStill to do:", ...todo.map((t) => `  - ${t}`));
  if (state.clientConnected) {
    lines.push(
      "\nTry it: after the restart, paste this to your agent:",
      `  ${firstPrompt(state)}`,
      "You should see it call Pattern. If it doesn't, run: npx -p pattern-mcp pattern doctor",
    );
  } else {
    lines.push("\nCheck your setup any time with: npx -p pattern-mcp pattern doctor");
  }
  return lines.join("\n");
}
