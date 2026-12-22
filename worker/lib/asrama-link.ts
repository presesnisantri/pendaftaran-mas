import { constantTimeStringEqual } from "./auth";
import { toSlug } from "./security";

function base64UrlEncode(data: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < data.length; i++) {
    binary += String.fromCharCode(data[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function formatAsramaLabel(daerah: string): string {
  const trimmed = daerah.trim();
  return /^asrama\b/i.test(trimmed) ? trimmed : `Asrama ${trimmed}`;
}

export function generateAsramaNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return base64UrlEncode(bytes);
}

export async function deriveAsramaToken(
  daerah: string,
  nonce: string,
  secret: string
): Promise<string> {
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET belum dikonfigurasi atau kurang dari 32 karakter.");
  }
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const message = `asrama-link:${daerah}:${nonce}`;
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return base64UrlEncode(new Uint8Array(sig));
}

export async function hashAsramaToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return toHex(new Uint8Array(digest));
}

export async function verifyAsramaToken(
  daerah: string,
  nonce: string,
  providedToken: string,
  secret: string
): Promise<boolean> {
  const expected = await deriveAsramaToken(daerah, nonce, secret);
  return constantTimeStringEqual(expected, providedToken);
}

export function buildAsramaRecapPath(daerah: string, token: string): string {
  const slug = toSlug(formatAsramaLabel(daerah)) || "asrama";
  return `/rekap/${slug}/${token}`;
}
