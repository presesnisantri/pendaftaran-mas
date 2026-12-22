import * as React from "react";
import { MotionConfig, motion } from "motion/react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  FileWarning,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { apiJson } from "@/lib/api";

interface AsramaAnggota {
  urutan: number;
  nama: string;
  asrama: string;
  peran: string | null;
  nis_masked: string;
  has_kts: boolean;
}

interface AsramaPeserta {
  id: number;
  kode_pendaftaran: string;
  cabang_id: number;
  cabang_nama: string;
  kategori: string;
  kategori_pilihan: string;
  nama_tim: string;
  nama_utama: string;
  asrama_utama: string;
  nis_utama_masked: string;
  status: string;
  revisi_catatan: string;
  berkas: {
    kts: boolean;
    kk: boolean;
    wajib_kk: boolean;
    naskah: boolean;
    wajib_naskah: boolean;
    naskah_nama_file: string;
    lengkap: boolean;
  };
  anggota: AsramaAnggota[];
  created_at: string;
  updated_at: string | null;
}

interface AsramaKuotaOpsi {
  label: string;
  terpakai: number;
  sisa: number | null;
}

interface AsramaKuotaItem {
  cabang_id: number;
  cabang_nama: string;
  kategori: string;
  batas_daerah: number;
  terpakai: number;
  sisa: number | null;
  opsi: AsramaKuotaOpsi[];
}

interface AsramaRecapResponse {
  ok: boolean;
  judul_acara: string;
  daerah: string;
  label: string;
  diperbarui_pada: string;
  ringkasan: {
    total: number;
    terdaftar: number;
    terverifikasi: number;
    ditolak: number;
    menunggu_revisi: number;
  };
  peserta: AsramaPeserta[];
  sisa_kuota: AsramaKuotaItem[];
}

type StatusFilter = "" | "terdaftar" | "terverifikasi" | "menunggu_revisi" | "ditolak";

function getStatusMeta(status: string) {
  switch (status) {
    case "terverifikasi":
      return {
        label: "Terverifikasi",
        className:
          "bg-[#E3F1E8] text-[#166534] dark:bg-[#122D1E] dark:text-[#86EFAC]",
        icon: CheckCircle2,
      };
    case "ditolak":
      return {
        label: "Ditolak",
        className:
          "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300",
        icon: XCircle,
      };
    case "menunggu_revisi":
      return {
        label: "Menunggu Revisi",
        className:
          "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
        icon: AlertCircle,
      };
    default:
      return {
        label: "Terdaftar",
        className:
          "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
        icon: Clock,
      };
  }
}

function formatWaktu(iso: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

interface MediaPreviewTarget {
  url: string;
  title: string;
  subtitle: string;
  kode: string;
  fileName?: string;
}

function MediaPreviewModal({
  target,
  onClose,
}: {
  target: MediaPreviewTarget | null;
  onClose: () => void;
}) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  const [objectUrl, setObjectUrl] = React.useState<string | null>(null);
  const [mimeType, setMimeType] = React.useState("");
  const [retryCount, setRetryCount] = React.useState(0);

  React.useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [target, onClose]);

  React.useEffect(() => {
    if (!target) {
      setObjectUrl(null);
      setMimeType("");
      setError("");
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    let createdUrl: string | null = null;
    setLoading(true);
    setError("");
    setObjectUrl(null);
    setMimeType("");

    fetch(target.url, { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          let message = "Gagal memuat berkas media.";
          try {
            const json = (await res.json()) as { error?: string };
            if (json?.error) message = json.error;
          } catch {
            // abaikan
          }
          throw new Error(message);
        }
        const ct = res.headers.get("content-type") || "application/octet-stream";
        const blob = await res.blob();
        createdUrl = URL.createObjectURL(blob);
        setMimeType(ct.toLowerCase());
        setObjectUrl(createdUrl);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Gagal memuat berkas media.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => {
      controller.abort();
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [target, retryCount]);

  if (!target) return null;

  const isImage = mimeType.startsWith("image/");
  const isPdf = mimeType.includes("pdf");

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-[2px] sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={target.title}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-[780px] flex-col overflow-hidden rounded-[14px] bg-white text-black shadow-xl dark:bg-[#101E17] dark:text-[#F0FDF4] dark:shadow-[0_0_0_1px_rgba(134,239,172,0.16)]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#C6C6C8]/50 px-4 py-3 dark:border-[#1E3529]">
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-semibold leading-snug">
              {target.title}
            </h2>
            <p className="mt-0.5 truncate text-[12px] text-[#6B6B70] dark:text-[#9CAFA3]">
              {target.subtitle} ·{" "}
              <span className="font-mono-code tabular-nums">{target.kode}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau media"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#6B6B70] transition-colors hover:bg-[#F2F2F7] hover:text-black dark:text-[#9CAFA3] dark:hover:bg-[#1E3529] dark:hover:text-[#F0FDF4]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="border-b border-amber-200/70 bg-amber-50/90 px-4 py-2 text-[11.5px] leading-snug text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
          Periksa berkas ini dengan teliti. Jika ditemukan kesalahan atau berkas kurang jelas,
          segera hubungi panitia dengan menyebutkan kode{" "}
          <span className="font-mono-code font-semibold">{target.kode}</span>.
        </div>

        <div className="flex min-h-[260px] flex-1 items-center justify-center overflow-auto bg-[#F2F2F7]/70 p-4 dark:bg-[#07110C]">
          {loading && (
            <div className="flex flex-col items-center gap-2 text-[#6B6B70] dark:text-[#9CAFA3]">
              <Loader2 className="h-6 w-6 animate-spin text-[#15803D] dark:text-[#4ADE80]" />
              <p className="text-[13px]">Memuat berkas...</p>
            </div>
          )}

          {!loading && error && (
            <div className="max-w-[380px] space-y-3 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-950/60 dark:text-red-300">
                <AlertCircle className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="text-[13px] text-red-700 dark:text-red-300">{error}</p>
              <button
                type="button"
                onClick={() => setRetryCount((n) => n + 1)}
                className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[#C6C6C8] bg-white px-3 text-[12px] font-medium hover:bg-[#F2F2F7] dark:border-[#1E3529] dark:bg-[#101E17] dark:hover:bg-[#162920]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Coba Lagi
              </button>
            </div>
          )}

          {!loading && !error && objectUrl && isImage && (
            <img
              src={objectUrl}
              alt={target.title}
              className="max-h-[62dvh] w-auto max-w-full rounded-[8px] bg-white object-contain shadow-sm dark:bg-[#0B1711]"
            />
          )}

          {!loading && !error && objectUrl && isPdf && (
            <iframe
              src={objectUrl}
              title={target.title}
              className="h-[62dvh] w-full rounded-[8px] border border-[#C6C6C8]/50 bg-white dark:border-[#1E3529]"
            />
          )}

          {!loading && !error && objectUrl && !isImage && !isPdf && (
            <div className="max-w-[380px] space-y-2.5 rounded-[12px] bg-white p-5 text-center shadow-xs dark:bg-[#101E17]">
              <FileText
                className="mx-auto h-9 w-9 text-[#15803D] dark:text-[#4ADE80]"
                aria-hidden="true"
              />
              <p className="text-[13px] font-medium">
                Format berkas ini tidak dapat dipratinjau langsung.
              </p>
              {target.fileName && (
                <p className="break-all text-[12px] text-[#6B6B70] dark:text-[#9CAFA3]">
                  {target.fileName}
                </p>
              )}
              <a
                href={target.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-[#15803D] px-4 text-[13px] font-medium text-white hover:bg-[#166534] dark:bg-[#4ADE80] dark:text-[#07110C]"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                Buka / Unduh Berkas
              </a>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#C6C6C8]/50 px-4 py-2.5 dark:border-[#1E3529]">
          <a
            href={target.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[#C6C6C8]/80 px-3 text-[12px] font-medium text-[#3A3A3C] transition-colors hover:bg-[#F2F2F7] dark:border-[#1E3529] dark:text-[#CBD5CE] dark:hover:bg-[#162920]"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            Buka di Tab Baru
          </a>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 items-center rounded-[8px] bg-[#15803D] px-4 text-[12px] font-semibold text-white transition-colors hover:bg-[#166534] dark:bg-[#4ADE80] dark:text-[#07110C] dark:hover:bg-[#22C55E]"
          >
            Tutup
          </button>
        </div>
      </motion.div>
    </div>
  );
}

export function AsramaRecapPage({ token }: { token: string }) {
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState("");
  const [data, setData] = React.useState<AsramaRecapResponse | null>(null);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("");
  const [showKuota, setShowKuota] = React.useState(false);
  const [expandedIds, setExpandedIds] = React.useState<Set<number>>(() => new Set());
  const [mediaPreview, setMediaPreview] = React.useState<MediaPreviewTarget | null>(null);

  const openMediaPreview = React.useCallback(
    (
      item: AsramaPeserta,
      kind: "kk" | "naskah" | "kts",
      anggota?: AsramaAnggota
    ) => {
      const encodedToken = encodeURIComponent(token);
      const subtitle = item.nama_tim
        ? `${item.nama_tim} · ${item.cabang_nama}`
        : `${item.nama_utama} · ${item.cabang_nama}`;

      if (kind === "kts" && anggota) {
        setMediaPreview({
          url: `/api/public/asrama/${encodedToken}/media/${item.id}/kts/${anggota.urutan}`,
          title: `Foto KTS — ${anggota.nama}`,
          subtitle,
          kode: item.kode_pendaftaran,
        });
        return;
      }

      if (kind === "kk") {
        setMediaPreview({
          url: `/api/public/asrama/${encodedToken}/media/${item.id}/kk`,
          title: "Foto Kartu Keluarga (KK)",
          subtitle,
          kode: item.kode_pendaftaran,
        });
        return;
      }

      setMediaPreview({
        url: `/api/public/asrama/${encodedToken}/media/${item.id}/naskah`,
        title: "Berkas Naskah",
        subtitle,
        kode: item.kode_pendaftaran,
        fileName: item.berkas.naskah_nama_file || undefined,
      });
    },
    [token]
  );

  const toggleExpand = React.useCallback((id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const loadData = React.useCallback(
    async (isRefresh = false) => {
      if (!token) {
        setError("Link rekap asrama tidak valid atau telah dicabut panitia.");
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError("");

      try {
        const res = await apiJson<AsramaRecapResponse>(
          `/api/public/asrama/${encodeURIComponent(token)}`
        );
        setData(res);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Link rekap asrama tidak valid atau telah dicabut panitia."
        );
        if (!isRefresh) setData(null);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token]
  );

  React.useEffect(() => {
    loadData(false);
  }, [loadData]);

  const filteredPeserta = React.useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.peserta.filter((item) => {
      if (statusFilter && item.status !== statusFilter) return false;
      if (!q) return true;
      const inMain =
        item.kode_pendaftaran.toLowerCase().includes(q) ||
        item.cabang_nama.toLowerCase().includes(q) ||
        item.kategori_pilihan.toLowerCase().includes(q) ||
        item.nama_tim.toLowerCase().includes(q) ||
        item.nama_utama.toLowerCase().includes(q) ||
        item.asrama_utama.toLowerCase().includes(q);
      if (inMain) return true;
      return item.anggota.some(
        (a) =>
          a.nama.toLowerCase().includes(q) ||
          a.asrama.toLowerCase().includes(q)
      );
    });
  }, [data, search, statusFilter]);

  if (loading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#F2F2F7] p-6 text-black dark:bg-[#07110C] dark:text-[#F0FDF4]">
        <Loader2 className="h-6 w-6 animate-spin text-[#15803D] dark:text-[#4ADE80]" />
        <p className="text-[13px] text-[#6B6B70] dark:text-[#9CAFA3]">
          Memuat data pendaftar asrama...
        </p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-dvh overflow-x-hidden bg-[#F2F2F7] px-4 py-12 text-black dark:bg-[#07110C] dark:text-[#F0FDF4]">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="mx-auto max-w-[520px] rounded-[12px] bg-white p-6 text-center shadow-xs dark:bg-[#101E17] dark:shadow-[0_0_0_1px_rgba(134,239,172,0.1)]"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-950/60 dark:text-red-300">
            <XCircle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-3 text-[18px] font-semibold">
            Link Tidak Dapat Diakses
          </h1>
          <p className="mt-1.5 text-[14px] leading-relaxed text-[#6B6B70] dark:text-[#9CAFA3]">
            {error || "Link rekap asrama tidak valid atau telah dicabut panitia."}
          </p>
          <p className="mt-4 text-[12px] text-[#6B6B70] dark:text-[#9CAFA3]">
            Silakan hubungi panitia untuk mendapatkan link terbaru.
          </p>
        </motion.div>
      </div>
    );
  }

  const filterChips: Array<{ value: StatusFilter; label: string; count: number }> = [
    { value: "", label: "Semua", count: data.ringkasan.total },
    { value: "terdaftar", label: "Terdaftar", count: data.ringkasan.terdaftar },
    { value: "terverifikasi", label: "Terverifikasi", count: data.ringkasan.terverifikasi },
    { value: "menunggu_revisi", label: "Revisi", count: data.ringkasan.menunggu_revisi },
    { value: "ditolak", label: "Ditolak", count: data.ringkasan.ditolak },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh overflow-x-hidden bg-[#F2F2F7] px-4 py-6 text-black dark:bg-[#07110C] dark:text-[#F0FDF4]">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto w-full max-w-[1080px] space-y-4"
        >
          {/* Header */}
          <header className="rounded-[14px] bg-white p-5 shadow-xs dark:bg-[#101E17] dark:shadow-[0_0_0_1px_rgba(134,239,172,0.1)]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E3F1E8] px-3 py-1 text-[12px] font-semibold text-[#166534] dark:bg-[#122D1E] dark:text-[#86EFAC]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Rekap {data.label}
                </div>
                <h1 className="text-[22px] font-bold leading-tight tracking-[-0.3px] sm:text-[26px]">
                  {data.judul_acara}
                </h1>
                <p className="text-[13px] text-[#6B6B70] dark:text-[#9CAFA3]">
                  Data pendaftar khusus {data.label} secara realtime. Diperbarui{" "}
                  {formatWaktu(data.diperbarui_pada)}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => loadData(true)}
                disabled={refreshing}
                className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#C6C6C8]/70 bg-white px-3 text-[13px] font-medium text-black transition-colors hover:bg-[#F2F2F7] disabled:opacity-60 dark:border-[#1E3529] dark:bg-[#0B1711] dark:text-[#F0FDF4] dark:hover:bg-[#162920]"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                {refreshing ? "Memuat..." : "Muat Ulang"}
              </button>
            </div>

            {/* Ringkasan */}
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-[10px] bg-[#F2F2F7] p-3 dark:bg-[#0B1711]">
                <p className="text-[11px] font-medium uppercase tracking-wide text-[#6B6B70] dark:text-[#9CAFA3]">
                  Total
                </p>
                <p className="mt-0.5 text-[22px] font-bold tabular-nums">
                  {data.ringkasan.total}
                </p>
              </div>
              <div className="rounded-[10px] bg-[#E3F1E8]/70 p-3 dark:bg-[#122D1E]/70">
                <p className="text-[11px] font-medium uppercase tracking-wide text-[#166534] dark:text-[#86EFAC]">
                  Terverifikasi
                </p>
                <p className="mt-0.5 text-[22px] font-bold tabular-nums text-[#166534] dark:text-[#86EFAC]">
                  {data.ringkasan.terverifikasi}
                </p>
              </div>
              <div className="rounded-[10px] bg-slate-100 p-3 dark:bg-slate-800/70">
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  Terdaftar
                </p>
                <p className="mt-0.5 text-[22px] font-bold tabular-nums text-slate-800 dark:text-slate-100">
                  {data.ringkasan.terdaftar}
                </p>
              </div>
              <div className="rounded-[10px] bg-amber-50 p-3 dark:bg-amber-950/40">
                <p className="text-[11px] font-medium uppercase tracking-wide text-amber-800 dark:text-amber-300">
                  Revisi / Tolak
                </p>
                <p className="mt-0.5 text-[22px] font-bold tabular-nums text-amber-800 dark:text-amber-300">
                  {data.ringkasan.menunggu_revisi + data.ringkasan.ditolak}
                </p>
              </div>
            </div>
          </header>

          {/* Optional Collapsible Sisa Kuota */}
          {data.sisa_kuota.length > 0 && (
            <section className="overflow-hidden rounded-[14px] bg-white shadow-xs dark:bg-[#101E17] dark:shadow-[0_0_0_1px_rgba(134,239,172,0.1)]">
              <button
                type="button"
                onClick={() => setShowKuota((v) => !v)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#F2F2F7]/60 dark:hover:bg-[#162920]/60"
                aria-expanded={showKuota}
              >
                <div>
                  <h2 className="text-[14px] font-semibold">
                    Sisa Kuota per Cabang Lomba (Opsional)
                  </h2>
                  <p className="text-[12px] text-[#6B6B70] dark:text-[#9CAFA3]">
                    Klik untuk melihat jumlah slot terpakai dan tersisa bagi {data.label}.
                  </p>
                </div>
                {showKuota ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-[#6B6B70]" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-[#6B6B70]" aria-hidden="true" />
                )}
              </button>
              {showKuota && (
                <div className="divide-y divide-[#C6C6C8]/50 border-t border-[#C6C6C8]/50 dark:divide-[#1E3529] dark:border-[#1E3529]">
                  {data.sisa_kuota.map((cab) => (
                    <div key={cab.cabang_id} className="px-4 py-3 text-[13px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium">{cab.cabang_nama}</span>
                        {cab.opsi.length === 0 && (
                          <span className="text-[12px] tabular-nums text-[#6B6B70] dark:text-[#9CAFA3]">
                            Terpakai: <strong className="text-black dark:text-[#F0FDF4]">{cab.terpakai}</strong>
                            {cab.sisa !== null ? (
                              <>
                                {" "}· Sisa:{" "}
                                <strong
                                  className={
                                    cab.sisa === 0
                                      ? "text-red-600 dark:text-red-400"
                                      : "text-[#166534] dark:text-[#86EFAC]"
                                  }
                                >
                                  {cab.sisa}
                                </strong>
                              </>
                            ) : (
                              " · Tanpa batas"
                            )}
                          </span>
                        )}
                      </div>
                      {cab.opsi.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {cab.opsi.map((opt) => (
                            <span
                              key={opt.label}
                              className="inline-flex items-center gap-1 rounded-full bg-[#F2F2F7] px-2.5 py-0.5 text-[11px] tabular-nums dark:bg-[#0B1711]"
                            >
                              <span className="font-medium">{opt.label}:</span>
                              <span>{opt.terpakai} terpakai</span>
                              {opt.sisa !== null && (
                                <span
                                  className={
                                    opt.sisa === 0
                                      ? "font-semibold text-red-600 dark:text-red-400"
                                      : "font-semibold text-[#166534] dark:text-[#86EFAC]"
                                  }
                                >
                                  (sisa {opt.sisa})
                                </span>
                              )}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Filter & Search */}
          <section className="rounded-[14px] bg-white p-4 shadow-xs dark:bg-[#101E17] dark:shadow-[0_0_0_1px_rgba(134,239,172,0.1)]">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6B70] dark:text-[#9CAFA3]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama peserta, tim, cabang, kamar, atau kode..."
                aria-label="Cari peserta asrama"
                className="h-10 w-full rounded-[10px] border border-[#C6C6C8]/70 bg-[#F2F2F7]/70 pl-9 pr-3 text-[14px] outline-none transition-colors focus:border-[#15803D] focus:bg-white dark:border-[#1E3529] dark:bg-[#0B1711] dark:focus:border-[#4ADE80]"
              />
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {filterChips.map((chip) => {
                const active = statusFilter === chip.value;
                return (
                  <button
                    key={chip.value || "all"}
                    type="button"
                    onClick={() => setStatusFilter(chip.value)}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                      active
                        ? "bg-[#15803D] text-white dark:bg-[#4ADE80] dark:text-[#07110C]"
                        : "bg-[#F2F2F7] text-[#3A3A3C] hover:bg-[#E5E5EA] dark:bg-[#0B1711] dark:text-[#CBD5CE] dark:hover:bg-[#162920]"
                    }`}
                  >
                    <span>{chip.label}</span>
                    <span className="tabular-nums opacity-80">({chip.count})</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Tabel Peserta (Responsif Desktop & Mobile) */}
          <section className="overflow-hidden rounded-[14px] bg-white shadow-xs dark:bg-[#101E17] dark:shadow-[0_0_0_1px_rgba(134,239,172,0.1)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C6C6C8]/40 px-4 py-2.5 text-[12px] text-[#6B6B70] dark:border-[#1E3529] dark:text-[#9CAFA3]">
              <span>
                Menampilkan{" "}
                <strong className="font-semibold text-black tabular-nums dark:text-[#F0FDF4]">
                  {filteredPeserta.length}
                </strong>{" "}
                dari{" "}
                <strong className="font-semibold text-black tabular-nums dark:text-[#F0FDF4]">
                  {data.peserta.length}
                </strong>{" "}
                pendaftar
              </span>
              {filteredPeserta.length > 0 && (
                <span className="text-[11px]">
                  Ketuk baris untuk detail anggota & berkas
                </span>
              )}
            </div>

            {filteredPeserta.length === 0 ? (
              <div className="p-8 text-center text-[14px] text-[#6B6B70] dark:text-[#9CAFA3]">
                {data.peserta.length === 0
                  ? `Belum ada peserta yang terdaftar dari ${data.label}.`
                  : "Tidak ada peserta yang cocok dengan pencarian atau filter."}
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-[#C6C6C8]/50 bg-[#F2F2F7]/70 text-[11px] font-semibold uppercase tracking-wide text-[#6B6B70] dark:border-[#1E3529] dark:bg-[#0B1711] dark:text-[#9CAFA3]">
                        <th className="w-11 px-4 py-2.5 text-center">No</th>
                        <th className="whitespace-nowrap px-3 py-2.5">Kode</th>
                        <th className="px-3 py-2.5">Peserta / Tim</th>
                        <th className="px-3 py-2.5">Cabang Lomba</th>
                        <th className="whitespace-nowrap px-3 py-2.5">Kamar</th>
                        <th className="whitespace-nowrap px-3 py-2.5">Berkas</th>
                        <th className="whitespace-nowrap px-3 py-2.5">Status</th>
                        <th className="w-10 px-3 py-2.5" aria-label="Detail" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#C6C6C8]/40 dark:divide-[#1E3529]">
                      {filteredPeserta.map((item, idx) => {
                        const statusMeta = getStatusMeta(item.status);
                        const StatusIcon = statusMeta.icon;
                        const expanded = expandedIds.has(item.id);
                        const isTim = item.kategori === "tim";
                        const hasRevisiNote =
                          item.status === "menunggu_revisi" && Boolean(item.revisi_catatan);

                        return (
                          <React.Fragment key={item.id}>
                            <tr
                              onClick={() => toggleExpand(item.id)}
                              className={`cursor-pointer transition-colors hover:bg-[#F2F2F7]/60 dark:hover:bg-[#162920]/60 ${
                                expanded ? "bg-[#F2F2F7]/40 dark:bg-[#0B1711]/70" : ""
                              }`}
                            >
                              <td className="px-4 py-3 text-center text-[12px] tabular-nums text-[#6B6B70] dark:text-[#9CAFA3]">
                                {idx + 1}
                              </td>
                              <td className="whitespace-nowrap px-3 py-3">
                                <span className="font-mono-code rounded bg-[#F2F2F7] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#3A3A3C] dark:bg-[#0B1711] dark:text-[#CBD5CE]">
                                  {item.kode_pendaftaran}
                                </span>
                              </td>
                              <td className="px-3 py-3">
                                <div className="font-semibold leading-snug text-black dark:text-[#F0FDF4]">
                                  {item.nama_tim || item.nama_utama}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-[#6B6B70] dark:text-[#9CAFA3]">
                                  {item.nama_tim && <span>Ketua: {item.nama_utama}</span>}
                                  {isTim && item.anggota.length > 0 && (
                                    <span className="inline-flex items-center gap-1">
                                      <Users className="h-3 w-3" aria-hidden="true" />
                                      {item.anggota.length} orang
                                    </span>
                                  )}
                                  {!isTim && <span>NIS {item.nis_utama_masked}</span>}
                                </div>
                              </td>
                              <td className="px-3 py-3">
                                <div className="font-medium text-[#166534] dark:text-[#86EFAC]">
                                  {item.cabang_nama}
                                </div>
                                {item.kategori_pilihan && (
                                  <div className="mt-0.5 text-[11px] text-[#6B6B70] dark:text-[#9CAFA3]">
                                    {item.kategori_pilihan}
                                  </div>
                                )}
                              </td>
                              <td className="whitespace-nowrap px-3 py-3 text-[12px] text-[#3A3A3C] dark:text-[#CBD5CE]">
                                {item.asrama_utama}
                              </td>
                              <td className="whitespace-nowrap px-3 py-3">
                                <span
                                  className={`inline-flex items-center gap-1 text-[12px] font-medium ${
                                    item.berkas.lengkap
                                      ? "text-[#166534] dark:text-[#86EFAC]"
                                      : "text-amber-700 dark:text-amber-300"
                                  }`}
                                >
                                  {item.berkas.lengkap ? (
                                    <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  ) : (
                                    <FileWarning className="h-3.5 w-3.5" aria-hidden="true" />
                                  )}
                                  {item.berkas.lengkap ? "Lengkap" : "Belum"}
                                </span>
                              </td>
                              <td className="whitespace-nowrap px-3 py-3">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.className}`}
                                >
                                  <StatusIcon className="h-3 w-3" aria-hidden="true" />
                                  {statusMeta.label}
                                </span>
                                {hasRevisiNote && (
                                  <div className="mt-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                                    Ada catatan
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleExpand(item.id);
                                  }}
                                  aria-expanded={expanded}
                                  aria-label={
                                    expanded ? "Sembunyikan detail" : "Lihat detail"
                                  }
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#6B6B70] hover:bg-[#E5E5EA]/70 dark:text-[#9CAFA3] dark:hover:bg-[#1E3529]"
                                >
                                  {expanded ? (
                                    <ChevronUp className="h-4 w-4" aria-hidden="true" />
                                  ) : (
                                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                                  )}
                                </button>
                              </td>
                            </tr>
                            {expanded && (
                              <tr className="bg-[#F2F2F7]/50 dark:bg-[#0B1711]/80">
                                <td colSpan={8} className="px-6 py-3.5">
                                  <div className="grid gap-3 text-[12px] lg:grid-cols-2">
                                    <div className="space-y-2">
                                      <div>
                                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6B6B70] dark:text-[#9CAFA3]">
                                          Kelengkapan Berkas
                                        </p>
                                        <div className="mt-1 flex flex-wrap gap-2">
                                          <span
                                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                                              item.berkas.kts
                                                ? "bg-[#E3F1E8] text-[#166534] dark:bg-[#122D1E] dark:text-[#86EFAC]"
                                                : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                            }`}
                                          >
                                            KTS: {item.berkas.kts ? "✓ Ada" : "✕ Belum"}
                                          </span>
                                          {item.berkas.wajib_kk &&
                                            (item.berkas.kk ? (
                                              <button
                                                type="button"
                                                onClick={() => openMediaPreview(item, "kk")}
                                                className="inline-flex items-center gap-1 rounded-full bg-[#E3F1E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534] underline-offset-2 transition-colors hover:bg-[#CDE5D6] hover:underline dark:bg-[#122D1E] dark:text-[#86EFAC] dark:hover:bg-[#1A3D29]"
                                              >
                                                <Eye className="h-3 w-3" aria-hidden="true" />
                                                Lihat KK
                                              </button>
                                            ) : (
                                              <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                                KK: ✕ Belum
                                              </span>
                                            ))}
                                          {item.berkas.wajib_naskah &&
                                            (item.berkas.naskah ? (
                                              <button
                                                type="button"
                                                onClick={() => openMediaPreview(item, "naskah")}
                                                title={item.berkas.naskah_nama_file || undefined}
                                                className="inline-flex items-center gap-1 rounded-full bg-[#E3F1E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534] underline-offset-2 transition-colors hover:bg-[#CDE5D6] hover:underline dark:bg-[#122D1E] dark:text-[#86EFAC] dark:hover:bg-[#1A3D29]"
                                              >
                                                <Eye className="h-3 w-3" aria-hidden="true" />
                                                Lihat Naskah
                                              </button>
                                            ) : (
                                              <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                                Naskah: ✕ Belum
                                              </span>
                                            ))}
                                        </div>
                                      </div>

                                      <p className="text-[11px] text-[#6B6B70] dark:text-[#9CAFA3]">
                                        NIS Utama:{" "}
                                        <span className="font-mono-code text-black dark:text-[#F0FDF4]">
                                          {item.nis_utama_masked}
                                        </span>
                                        {item.created_at && (
                                          <> · Terdaftar {formatWaktu(item.created_at)}</>
                                        )}
                                      </p>

                                      {hasRevisiNote && (
                                        <div className="rounded-[8px] bg-amber-50 px-3 py-2 text-[12px] text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                                          <span className="font-semibold">
                                            Catatan panitia:
                                          </span>{" "}
                                          {item.revisi_catatan}
                                        </div>
                                      )}
                                    </div>

                                    {item.anggota.length > 0 && (
                                      <div>
                                        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#6B6B70] dark:text-[#9CAFA3]">
                                          Daftar Anggota ({item.anggota.length} orang)
                                        </p>
                                        <div className="overflow-hidden rounded-[8px] border border-[#C6C6C8]/50 bg-white dark:border-[#1E3529] dark:bg-[#101E17]">
                                          <table className="w-full text-[12px]">
                                            <tbody className="divide-y divide-[#C6C6C8]/40 dark:divide-[#1E3529]">
                                              {item.anggota.map((a) => (
                                                <tr key={`${item.id}-${a.urutan}`}>
                                                  <td className="px-2.5 py-1.5 font-medium">
                                                    {a.nama}
                                                    {a.peran && (
                                                      <span className="ml-1 text-[11px] font-normal text-[#6B6B70] dark:text-[#9CAFA3]">
                                                        ({a.peran})
                                                      </span>
                                                    )}
                                                  </td>
                                                  <td className="whitespace-nowrap px-2 py-1.5 text-[#6B6B70] dark:text-[#9CAFA3]">
                                                    {a.asrama}
                                                  </td>
                                                  <td className="whitespace-nowrap px-2 py-1.5 font-mono-code text-[11px] tabular-nums text-[#6B6B70] dark:text-[#9CAFA3]">
                                                    {a.nis_masked}
                                                  </td>
                                                  <td className="whitespace-nowrap px-2.5 py-1.5 text-right text-[11px]">
                                                    {a.has_kts ? (
                                                      <button
                                                        type="button"
                                                        onClick={() => openMediaPreview(item, "kts", a)}
                                                        className="inline-flex items-center gap-1 rounded-full bg-[#E3F1E8] px-2 py-0.5 font-semibold text-[#166534] transition-colors hover:bg-[#CDE5D6] dark:bg-[#122D1E] dark:text-[#86EFAC] dark:hover:bg-[#1A3D29]"
                                                      >
                                                        <Eye className="h-3 w-3" aria-hidden="true" />
                                                        Lihat KTS
                                                      </button>
                                                    ) : (
                                                      <span className="text-amber-700 dark:text-amber-300">
                                                        KTS ✕
                                                      </span>
                                                    )}
                                                  </td>
                                                </tr>
                                              ))}
                                            </tbody>
                                          </table>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Compact Table-List (tanpa scroll samping) */}
                <div className="divide-y divide-[#C6C6C8]/45 md:hidden dark:divide-[#1E3529]">
                  {filteredPeserta.map((item, idx) => {
                    const statusMeta = getStatusMeta(item.status);
                    const StatusIcon = statusMeta.icon;
                    const expanded = expandedIds.has(item.id);
                    const isTim = item.kategori === "tim";
                    const hasRevisiNote =
                      item.status === "menunggu_revisi" && Boolean(item.revisi_catatan);

                    return (
                      <div key={item.id}>
                        <button
                          type="button"
                          onClick={() => toggleExpand(item.id)}
                          aria-expanded={expanded}
                          className={`flex w-full items-start gap-2.5 px-3.5 py-3 text-left transition-colors active:bg-[#F2F2F7] dark:active:bg-[#162920] ${
                            expanded ? "bg-[#F2F2F7]/50 dark:bg-[#0B1711]/70" : ""
                          }`}
                        >
                          <span className="mt-0.5 w-5 shrink-0 text-center text-[11px] font-medium tabular-nums text-[#6B6B70] dark:text-[#9CAFA3]">
                            {idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <span className="truncate text-[14px] font-semibold leading-snug text-black dark:text-[#F0FDF4]">
                                {item.nama_tim || item.nama_utama}
                              </span>
                              <span
                                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusMeta.className}`}
                              >
                                <StatusIcon className="h-2.5 w-2.5" aria-hidden="true" />
                                {statusMeta.label}
                              </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-[#6B6B70] dark:text-[#9CAFA3]">
                              <span className="font-medium text-[#166534] dark:text-[#86EFAC]">
                                {item.cabang_nama}
                                {item.kategori_pilihan ? ` · ${item.kategori_pilihan}` : ""}
                              </span>
                              <span>·</span>
                              <span>{item.asrama_utama}</span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#6B6B70] dark:text-[#9CAFA3]">
                              <span className="font-mono-code tabular-nums">
                                {item.kode_pendaftaran}
                              </span>
                              {isTim && item.anggota.length > 0 && (
                                <span className="inline-flex items-center gap-0.5">
                                  <Users className="h-3 w-3" aria-hidden="true" />
                                  {item.anggota.length}
                                </span>
                              )}
                              <span
                                className={`inline-flex items-center gap-0.5 font-medium ${
                                  item.berkas.lengkap
                                    ? "text-[#166534] dark:text-[#86EFAC]"
                                    : "text-amber-700 dark:text-amber-300"
                                }`}
                              >
                                {item.berkas.lengkap ? (
                                  <FileCheck2 className="h-3 w-3" aria-hidden="true" />
                                ) : (
                                  <FileWarning className="h-3 w-3" aria-hidden="true" />
                                )}
                                {item.berkas.lengkap ? "Lengkap" : "Belum"}
                              </span>
                              {hasRevisiNote && (
                                <span className="font-medium text-amber-700 dark:text-amber-300">
                                  • Ada catatan
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="mt-1 shrink-0 text-[#6B6B70] dark:text-[#9CAFA3]">
                            {expanded ? (
                              <ChevronUp className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="h-4 w-4" aria-hidden="true" />
                            )}
                          </span>
                        </button>

                        {expanded && (
                          <div className="space-y-2.5 border-t border-[#C6C6C8]/30 bg-[#F2F2F7]/60 px-3.5 py-3 pl-10 text-[12px] dark:border-[#1E3529]/70 dark:bg-[#0B1711]/80">
                            <div className="flex flex-wrap gap-1.5 text-[11px]">
                              <span
                                className={`inline-flex items-center rounded-full px-2 py-0.5 font-medium ${
                                  item.berkas.kts
                                    ? "bg-[#E3F1E8] text-[#166534] dark:bg-[#122D1E] dark:text-[#86EFAC]"
                                    : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                }`}
                              >
                                KTS: {item.berkas.kts ? "✓" : "✕"}
                              </span>
                              {item.berkas.wajib_kk &&
                                (item.berkas.kk ? (
                                  <button
                                    type="button"
                                    onClick={() => openMediaPreview(item, "kk")}
                                    className="inline-flex items-center gap-1 rounded-full bg-[#E3F1E8] px-2.5 py-0.5 font-semibold text-[#166534] transition-colors active:bg-[#CDE5D6] dark:bg-[#122D1E] dark:text-[#86EFAC]"
                                  >
                                    <Eye className="h-3 w-3" aria-hidden="true" />
                                    Lihat KK
                                  </button>
                                ) : (
                                  <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                    KK: ✕
                                  </span>
                                ))}
                              {item.berkas.wajib_naskah &&
                                (item.berkas.naskah ? (
                                  <button
                                    type="button"
                                    onClick={() => openMediaPreview(item, "naskah")}
                                    title={item.berkas.naskah_nama_file || undefined}
                                    className="inline-flex items-center gap-1 rounded-full bg-[#E3F1E8] px-2.5 py-0.5 font-semibold text-[#166534] transition-colors active:bg-[#CDE5D6] dark:bg-[#122D1E] dark:text-[#86EFAC]"
                                  >
                                    <Eye className="h-3 w-3" aria-hidden="true" />
                                    Lihat Naskah
                                  </button>
                                ) : (
                                  <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                    Naskah: ✕
                                  </span>
                                ))}
                            </div>

                            {item.nama_tim && (
                              <p className="text-[11px] text-[#6B6B70] dark:text-[#9CAFA3]">
                                Ketua: <strong className="text-black dark:text-[#F0FDF4]">{item.nama_utama}</strong>
                              </p>
                            )}

                            <p className="text-[11px] text-[#6B6B70] dark:text-[#9CAFA3]">
                              NIS Utama:{" "}
                              <span className="font-mono-code text-black dark:text-[#F0FDF4]">
                                {item.nis_utama_masked}
                              </span>
                              {item.created_at && (
                                <> · {formatWaktu(item.created_at)}</>
                              )}
                            </p>

                            {item.anggota.length > 0 && (
                              <div className="space-y-1 rounded-[8px] border border-[#C6C6C8]/40 bg-white p-2 dark:border-[#1E3529] dark:bg-[#101E17]">
                                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#6B6B70] dark:text-[#9CAFA3]">
                                  Anggota ({item.anggota.length})
                                </p>
                                <ul className="divide-y divide-[#C6C6C8]/30 text-[11px] dark:divide-[#1E3529]">
                                  {item.anggota.map((a) => (
                                    <li
                                      key={`${item.id}-${a.urutan}`}
                                      className="flex items-center justify-between gap-2 py-1"
                                    >
                                      <span className="min-w-0 truncate">
                                        <strong className="font-medium">{a.nama}</strong>
                                        {a.peran ? ` (${a.peran})` : ""}
                                      </span>
                                      <span className="flex shrink-0 items-center gap-1.5 text-[#6B6B70] tabular-nums dark:text-[#9CAFA3]">
                                        <span>{a.asrama}</span>
                                        {a.has_kts ? (
                                          <button
                                            type="button"
                                            onClick={() => openMediaPreview(item, "kts", a)}
                                            className="inline-flex items-center gap-0.5 rounded-full bg-[#E3F1E8] px-2 py-0.5 text-[10.5px] font-semibold text-[#166534] active:bg-[#CDE5D6] dark:bg-[#122D1E] dark:text-[#86EFAC]"
                                          >
                                            <Eye className="h-2.5 w-2.5" aria-hidden="true" />
                                            KTS
                                          </button>
                                        ) : (
                                          <span className="text-amber-700 dark:text-amber-300">
                                            KTS ✕
                                          </span>
                                        )}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {hasRevisiNote && (
                              <div className="rounded-[8px] bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                                <span className="font-semibold">Catatan panitia:</span>{" "}
                                {item.revisi_catatan}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>

          <footer className="pb-4 pt-2 text-center text-[11px] leading-relaxed text-[#6B6B70] dark:text-[#9CAFA3]">
            Halaman ini bersifat baca-saja dan hanya menampilkan data serta berkas untuk{" "}
            {data.label}. Jika ada kesalahan data atau media, segera hubungi panitia dengan
            menyebutkan kode pendaftaran.
          </footer>
        </motion.div>

        <MediaPreviewModal
          target={mediaPreview}
          onClose={() => setMediaPreview(null)}
        />
      </div>
    </MotionConfig>
  );
}
