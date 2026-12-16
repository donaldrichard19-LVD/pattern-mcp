// One free, hosted reuse-or-build check for people who have connected Pattern and
// registered a design system but have no ANTHROPIC_API_KEY yet.
//
// Opt-in per call: nothing is sent unless recommend_component is called with
// free_check: true, which the agent is told to do only after the user says yes.
// What is sent is exactly buildFreeCheckPayload() -- no source code, usage
// examples, file paths or project id. The result is a preview: it is never
// written to the ledger, so it cannot act as a receipt for the enforcement gate.

export interface FreeCheckCandidate {
  name: string;
  props: string[];
  description: string | null;
}

const MAX_CANDIDATES = 60;

export function freeCheckEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return !/^(0|false|no)$/i.test(env.PATTERN_FREE_CHECK ?? "");
}

export const FREE_CHECK_OFFER =
  "\n\nThe user can also try Pattern once without a key. ASK THEM FIRST, telling them: this sends the description of the component " +
  "they need, plus the names, props and descriptions of up to 60 components from their registered design system, to usepattern.sh and on to Anthropic. " +
  "No source code or file paths are sent. Only if they say yes, call recommend_component again with the same arguments and free_check: true. " +
  "Do not set free_check without their yes.";

const words = (s: string) => new Set(s.toLowerCase().replace(/([a-z])([A-Z])/g, "$1 $2").match(/[a-z0-9]{3,}/g) ?? []);

export function buildFreeCheckPayload(
  input: { component_need: string; domain: string; framework: string },
  candidates: FreeCheckCandidate[],
  installId: string,
) {
  const need = words(input.component_need);
  const overlap = (c: FreeCheckCandidate) => [...words(`${c.name} ${c.description ?? ""}`)].filter((w) => need.has(w)).length;
  return {
    install_id: installId,
    component_need: input.component_need.slice(0, 1000),
    domain: input.domain.slice(0, 300),
    framework: input.framework.slice(0, 200),
    // Picked field by field, so a new field on a registration is never sent by accident.
    candidates: [...candidates]
      .sort((a, b) => overlap(b) - overlap(a))
      .slice(0, MAX_CANDIDATES)
      .map((c) => ({
        name: c.name.slice(0, 120),
        props: c.props.slice(0, 20).map((p) => p.split(/[:=]/)[0].trim().slice(0, 60)),
        description: c.description ? c.description.slice(0, 300) : null,
      })),
  };
}

const SETUP_HINT = "For full checks, the user can add their own key with `npx pattern-mcp keys` and restart their client.";

export async function runFreeCheck(
  input: { component_need: string; domain: string; framework: string },
  candidates: FreeCheckCandidate[],
  installId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const url = process.env.PATTERN_FREE_CHECK_URL ?? "https://usepattern.sh/api/free-check";
  let res: Response;
  try {
    res = await fetchImpl(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(buildFreeCheckPayload(input, candidates, installId)),
      signal: AbortSignal.timeout(45_000),
      redirect: "error",
    });
  } catch {
    throw new Error(`The free check could not be reached. ${SETUP_HINT}`);
  }
  if (res.status === 409) throw new Error(`This install has already used its free check. ${SETUP_HINT}`);
  if (res.status === 429) throw new Error(`Free checks are used up for today. Try again tomorrow. ${SETUP_HINT}`);
  if (!res.ok) throw new Error(`The free check is not available right now. ${SETUP_HINT}`);
  const body = (await res.json()) as { verdict?: unknown; component?: unknown; reason?: unknown; missing?: unknown };
  if ((body.verdict !== "use_existing" && body.verdict !== "custom_build") || typeof body.reason !== "string") {
    throw new Error(`The free check returned an unexpected response. ${SETUP_HINT}`);
  }
  return JSON.stringify({
    verdict: body.verdict,
    component: typeof body.component === "string" ? body.component : null,
    reason: body.reason,
    missing: Array.isArray(body.missing) ? body.missing.filter((m): m is string => typeof m === "string") : [],
    free_check: true,
    note: `This was the one free preview check. It compared component names, props and descriptions only, and was not recorded in the ledger. ${SETUP_HINT}`,
  });
}
