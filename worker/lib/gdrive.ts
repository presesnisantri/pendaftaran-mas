import type { Env } from "../types";

export interface DriveUploadParams {
  buffer: ArrayBuffer;
  mimeType: string;
  fileName: string;
  daerahFolder?: string;
  branchFolder: string;
  regFolder: string;
}

export interface DriveUploadResult {
  fileId: string;
  driveUrl: string;
}

export interface DriveDownloadResult {
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000; // 32 KB per chunk agar aman dari call stack limit
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...chunk));
  }
  return btoa(parts.join(""));
}

function ensureGDriveConfig(env: Env): { webhookUrl: string; secret: string } {
  const webhookUrl = env.GDRIVE_WEBHOOK_URL?.trim();
  const secret = env.GDRIVE_SECRET?.trim();
  if (!webhookUrl || !secret) {
    throw new Error(
      "Konfigurasi GDRIVE_WEBHOOK_URL / GDRIVE_SECRET belum diatur pada environment secret."
    );
  }
  return { webhookUrl, secret };
}

export async function uploadToGDrive(
  env: Env,
  params: DriveUploadParams
): Promise<DriveUploadResult> {
  const { webhookUrl, secret } = ensureGDriveConfig(env);

  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "upload",
      secret,
      daerahFolder: params.daerahFolder,
      branchFolder: params.branchFolder,
      regFolder: params.regFolder,
      fileName: params.fileName,
      mimeType: params.mimeType,
      base64: arrayBufferToBase64(params.buffer),
    }),
  });

  if (!res.ok) {
    throw new Error(`Gagal menghubungi layanan Google Drive (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    fileId?: string;
    driveUrl?: string;
  };

  if (!data.ok || !data.fileId || !data.driveUrl) {
    throw new Error(data.error || "Upload ke Google Drive gagal.");
  }

  return {
    fileId: data.fileId,
    driveUrl: data.driveUrl,
  };
}

export async function deleteFromGDrive(env: Env, fileId: string): Promise<boolean> {
  if (!fileId) return false;
  try {
    const { webhookUrl, secret } = ensureGDriveConfig(env);
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "delete",
        secret,
        fileId,
      }),
    });

    if (!res.ok) {
      console.warn(`[gdrive] Gagal menghapus file ${fileId} (HTTP ${res.status}).`);
      return false;
    }

    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
    } | null;

    if (!data?.ok) {
      console.warn(
        `[gdrive] Respon hapus file ${fileId} tidak sukses: ${data?.error || "unknown error"}.`
      );
      return false;
    }

    return true;
  } catch (err) {
    console.warn(
      `[gdrive] Error saat menghapus file ${fileId}:`,
      err instanceof Error ? err.message : err
    );
    return false;
  }
}

export async function downloadFromGDrive(
  env: Env,
  fileId: string
): Promise<DriveDownloadResult> {
  const { webhookUrl, secret } = ensureGDriveConfig(env);

  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "download",
      secret,
      fileId,
    }),
  });

  if (!res.ok) {
    throw new Error(`Gagal mengambil berkas dari penyimpanan (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    fileName?: string;
    mimeType?: string;
    base64?: string;
  };

  if (!data.ok || !data.base64) {
    throw new Error(data.error || "Berkas tidak ditemukan atau gagal diunduh.");
  }

  return {
    fileName: data.fileName || "dokumen",
    mimeType: data.mimeType || "application/octet-stream",
    bytes: base64ToUint8Array(data.base64),
  };
}
