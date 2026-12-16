import { handleFreeCheck } from "@/lib/free-check";

export const maxDuration = 60;

export async function POST(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > 64_000) return Response.json({ error: "too_large" }, { status: 413 });
  const body = await request.json().catch(() => null);
  // Set by Vercel's proxy; a client cannot choose it.
  const ip = request.headers.get("x-vercel-forwarded-for") ?? request.headers.get("x-real-ip") ?? "unknown";
  const { status, body: out } = await handleFreeCheck(body, ip, process.env);
  return Response.json(out, { status });
}
