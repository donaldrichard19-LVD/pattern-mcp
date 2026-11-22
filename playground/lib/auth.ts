// Shared by middleware (edge) and the auth route (node). Web Crypto only.
export const AUTH_COOKIE = "playground_auth";
export const AUTH_MAX_AGE = 60 * 60 * 24 * 30;

/** Cookie value: SHA-256 of the password. Changing the password logs everyone out. */
export async function tokenFor(password: string): Promise<string> {
  const data = new TextEncoder().encode(`playground:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
