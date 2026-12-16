// Every call to the `claude` CLI goes through here. On Windows an npm-installed
// Claude Code is `claude.cmd`, which child_process cannot launch without a shell
// (ENOENT), so `init` used to conclude Claude Code was not installed. cross-spawn
// resolves .cmd shims and escapes the arguments, which matters because they can
// contain API keys and user-chosen values.
import spawn from "cross-spawn";

export function runClaude(args: string[], opts: { timeout: number; env?: NodeJS.ProcessEnv; inherit?: boolean }): string {
  const r = spawn.sync("claude", args, {
    encoding: "utf8",
    timeout: opts.timeout,
    env: opts.env ?? process.env,
    stdio: opts.inherit ? "inherit" : ["ignore", "pipe", "pipe"],
  });
  if (r.error) throw r.error;
  // Never put `args` in the message: they can carry keys.
  if (r.status !== 0) throw new Error(String(r.stderr ?? "").trim() || `claude exited with ${r.status ?? r.signal}`);
  return String(r.stdout ?? "");
}

export function hasClaude(): boolean {
  try {
    runClaude(["--version"], { timeout: 10000 });
    return true;
  } catch {
    return false;
  }
}
