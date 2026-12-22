import type { MiddlewareHandler } from "hono";
import type { Env, Variables } from "../types";

export const MAX_IMAGE_BYTES = 3 * 1024 * 1024; // 3 MB
export const MAX_NASKAH_BYTES = 8 * 1024 * 1024; // 8 MB

export const securityHeadersMiddleware: MiddlewareHandler<{
  Bindings: Env;
  Variables: Variables;
}> = async (c, next) => {
  await next();
  const isAdminFile = c.req.path.startsWith("/api/admin/files/");
  const isInlinePdf =
    isAdminFile &&
    c.req.query("mode") !== "download" &&
    (c.res.headers.get("Content-Type") || "").toLowerCase().startsWith("application/pdf");

  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", isInlinePdf ? "SAMEORIGIN" : "DENY");
  c.header("Referrer-Policy", "strict-origin-when-cross-origin");
  c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");

  if (c.req.path.startsWith("/api/admin")) {
    const hasFileCacheHeader = isAdminFile && c.res.headers.has("Cache-Control");
    if (!hasFileCacheHeader) {
      c.header("Cache-Control", "no-store, no-cache, must-revalidate, private");
      c.header("Pragma", "no-cache");
    }
  }
};

export function cleanText(input: unknown, maxLen = 120): string {
  if (typeof input !== "string") return "";
  return input
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export const DAERAH_LIST = ["A", "B", "C", "D", "E", "F", "G", "LPBA"] as const;
export type DaerahCode = string;

// Pemetaan asrama yang digabung dalam pelaksanaan lomba (contoh: PM ikut Asrama G)
export const DAERAH_ALIASES: Record<string, string> = {
  PM: "G",
};

export function resolveDaerahAlias(code: string): string {
  return DAERAH_ALIASES[code] ?? code;
}

function getAllowedDaerahPrefixes(daerah: string): string[] {
  const trimmed = daerah.trim();
  const target = cleanDaerahCode(trimmed);
  const prefixes = [trimmed];
  for (const [alias, canonical] of Object.entries(DAERAH_ALIASES)) {
    if (canonical === target) {
      prefixes.push(alias);
    }
  }
  return prefixes;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function cleanDaerahCode(input: unknown): string {
  if (typeof input !== "string") return "";
  return input
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase()
    .slice(0, 20);
}

export function parseDaerahList(raw: unknown): string[] {
  let items: unknown[] = [];
  if (Array.isArray(raw)) {
    items = raw;
  } else if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) items = parsed;
    } catch {
      items = raw.split(",");
    }
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of items) {
    const code = cleanDaerahCode(entry);
    if (!code || !/^[A-Z0-9][A-Z0-9._\s-]*$/.test(code)) continue;
    if (seen.has(code)) continue;
    seen.add(code);
    result.push(code);
    if (result.length >= 40) break;
  }
  return result.length > 0 ? result : [...DAERAH_LIST];
}

export const KATEGORI_PESERTA_LIST = ["Umum", "Anak-Anak", "Dewasa"] as const;
export type KategoriPeserta = (typeof KATEGORI_PESERTA_LIST)[number];

export function normalizeKategoriPeserta(input: unknown): KategoriPeserta {
  if (typeof input !== "string") return "Umum";
  const val = input.trim().toLowerCase();
  if (val === "anak-anak" || val === "anak") return "Anak-Anak";
  if (val === "dewasa") return "Dewasa";
  return "Umum";
}

export function parseOpsiList(input: unknown, maxItems = 20): string[] {
  if (typeof input !== "string") return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of input.split(",")) {
    const item = cleanText(raw, 40);
    if (!item) continue;
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
    if (result.length >= maxItems) break;
  }
  return result;
}

export function formatOpsiText(input: unknown, maxItems = 20): string {
  return parseOpsiList(input, maxItems).join(", ");
}

export function normalizeDaerah(
  input: unknown,
  allowedList: readonly string[] = DAERAH_LIST
): DaerahCode | null {
  const raw = cleanDaerahCode(input);
  if (!raw) return null;
  const code = resolveDaerahAlias(raw);
  return allowedList.includes(code) ? code : null;
}

export function isValidAsramaForDaerah(asrama: string, daerah: DaerahCode): boolean {
  const cleaned = asrama.trim();
  const upperAsrama = cleaned.toUpperCase();
  const canonicalUpper = cleanDaerahCode(daerah);
  return getAllowedDaerahPrefixes(daerah).some((prefix) => {
    const upperPrefix = cleanDaerahCode(prefix);
    // Alias seperti "PM" dapat tertulis polos tanpa nomor kamar (hanya "PM")
    if (upperPrefix !== canonicalUpper && upperAsrama === upperPrefix) {
      return true;
    }
    const safePrefix = escapeRegex(prefix);
    const pattern = new RegExp(
      `^${safePrefix}(?:[-.\\s/]*\\d+[A-Za-z0-9-]*|[-.\\s/]+[A-Za-z0-9][A-Za-z0-9\\s-]*)$`,
      "i"
    );
    return pattern.test(cleaned);
  });
}

export function isValidNis(nis: string): boolean {
  return /^[A-Za-z0-9._-]{4,25}$/.test(nis);
}

export function toSlug(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? "");
  // Cegah CSV Formula Injection (=, +, -, @, tab, CR)
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export interface ValidatedFile {
  buffer: ArrayBuffer;
  mimeType: string;
  ext: string;
}

export async function validateImageFile(
  file: File,
  label: string
): Promise<ValidatedFile> {
  if (!(file instanceof File) || file.size === 0) {
    throw new Error(`${label} wajib diunggah.`);
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error(`${label} maksimal 3 MB.`);
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // JPEG: FF D8 FF
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { buffer, mimeType: "image/jpeg", ext: "jpg" };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { buffer, mimeType: "image/png", ext: "png" };
  }
  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { buffer, mimeType: "image/webp", ext: "webp" };
  }

  throw new Error(`${label} harus berupa gambar valid (JPG, PNG, atau WebP).`);
}

export async function validateNaskahFile(file: File): Promise<ValidatedFile> {
  if (!(file instanceof File) || file.size === 0) {
    throw new Error("File Naskah wajib diunggah.");
  }
  if (file.size > MAX_NASKAH_BYTES) {
    throw new Error("Ukuran file Naskah maksimal 8 MB.");
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // PDF: %PDF (25 50 44 46)
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46
  ) {
    return { buffer, mimeType: "application/pdf", ext: "pdf" };
  }

  // DOC (OLE2 Compound): D0 CF 11 E0 A1 B1 1A E1
  if (
    bytes.length >= 8 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0 &&
    bytes[4] === 0xa1 &&
    bytes[5] === 0xb1 &&
    bytes[6] === 0x1a &&
    bytes[7] === 0xe1
  ) {
    return { buffer, mimeType: "application/msword", ext: "doc" };
  }

  // DOCX (ZIP): PK\x03\x04
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  ) {
    return {
      buffer,
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ext: "docx",
    };
  }

  throw new Error("File Naskah harus berupa dokumen valid (.pdf, .doc, atau .docx).");
}

export async function checkRateLimit(
  db: D1Database,
  key: string
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const now = Date.now();
  const row = await db
    .prepare("SELECT attempts, locked_until FROM login_attempts WHERE key = ?")
    .bind(key)
    .first<{ attempts: number; locked_until: number }>();

  if (row && row.locked_until > now) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((row.locked_until - now) / 1000),
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export async function recordFailedAttempt(db: D1Database, key: string): Promise<void> {
  const now = Date.now();
  const row = await db
    .prepare("SELECT attempts, updated_at FROM login_attempts WHERE key = ?")
    .bind(key)
    .first<{ attempts: number; updated_at: number }>();

  const windowMs = 15 * 60 * 1000;
  const prevAttempts = row && now - row.updated_at < windowMs ? row.attempts : 0;
  const nextAttempts = prevAttempts + 1;
  const lockedUntil = nextAttempts >= 5 ? now + windowMs : 0;

  await db
    .prepare(
      `INSERT INTO login_attempts (key, attempts, locked_until, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         attempts = excluded.attempts,
         locked_until = excluded.locked_until,
         updated_at = excluded.updated_at`
    )
    .bind(key, nextAttempts, lockedUntil, now)
    .run();
}

export async function clearFailedAttempts(db: D1Database, key: string): Promise<void> {
  await db.prepare("DELETE FROM login_attempts WHERE key = ?").bind(key).run();
}
