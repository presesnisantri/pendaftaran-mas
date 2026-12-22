import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { useTheme } from "next-themes";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Layers,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  Pencil,
  Plus,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Trash2,
  Trophy,
  Users,
  X,
} from "lucide-react";
import {
  isValidAsramaForDaerah,
  type AdminCabang,
  type PendaftaranRow,
  type WaContact,
} from "@/lib/api";
import { AnimateSelect } from "@/components/animate-ui/components/radix/select-dropdown";
import { Switch } from "@/components/animate-ui/components/radix/switch";
import { Button } from "@/components/animate-ui/components/buttons/button";
import {
  RippleButton,
  RippleButtonRipples,
} from "@/components/animate-ui/components/buttons/ripple";
import { SlidingNumber } from "@/components/animate-ui/primitives/texts/sliding-number";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AddDaerahRow,
  AnnouncementTextarea,
  AnnouncementWidget,
  CountdownWidget,
  DraftInput,
  DraftTextarea,
  ProgressRing,
  computeAsramaQuotaMap,
  type DaerahCabangCountItem,
  type DaerahCountItem,
} from "@/components/dashboard-widgets";

const ENTER_EASE = [0.22, 1, 0.36, 1] as const;

const STATUS_BADGE: Record<string, string> = {
  terdaftar:
    "bg-secondary text-secondary-foreground border-border",
  terverifikasi:
    "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
  ditolak:
    "bg-destructive/10 text-destructive border-destructive/25",
};

export interface AdminMobileDashboardProps {
  admin: { username: string; nama: string };
  activeSection: "peserta" | "cabang" | "narahubung" | "pengaturan";
  setActiveSection: React.Dispatch<
    React.SetStateAction<"peserta" | "cabang" | "narahubung" | "pengaturan">
  >;
  stats: {
    total_pendaftaran: number;
    total_peserta: number;
    status_counts: Array<{ status: string; total: number }>;
    per_daerah?: DaerahCountItem[];
    per_daerah_cabang?: DaerahCabangCountItem[];
  };
  cabangList: AdminCabang[];
  regList: PendaftaranRow[];
  allRegSnapshot: PendaftaranRow[];
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    onPageChange: (page: number) => void;
  };
  loading: boolean;
  filterDaerah: string;
  setFilterDaerah: (val: string) => void;
  filterCabang: string;
  setFilterCabang: (val: string) => void;
  filterStatus: string;
  setFilterStatus: (val: string) => void;
  searchQuery: string;
  setSearchQuery: (val: string) => void;
  cabangSearchQuery: string;
  setCabangSearchQuery: (val: string) => void;
  filteredCabangList: AdminCabang[];
  openDetail: (id: number) => void;
  openNewCabang: () => void;
  openEditCabang: (c: AdminCabang) => void;
  setConfirmDeleteCabangId: (id: number | null) => void;
  exportingExcel: boolean;
  setExportDialogOpen: (open: boolean) => void;
  // Settings
  judulAcara: string;
  setJudulAcara: (val: string) => void;
  pendaftaranDibuka: boolean;
  setPendaftaranDibuka: (val: boolean) => void;
  cetakKartuAktif: boolean;
  setCetakKartuAktif: (val: boolean) => void;
  wajibUploadKts: boolean;
  setWajibUploadKts: (val: boolean) => void;
  waAktif: boolean;
  setWaAktif: (val: boolean) => void;
  waContacts: WaContact[];
  setWaContacts: React.Dispatch<React.SetStateAction<WaContact[]>>;
  waPesan: string;
  setWaPesan: (val: string) => void;
  daerahList: string[];
  setDaerahList: React.Dispatch<React.SetStateAction<string[]>>;
  newDaerah: string;
  setNewDaerah: (val: string) => void;
  savingSettings: boolean;
  saveSettings: (e: React.FormEvent) => void;
  widgetCountdownAktif: boolean;
  setWidgetCountdownAktif: (val: boolean) => void;
  widgetCountdownTarget: string;
  setWidgetCountdownTarget: (val: string) => void;
  widgetPengumumanAktif: boolean;
  setWidgetPengumumanAktif: (val: boolean) => void;
  widgetPengumumanTeks: string;
  setWidgetPengumumanTeks: (val: string) => void;
  onAnnouncementDraftChange?: (val: string) => void;
  onJudulDraftChange?: (val: string) => void;
  onWaPesanDraftChange?: (val: string) => void;
  onDaerahDraftChange?: (idx: number, val: string) => void;
  onWaContactDraftChange?: (
    idx: number,
    field: "label" | "nomor" | "pesan",
    val: string
  ) => void;
  onAddDaerah?: (code: string) => boolean;
  toastMsg: string;
  notify: (msg: string) => void;
  onLogout: () => void;
  onNavigate: (path: string) => void;
}

function matchesDaerah(row: PendaftaranRow, daerah: string): boolean {
  const target = daerah.trim().toUpperCase();
  if (!target || target === "ALL") return true;
  if (row.daerah && row.daerah.trim().toUpperCase() === target) {
    return true;
  }
  const asrama = (row.asrama_utama || "").trim().toUpperCase();
  if (asrama === target) return true;
  return isValidAsramaForDaerah(row.asrama_utama || "", daerah);
}

function getInitials(nama: string): string {
  const parts = nama.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AD";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatAsramaTitle(code: string): string {
  const trimmed = code.trim();
  if (!trimmed) return "Asrama";
  if (/^asrama\b/i.test(trimmed)) return trimmed;
  return `Asrama ${trimmed}`;
}

export function AdminMobileDashboard(props: AdminMobileDashboardProps) {
  const {
    admin,
    activeSection,
    setActiveSection,
    stats,
    cabangList,
    regList,
    allRegSnapshot,
    pagination,
    loading,
    filterDaerah,
    setFilterDaerah,
    filterCabang,
    setFilterCabang,
    filterStatus,
    setFilterStatus,
    searchQuery,
    setSearchQuery,
    cabangSearchQuery,
    setCabangSearchQuery,
    filteredCabangList,
    openDetail,
    openNewCabang,
    openEditCabang,
    setConfirmDeleteCabangId,
    exportingExcel,
    setExportDialogOpen,
    judulAcara,
    setJudulAcara,
    pendaftaranDibuka,
    setPendaftaranDibuka,
    cetakKartuAktif,
    setCetakKartuAktif,
    wajibUploadKts,
    setWajibUploadKts,
    waAktif,
    setWaAktif,
    waContacts,
    setWaContacts,
    waPesan,
    setWaPesan,
    daerahList,
    setDaerahList,
    newDaerah,
    setNewDaerah,
    savingSettings,
    saveSettings,
    widgetCountdownAktif,
    setWidgetCountdownAktif,
    widgetCountdownTarget,
    setWidgetCountdownTarget,
    widgetPengumumanAktif,
    setWidgetPengumumanAktif,
    widgetPengumumanTeks,
    setWidgetPengumumanTeks,
    onAnnouncementDraftChange,
    onJudulDraftChange,
    onWaPesanDraftChange,
    onDaerahDraftChange,
    onWaContactDraftChange,
    onAddDaerah,
    toastMsg,
    notify,
    onLogout,
    onNavigate,
  } = props;

  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  // Screen 1 ("asrama") >> Screen 2/5 ("main")
  const [mobileView, setMobileView] = React.useState<"asrama" | "main">("asrama");
  const selectedAsrama = filterDaerah || "ALL";
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [daerahListOpen, setDaerahListOpen] = React.useState(false);
  const [waContactsOpen, setWaContactsOpen] = React.useState(true);

  // Per-asrama counts: prefer accurate server aggregation, fall back to client snapshot
  const asramaCounts = React.useMemo(() => {
    const map: Record<string, number> = {};
    if (stats.per_daerah && stats.per_daerah.length > 0) {
      const serverMap = new Map<string, number>();
      for (const row of stats.per_daerah) {
        const key = row.daerah.trim().toUpperCase();
        serverMap.set(key, (serverMap.get(key) ?? 0) + (row.total_pendaftaran || 0));
      }
      for (const d of daerahList) {
        map[d] = serverMap.get(d.trim().toUpperCase()) ?? 0;
      }
      return map;
    }
    const source = allRegSnapshot.length > 0 ? allRegSnapshot : regList;
    for (const d of daerahList) {
      map[d] = source.filter((r) => matchesDaerah(r, d)).length;
    }
    return map;
  }, [stats.per_daerah, allRegSnapshot, regList, daerahList]);

  // Per-asrama quota progress (0-100%)
  const asramaProgress = React.useMemo(
    () =>
      computeAsramaQuotaMap(cabangList, stats.per_daerah_cabang ?? []),
    [cabangList, stats.per_daerah_cabang]
  );

  // Filtered registrations for the selected Asrama
  const visibleRegs = React.useMemo(() => {
    if (selectedAsrama === "ALL") return regList;
    return regList.filter((r) => matchesDaerah(r, selectedAsrama));
  }, [regList, selectedAsrama]);

  // KPI metrics (global for "ALL", scoped to selected Asrama otherwise)
  const verifiedGlobal =
    stats.status_counts.find((s) => s.status === "terverifikasi")?.total ?? 0;

  const kpiPendaftaran =
    selectedAsrama === "ALL" ? stats.total_pendaftaran : visibleRegs.length;
  const kpiSantri =
    selectedAsrama === "ALL"
      ? stats.total_peserta
      : visibleRegs.reduce((sum, r) => sum + (r.jumlah_anggota ?? 1), 0);
  const kpiVerified =
    selectedAsrama === "ALL"
      ? verifiedGlobal
      : visibleRegs.filter((r) => r.status === "terverifikasi").length;

  const handleSelectAsrama = (code: string) => {
    setFilterDaerah(code === "ALL" ? "" : code);
    setActiveSection("peserta");
    setMobileView("main");
  };

  return (
    <div className="min-h-svh w-full bg-background text-foreground">
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            role="status"
            aria-live="polite"
            className="fixed inset-x-4 top-3 z-50 rounded-xl border bg-card px-4 py-3 text-sm font-medium text-card-foreground shadow-lg"
          >
            {toastMsg}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {mobileView === "asrama" ? (
          /* SCREEN 1: ANIMATED ENTRY >> DAFTAR ASRAMA */
          <motion.div
            key="screen-asrama"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -14 }}
            transition={{ duration: 0.28, ease: ENTER_EASE }}
            className="mx-auto flex min-h-svh max-w-md flex-col px-4 pb-8"
          >
            {/* Animated Intro Header */}
            <motion.header
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: 0.04, ease: ENTER_EASE }}
              className="pt-6 pb-4"
            >
              <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1">
                <ShieldCheck className="size-3.5 text-foreground" aria-hidden="true" />
                <span className="text-xs font-semibold">Panel Panitia Lomba</span>
              </div>
              <h1 className="text-2xl font-bold leading-8 tracking-tight text-balance">
                MAS Ke XIII — Pilih Asrama
              </h1>
              <p className="mt-1 text-sm text-muted-foreground text-pretty">
                Pantau pendaftaran dan verifikasi berkas
              </p>
            </motion.header>

            <main className="flex flex-1 flex-col gap-3">
              {/* Widgets: Pengumuman & Hitung Mundur (auto-hide when disabled/empty) */}
              <AnnouncementWidget
                enabled={widgetPengumumanAktif}
                text={widgetPengumumanTeks}
                className="p-3.5"
              />
              <CountdownWidget
                enabled={widgetCountdownAktif}
                target={widgetCountdownTarget}
                className="p-4"
              />

              {/* Featured Full-width "Semua Asrama" Card */}
              <motion.button
                type="button"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.26, delay: 0.08, ease: ENTER_EASE }}
                whileTap={{ scale: 0.98 }}
                onClick={() => handleSelectAsrama("ALL")}
                className="flex w-full items-center justify-between gap-3 rounded-xl bg-primary p-4 text-left text-primary-foreground shadow-sm"
              >
                <div className="flex items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-foreground/15 text-primary-foreground">
                    <Layers className="size-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold leading-tight">
                      Semua Asrama
                    </h2>
                    <p className="mt-0.5 text-xs opacity-85 tabular-nums">
                      {stats.total_pendaftaran} Total Pendaftaran
                    </p>
                  </div>
                </div>
                <ArrowRight className="size-5 shrink-0" aria-hidden="true" />
              </motion.button>

              {/* 2-Column Dormitory Grid */}
              <section
                aria-label="Daftar Asrama"
                className="grid grid-cols-2 items-stretch gap-3"
              >
                {daerahList.map((code, idx) => (
                  <motion.button
                    key={code}
                    type="button"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.24,
                      delay: 0.12 + Math.min(idx, 10) * 0.035,
                      ease: ENTER_EASE,
                    }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => handleSelectAsrama(code)}
                    className="flex h-full items-center justify-between gap-2 rounded-xl border bg-card p-4 text-left shadow-xs transition-colors hover:border-primary"
                  >
                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
                      <span className="truncate text-base font-semibold text-card-foreground">
                        {formatAsramaTitle(code)}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-foreground">
                          {asramaCounts[code] ?? 0}
                        </span>
                        <span className="text-xs text-muted-foreground">Peserta</span>
                      </div>
                    </div>
                    <ProgressRing
                      value={
                        asramaProgress.totalQuota > 0
                          ? (asramaProgress.pctByDaerah.get(
                              code.trim().toUpperCase()
                            ) ?? 0)
                          : 0
                      }
                      size={44}
                    />
                  </motion.button>
                ))}
              </section>
            </main>
          </motion.div>
        ) : (
          /* SCREEN 2 & SCREEN 5: HALAMAN UTAMA (PESERTA / CABANG / PENGATURAN) */
          <motion.div
            key={`screen-main-${activeSection}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.26, ease: ENTER_EASE }}
            className="mx-auto flex min-h-svh max-w-md flex-col px-4 pb-24"
          >
            {activeSection === "peserta" ? (
              <div className="sticky top-0 z-30 flex items-center justify-start bg-background/95 py-3 backdrop-blur-sm">
                <button
                  type="button"
                  onClick={() => setMobileView("asrama")}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border bg-card px-3.5 text-xs font-medium text-card-foreground shadow-xs transition-transform active:scale-95"
                >
                  <ArrowLeft className="size-4 text-muted-foreground" aria-hidden="true" />
                  <span className="max-w-[140px] truncate">
                    {selectedAsrama === "ALL"
                      ? "Semua Asrama"
                      : formatAsramaTitle(selectedAsrama)}
                  </span>
                </button>
              </div>
            ) : (
              <div className="pt-4" />
            )}

            {activeSection === "peserta" ? (
              <>
                <header className="pt-1 pb-3">
                  <h1 className="text-xl font-bold tracking-tight">
                    Peserta &amp; Berkas
                  </h1>
                </header>

                <main className="flex flex-1 flex-col gap-4">
                  {/* Compact 3-Column KPI Strip */}
                  <section
                    aria-label="Ringkasan Pendaftaran"
                    className="grid grid-cols-3 items-stretch gap-2"
                  >
                    <article className="flex flex-col justify-between gap-1 rounded-xl border bg-card p-3 shadow-xs">
                      <span className="text-[11px] font-semibold leading-tight text-muted-foreground">
                        Pendaftaran
                      </span>
                      <div className="text-xl font-bold tabular-nums tracking-tight">
                        <SlidingNumber number={kpiPendaftaran} thousandSeparator="." />
                      </div>
                    </article>

                    <article className="flex flex-col justify-between gap-1 rounded-xl border bg-card p-3 shadow-xs">
                      <span className="text-[11px] font-semibold leading-tight text-muted-foreground">
                        Total Santri
                      </span>
                      <div className="text-xl font-bold tabular-nums tracking-tight">
                        <SlidingNumber number={kpiSantri} thousandSeparator="." />
                      </div>
                    </article>

                    <article className="flex flex-col justify-between gap-1 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 shadow-xs">
                      <span className="text-[11px] font-semibold leading-tight text-emerald-700 dark:text-emerald-400">
                        Terverifikasi
                      </span>
                      <div className="text-xl font-bold tabular-nums tracking-tight text-emerald-700 dark:text-emerald-400">
                        <SlidingNumber number={kpiVerified} thousandSeparator="." />
                      </div>
                    </article>
                  </section>

                  {/* Search & Filter Area */}
                  <section aria-label="Pencarian dan Filter" className="flex flex-col gap-2">
                    <div className="relative w-full">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <Input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari nama, NIS, asrama, kode..."
                        aria-label="Cari pendaftaran"
                        className="min-h-[44px] pl-9"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <AnimateSelect
                        ariaLabel="Filter cabang lomba"
                        value={filterCabang}
                        onValueChange={setFilterCabang}
                        className="min-h-[44px] w-full"
                        options={[
                          { value: "", label: "Semua Cabang" },
                          ...cabangList.map((c) => ({
                            value: String(c.id),
                            label: c.nama,
                          })),
                        ]}
                      />
                      <AnimateSelect
                        ariaLabel="Filter status verifikasi"
                        value={filterStatus}
                        onValueChange={setFilterStatus}
                        className="min-h-[44px] w-full"
                        options={[
                          { value: "", label: "Semua Status" },
                          { value: "terdaftar", label: "Terdaftar" },
                          { value: "terverifikasi", label: "Terverifikasi" },
                          { value: "ditolak", label: "Ditolak" },
                        ]}
                      />
                    </div>

                    <RippleButton
                      type="button"
                      variant="outline"
                      onClick={() => setExportDialogOpen(true)}
                      disabled={exportingExcel}
                      className="min-h-[44px] w-full"
                    >
                      <FileSpreadsheet className="size-4" aria-hidden="true" />
                      {exportingExcel ? "Mengekspor..." : "Ekspor Excel (.xlsx)"}
                      <RippleButtonRipples />
                    </RippleButton>
                  </section>

                  {/* Registration Cards List */}
                  <section aria-label="Daftar Pendaftaran" className="flex flex-col gap-3">
                    {loading ? (
                      <>
                        <Skeleton className="h-36 w-full rounded-xl" />
                        <Skeleton className="h-36 w-full rounded-xl" />
                        <Skeleton className="h-36 w-full rounded-xl" />
                      </>
                    ) : visibleRegs.length === 0 ? (
                      <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
                        Belum ada data pendaftaran yang sesuai filter.
                      </div>
                    ) : (
                      visibleRegs.map((row) => (
                        <article
                          key={row.id}
                          className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs"
                        >
                          <header className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex flex-col gap-0.5">
                              <span className="text-xs font-medium text-muted-foreground tabular-nums">
                                {row.kode_pendaftaran}
                              </span>
                              <h2 className="truncate text-base font-semibold leading-snug">
                                {row.nama_tim
                                  ? `${row.nama_tim} (${row.nama_utama})`
                                  : row.nama_utama}
                              </h2>
                            </div>
                            <span
                              className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${
                                STATUS_BADGE[row.status] || STATUS_BADGE.terdaftar
                              }`}
                            >
                              {row.status}
                            </span>
                          </header>

                          <div className="flex flex-col gap-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm text-foreground">
                                {row.cabang_nama}
                              </span>
                              {row.kategori_pilihan && (
                                <span className="inline-flex items-center rounded-full border border-blue-500/25 bg-blue-500/10 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                                  {row.kategori_pilihan}
                                </span>
                              )}
                              {row.kategori === "tim" && (
                                <span className="inline-flex items-center rounded-full border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-semibold text-cyan-700 dark:text-cyan-400">
                                  Tim ({row.jumlah_anggota ?? 1})
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {row.asrama_utama} • NIS{" "}
                              <span className="font-medium text-foreground tabular-nums">
                                {row.nis_utama}
                              </span>
                            </p>
                          </div>

                          <footer>
                            <RippleButton
                              type="button"
                              variant="outline"
                              onClick={() => openDetail(row.id)}
                              className="min-h-[44px] w-full"
                            >
                              <Eye className="size-4" aria-hidden="true" />
                              Detail &amp; Media
                              <RippleButtonRipples />
                            </RippleButton>
                          </footer>
                        </article>
                      ))
                    )}
                    {!loading && pagination && pagination.total > 0 && (
                      <div className="flex flex-col gap-2 rounded-xl border bg-card p-3 text-xs text-muted-foreground">
                        <div className="text-center tabular-nums">
                          Menampilkan{" "}
                          <strong className="font-medium text-foreground">
                            {(pagination.page - 1) * pagination.limit + 1}–
                            {Math.min(pagination.page * pagination.limit, pagination.total)}
                          </strong>{" "}
                          dari{" "}
                          <strong className="font-medium text-foreground">
                            {pagination.total}
                          </strong>{" "}
                          pendaftaran
                        </div>
                        {pagination.totalPages > 1 && (
                          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                            <RippleButton
                              type="button"
                              variant="outline"
                              disabled={pagination.page <= 1}
                              onClick={() => pagination.onPageChange(pagination.page - 1)}
                              className="min-h-[44px]"
                            >
                              <ChevronLeft className="size-4" aria-hidden="true" /> Sebelumnya
                              <RippleButtonRipples />
                            </RippleButton>
                            <span className="px-2 font-semibold text-foreground tabular-nums">
                              {pagination.page}/{pagination.totalPages}
                            </span>
                            <RippleButton
                              type="button"
                              variant="outline"
                              disabled={pagination.page >= pagination.totalPages}
                              onClick={() => pagination.onPageChange(pagination.page + 1)}
                              className="min-h-[44px]"
                            >
                              Berikutnya <ChevronRight className="size-4" aria-hidden="true" />
                              <RippleButtonRipples />
                            </RippleButton>
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                </main>
              </>
            ) : (
              /* SCREEN 5: CABANG & PENGATURAN */
              <>
                <header className="flex flex-col gap-3 pt-1 pb-4">
                  <h1 className="text-xl font-bold tracking-tight">
                    {activeSection === "cabang"
                      ? "Cabang Lomba"
                      : activeSection === "narahubung"
                      ? "Narahubung"
                      : "Pengaturan"}
                  </h1>
                  <div
                    role="tablist"
                    aria-label="Bagian Manajemen"
                    className="grid grid-cols-3 rounded-lg border bg-muted p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeSection === "cabang"}
                      onClick={() => setActiveSection("cabang")}
                      className={`min-h-[40px] rounded-md px-2 text-xs font-semibold transition-all ${
                        activeSection === "cabang"
                          ? "bg-card text-card-foreground shadow-xs"
                          : "text-muted-foreground"
                      }`}
                    >
                      Cabang
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeSection === "narahubung"}
                      onClick={() => setActiveSection("narahubung")}
                      className={`min-h-[40px] rounded-md px-2 text-xs font-semibold transition-all ${
                        activeSection === "narahubung"
                          ? "bg-card text-card-foreground shadow-xs"
                          : "text-muted-foreground"
                      }`}
                    >
                      Narahubung
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeSection === "pengaturan"}
                      onClick={() => setActiveSection("pengaturan")}
                      className={`min-h-[40px] rounded-md px-2 text-xs font-semibold transition-all ${
                        activeSection === "pengaturan"
                          ? "bg-card text-card-foreground shadow-xs"
                          : "text-muted-foreground"
                      }`}
                    >
                      Pengaturan
                    </button>
                  </div>
                </header>

                <main className="flex flex-1 flex-col gap-4">
                  {activeSection === "cabang" ? (
                    <section className="flex flex-col gap-3">
                      <RippleButton
                        type="button"
                        onClick={openNewCabang}
                        className="min-h-[44px] w-full"
                      >
                        <Plus className="size-4" aria-hidden="true" />
                        Tambah Cabang
                        <RippleButtonRipples />
                      </RippleButton>

                      {cabangList.length > 0 && (
                        <search aria-label="Pencarian cabang lomba" className="flex flex-col gap-1.5">
                          <div className="relative w-full">
                            <Search
                              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                              aria-hidden="true"
                            />
                            <Input
                              type="search"
                              value={cabangSearchQuery}
                              onChange={(e) => setCabangSearchQuery(e.target.value)}
                              placeholder="Cari cabang..."
                              aria-label="Cari cabang lomba"
                              className="min-h-[44px] pl-9"
                            />
                          </div>
                          {cabangSearchQuery.trim() && (
                            <p className="px-0.5 text-xs text-muted-foreground tabular-nums">
                              {filteredCabangList.length} dari {cabangList.length} cabang
                            </p>
                          )}
                        </search>
                      )}

                      {cabangList.length === 0 ? (
                        <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
                          Belum ada cabang lomba. Tap &ldquo;Tambah Cabang&rdquo; untuk memulai.
                        </div>
                      ) : filteredCabangList.length === 0 ? (
                        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed bg-card p-6 text-center">
                          <p className="text-sm text-muted-foreground">
                            Tidak ada cabang lomba yang cocok dengan{" "}
                            <span className="font-medium text-foreground">
                              &ldquo;{cabangSearchQuery.trim()}&rdquo;
                            </span>
                            .
                          </p>
                          <RippleButton
                            type="button"
                            variant="outline"
                            onClick={() => setCabangSearchQuery("")}
                            className="min-h-[44px]"
                          >
                            Reset Pencarian
                            <RippleButtonRipples />
                          </RippleButton>
                        </div>
                      ) : (
                        filteredCabangList.map((c) => (
                          <article
                            key={c.id}
                            className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex flex-col gap-1">
                                <h2 className="text-base font-semibold leading-snug">
                                  {c.nama}
                                </h2>
                                <span
                                  className={`inline-flex self-start items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${
                                    c.aktif === 1
                                      ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                      : "border-border bg-muted text-muted-foreground"
                                  }`}
                                >
                                  {c.aktif === 1 ? "Aktif" : "Nonaktif"}
                                </span>
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  aria-label={`Edit ${c.nama}`}
                                  onClick={() => openEditCabang(c)}
                                  className="inline-flex size-[44px] items-center justify-center rounded-lg border bg-card text-foreground transition-colors hover:bg-muted active:scale-95"
                                >
                                  <Pencil className="size-4" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Hapus ${c.nama}`}
                                  onClick={() => setConfirmDeleteCabangId(c.id)}
                                  className="inline-flex size-[44px] items-center justify-center rounded-lg border border-destructive/25 bg-destructive/10 text-destructive transition-colors active:scale-95"
                                >
                                  <Trash2 className="size-4" />
                                </button>
                              </div>
                            </div>

                            <p className="text-xs text-muted-foreground text-pretty">
                              {c.deskripsi || "Tidak ada deskripsi."}
                            </p>

                            <div className="flex flex-wrap gap-1.5">
                              {c.kategori_opsi && (
                                <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                  {c.kategori_opsi}
                                </span>
                              )}
                              {c.kategori === "tim" && c.peran_anggota_opsi && (
                                <span className="rounded-full border border-cyan-500/25 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-700 dark:text-cyan-400">
                                  Peran: {c.peran_anggota_opsi}
                                </span>
                              )}
                              <span className="rounded-full border border-cyan-500/25 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-700 dark:text-cyan-400">
                                {c.kategori === "tim"
                                  ? `Tim (Maks ${c.max_anggota})`
                                  : "Individu"}
                              </span>
                              {c.wajib_naskah === 1 && (
                                <span className="rounded-full border border-blue-500/25 bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                                  Wajib Naskah
                                </span>
                              )}
                              <span className="rounded-full border border-purple-500/25 bg-purple-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-purple-700 dark:text-purple-400">
                                {c.batas_daerah === 0
                                  ? "Kuota Bebas"
                                  : `Kuota ${c.batas_daerah}/Daerah`}
                              </span>
                            </div>
                          </article>
                        ))
                      )}
                    </section>
                  ) : activeSection === "narahubung" ? (
                    <form onSubmit={saveSettings} className="flex flex-col gap-4">
                      {/* Floating WhatsApp Narahubung Card */}
                      <article className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-xs">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <label htmlFor="m_sw_wa" className="text-base font-semibold">
                              Floating WhatsApp Narahubung
                            </label>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              Tombol WhatsApp melayang di form publik.
                            </p>
                          </div>
                          <Switch
                            id="m_sw_wa"
                            checked={waAktif}
                            onCheckedChange={setWaAktif}
                          />
                        </div>

                        <div className="border-t pt-3">
                          <button
                            type="button"
                            onClick={() => setWaContactsOpen((prev) => !prev)}
                            aria-expanded={waContactsOpen}
                            aria-controls="m-wa-contacts-panel"
                            className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-md text-left"
                          >
                            <div className="flex items-center gap-2">
                              <h3 className="text-sm font-semibold">
                                Daftar Nomor Narahubung
                              </h3>
                              <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                                {waContacts.length}
                              </span>
                            </div>
                            <ChevronDown
                              className={`size-4 shrink-0 text-muted-foreground transition-transform duration-200 ${
                                waContactsOpen ? "rotate-180" : ""
                              }`}
                            />
                          </button>

                          <div
                            id="m-wa-contacts-panel"
                            aria-hidden={!waContactsOpen}
                            inert={!waContactsOpen ? true : undefined}
                            className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                              waContactsOpen
                                ? "grid-rows-[1fr] opacity-100"
                                : "grid-rows-[0fr] opacity-0"
                            }`}
                          >
                            <div className="overflow-hidden">
                              <div className="space-y-3 pt-2">
                                {waContacts.map((contact, idx) => (
                                  <div
                                    key={idx}
                                    className="space-y-3 rounded-lg border bg-muted/30 p-3"
                                  >
                                    <div className="flex items-center justify-between">
                                      <span className="text-xs font-medium text-muted-foreground">
                                        Narahubung #{idx + 1}
                                      </span>
                                      {waContacts.length > 1 && (
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="sm"
                                          className="h-8 px-2 text-destructive hover:text-destructive"
                                          onClick={() =>
                                            setWaContacts((prev) =>
                                              prev.filter((_, i) => i !== idx)
                                            )
                                          }
                                        >
                                          <Trash2 className="mr-1 size-3.5" />
                                          Hapus
                                        </Button>
                                      )}
                                    </div>

                                    <div>
                                      <label
                                        htmlFor={`m_wa_label_${idx}`}
                                        className="block text-xs font-medium text-muted-foreground"
                                      >
                                        Label Narahubung
                                      </label>
                                      <DraftInput
                                        id={`m_wa_label_${idx}`}
                                        type="text"
                                        maxLength={40}
                                        placeholder="Misal: Admin Putra"
                                        value={contact.label}
                                        onDraftChange={(val) =>
                                          onWaContactDraftChange?.(idx, "label", val)
                                        }
                                        onCommit={(val) =>
                                          setWaContacts((prev) =>
                                            prev.map((item, i) =>
                                              i === idx ? { ...item, label: val } : item
                                            )
                                          )
                                        }
                                        className="mt-1 min-h-[44px]"
                                      />
                                    </div>

                                    <div>
                                      <label
                                        htmlFor={`m_wa_nomor_${idx}`}
                                        className="block text-xs font-medium text-muted-foreground"
                                      >
                                        Nomor WhatsApp
                                      </label>
                                      <DraftInput
                                        id={`m_wa_nomor_${idx}`}
                                        type="tel"
                                        inputMode="numeric"
                                        placeholder="Contoh: 081234567890"
                                        value={contact.nomor}
                                        onDraftChange={(val) =>
                                          onWaContactDraftChange?.(idx, "nomor", val)
                                        }
                                        onCommit={(val) =>
                                          setWaContacts((prev) =>
                                            prev.map((item, i) =>
                                              i === idx ? { ...item, nomor: val } : item
                                            )
                                          )
                                        }
                                        className="mt-1 min-h-[44px] tabular-nums"
                                      />
                                    </div>

                                    <div>
                                      <label
                                        htmlFor={`m_wa_pesan_${idx}`}
                                        className="block text-xs font-medium text-muted-foreground"
                                      >
                                        Pesan Khusus (Opsional)
                                      </label>
                                      <DraftInput
                                        id={`m_wa_pesan_${idx}`}
                                        type="text"
                                        maxLength={300}
                                        placeholder="Kosongkan untuk pesan default"
                                        value={contact.pesan || ""}
                                        onDraftChange={(val) =>
                                          onWaContactDraftChange?.(idx, "pesan", val)
                                        }
                                        onCommit={(val) =>
                                          setWaContacts((prev) =>
                                            prev.map((item, i) =>
                                              i === idx ? { ...item, pesan: val } : item
                                            )
                                          )
                                        }
                                        className="mt-1 min-h-[44px]"
                                      />
                                    </div>
                                  </div>
                                ))}

                                <Button
                                  type="button"
                                  variant="outline"
                                  disabled={waContacts.length >= 10}
                                  className="min-h-[44px] w-full"
                                  onClick={() => {
                                    setWaContacts((prev) => [
                                      ...prev,
                                      {
                                        label: `Narahubung ${prev.length + 1}`,
                                        nomor: "",
                                        pesan: "",
                                      },
                                    ]);
                                    setWaContactsOpen(true);
                                  }}
                                >
                                  <Plus className="mr-1.5 size-4" />
                                  Tambah Narahubung
                                </Button>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="border-t pt-3">
                          <label
                            htmlFor="m_wa_pesan_default"
                            className="block text-xs font-medium text-muted-foreground"
                          >
                            Pesan Otomatis Default (Opsional)
                          </label>
                          <DraftTextarea
                            id="m_wa_pesan_default"
                            rows={3}
                            maxLength={300}
                            value={waPesan}
                            onDraftChange={onWaPesanDraftChange}
                            onCommit={setWaPesan}
                          />
                        </div>
                      </article>

                      <RippleButton
                        type="submit"
                        disabled={savingSettings}
                        className="min-h-[44px] w-full"
                      >
                        {savingSettings ? "Menyimpan..." : "Simpan Narahubung"}
                        <RippleButtonRipples />
                      </RippleButton>
                    </form>
                  ) : (
                    <form onSubmit={saveSettings} className="flex flex-col gap-4">
                      {/* Pengaturan Sistem Card */}
                      <article className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-xs">
                        <div>
                          <h2 className="text-base font-semibold">Pengaturan Sistem</h2>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Informasi acara dan fitur pendaftaran publik.
                          </p>
                        </div>

                        <div>
                          <label
                            htmlFor="m_judul_acara"
                            className="block text-xs font-medium"
                          >
                            Judul Acara
                          </label>
                          <DraftInput
                            id="m_judul_acara"
                            type="text"
                            required
                            value={judulAcara}
                            onDraftChange={onJudulDraftChange}
                            onCommit={setJudulAcara}
                            className="mt-1.5 min-h-[44px]"
                          />
                        </div>

                        <div className="flex flex-col gap-2.5">
                          <div className="flex min-h-[44px] items-center justify-between gap-4 rounded-lg border px-3.5 py-2.5">
                            <label htmlFor="m_sw_open" className="text-sm font-medium">
                              Buka Pendaftaran Publik
                            </label>
                            <Switch
                              id="m_sw_open"
                              checked={pendaftaranDibuka}
                              onCheckedChange={setPendaftaranDibuka}
                            />
                          </div>

                          <div className="flex min-h-[44px] items-center justify-between gap-4 rounded-lg border px-3.5 py-2.5">
                            <label htmlFor="m_sw_cetak" className="text-sm font-medium">
                              Cetak Bukti PDF
                            </label>
                            <Switch
                              id="m_sw_cetak"
                              checked={cetakKartuAktif}
                              onCheckedChange={setCetakKartuAktif}
                            />
                          </div>

                          <div className="flex min-h-[44px] items-center justify-between gap-4 rounded-lg border px-3.5 py-2.5">
                            <div>
                              <label htmlFor="m_sw_wajib_kts" className="text-sm font-medium">
                                Wajib Upload Foto KTS
                              </label>
                              <p className="text-[11px] text-muted-foreground">
                                Bukti foto santri aktif di form daftar.
                              </p>
                            </div>
                            <Switch
                              id="m_sw_wajib_kts"
                              checked={wajibUploadKts}
                              onCheckedChange={setWajibUploadKts}
                            />
                          </div>
                        </div>
                      </article>

                      {/* Daftar Asrama Card (collapsible) */}
                      <article className="flex flex-col rounded-xl border bg-card p-4 shadow-xs">
                        <button
                          type="button"
                          onClick={() => setDaerahListOpen((prev) => !prev)}
                          aria-expanded={daerahListOpen}
                          aria-controls="m-daerah-list-panel"
                          className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-md text-left"
                        >
                          <div className="flex items-center gap-2">
                            <h2 className="text-base font-semibold">Daftar Asrama</h2>
                            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                              {daerahList.length} asrama
                            </span>
                          </div>
                          <ChevronDown
                            className={`size-4 shrink-0 text-muted-foreground transition-transform duration-200 ${
                              daerahListOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>

                        <div
                          id="m-daerah-list-panel"
                          aria-hidden={!daerahListOpen}
                          inert={!daerahListOpen ? true : undefined}
                          className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                            daerahListOpen
                              ? "grid-rows-[1fr] opacity-100"
                              : "grid-rows-[0fr] opacity-0"
                          }`}
                        >
                          <div className="overflow-hidden">
                            <div className="space-y-3 pt-2">
                              <div className="grid grid-cols-1 gap-2">
                                {daerahList.map((item, idx) => (
                                  <div key={idx} className="flex items-center gap-1.5">
                                    <DraftInput
                                      type="text"
                                      maxLength={20}
                                      value={item}
                                      aria-label={`Kode asrama ke-${idx + 1}`}
                                      transform={(v) => v.toUpperCase()}
                                      onDraftChange={(val) => onDaerahDraftChange?.(idx, val)}
                                      onCommit={(val) =>
                                        setDaerahList((prev) =>
                                          prev.map((d, i) => (i === idx ? val : d))
                                        )
                                      }
                                      className="min-h-[44px] flex-1 font-medium uppercase"
                                    />
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      disabled={daerahList.length <= 1}
                                      aria-label={`Hapus asrama ${item || idx + 1}`}
                                      className="size-[44px] shrink-0 text-destructive hover:text-destructive"
                                      onClick={() =>
                                        setDaerahList((prev) =>
                                          prev.filter((_, i) => i !== idx)
                                        )
                                      }
                                    >
                                      <Trash2 className="size-4" />
                                    </Button>
                                  </div>
                                ))}
                              </div>

                              <div className="flex items-center gap-2 pt-1">
                                <AddDaerahRow
                                  disabled={daerahList.length >= 40}
                                  placeholder="Tambah asrama (misal: H)"
                                  inputClassName="min-h-[44px] flex-1 uppercase"
                                  buttonClassName="min-h-[44px] shrink-0"
                                  buttonSize="default"
                                  iconClassName="mr-1 size-4"
                                  onAdd={(code) => {
                                    if (onAddDaerah) return onAddDaerah(code);
                                    if (
                                      daerahList.some((d) => d.trim().toUpperCase() === code)
                                    ) {
                                      notify(`Asrama "${code}" sudah ada.`);
                                      return false;
                                    }
                                    setDaerahList((prev) => [...prev, code]);
                                    return true;
                                  }}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      </article>

                      {/* Widget Pengumuman Singkat */}
                      <article className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs">
                        <div className="flex min-h-[44px] items-center justify-between gap-4">
                          <div>
                            <label
                              htmlFor="m_sw_widget_pengumuman"
                              className="text-sm font-semibold"
                            >
                              Widget Pengumuman Singkat
                            </label>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              Tampil di Beranda, mobile &amp; form publik.
                            </p>
                          </div>
                          <Switch
                            id="m_sw_widget_pengumuman"
                            checked={widgetPengumumanAktif}
                            onCheckedChange={setWidgetPengumumanAktif}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="m_widget_pengumuman_teks"
                            className="block text-xs font-medium text-muted-foreground"
                          >
                            Isi Pengumuman
                          </label>
                          <AnnouncementTextarea
                            id="m_widget_pengumuman_teks"
                            value={widgetPengumumanTeks}
                            onChange={setWidgetPengumumanTeks}
                            onDraftChange={onAnnouncementDraftChange}
                          />
                        </div>
                      </article>

                      {/* Widget Hitung Mundur Penutupan */}
                      <article className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs">
                        <div className="flex min-h-[44px] items-center justify-between gap-4">
                          <div>
                            <label
                              htmlFor="m_sw_widget_countdown"
                              className="text-sm font-semibold"
                            >
                              Widget Hitung Mundur
                            </label>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              Sisa waktu di Beranda, mobile &amp; form publik.
                            </p>
                          </div>
                          <Switch
                            id="m_sw_widget_countdown"
                            checked={widgetCountdownAktif}
                            onCheckedChange={setWidgetCountdownAktif}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="m_widget_countdown_target"
                            className="block text-xs font-medium text-muted-foreground"
                          >
                            Tanggal &amp; Jam Batas Penutupan
                          </label>
                          <Input
                            id="m_widget_countdown_target"
                            type="datetime-local"
                            value={widgetCountdownTarget}
                            onChange={(e) => setWidgetCountdownTarget(e.target.value)}
                            className="mt-1.5 min-h-[44px]"
                          />
                        </div>
                      </article>

                      <RippleButton
                        type="submit"
                        disabled={savingSettings}
                        className="min-h-[44px] w-full"
                      >
                        {savingSettings ? "Menyimpan..." : "Simpan Pengaturan"}
                        <RippleButtonRipples />
                      </RippleButton>
                    </form>
                  )}
                </main>
              </>
            )}

            {/* Bottom Compact Menu Trigger Bar */}
            <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                className="pointer-events-auto inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-lg transition-transform duration-150 active:scale-95"
              >
                <Menu className="size-4" aria-hidden="true" />
                <span>Menu Panel</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SCREEN 3: SLIDE-UP MENU SHEET */}
      <AnimatePresence>
        {menuOpen && (
          <>
            <motion.button
              type="button"
              aria-label="Tutup menu"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: ENTER_EASE }}
              onClick={() => setMenuOpen(false)}
              className="fixed inset-0 z-40 bg-black/45 will-change-[opacity]"
            />

            <motion.section
              role="dialog"
              aria-modal="true"
              aria-label="Menu Navigasi Panel Panitia"
              initial={{ y: "100%" }}
              animate={{ y: 0, transition: { duration: 0.24, ease: ENTER_EASE } }}
              exit={{ y: "100%", transition: { duration: 0.18, ease: [0.4, 0, 1, 1] } }}
              className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[85dvh] max-w-md flex-col gap-5 overflow-y-auto overscroll-contain rounded-t-2xl border-t bg-card px-4 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-card-foreground shadow-xl transform-gpu will-change-transform"
            >
              {/* Drag Handle */}
              <div className="flex justify-center">
                <span className="h-1 w-10 rounded-full bg-border" />
              </div>

              {/* Brand Header */}
              <header className="flex items-center justify-between gap-3 border-b pb-4">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                    <Shield className="size-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold leading-tight">MAS Admin</h2>
                    <p className="text-xs text-muted-foreground">
                      Panel Panitia Lomba
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Tutup menu"
                  onClick={() => setMenuOpen(false)}
                  className="inline-flex size-[44px] items-center justify-center rounded-lg border bg-card text-foreground transition-colors hover:bg-muted"
                >
                  <X className="size-4" />
                </button>
              </header>

              {/* Manajemen Group */}
              <nav aria-label="Manajemen" className="flex flex-col gap-1">
                <span className="px-2 pb-1 text-xs font-semibold text-muted-foreground">
                  Manajemen
                </span>

                <button
                  type="button"
                  onClick={() => {
                    setActiveSection("peserta");
                    setMobileView("main");
                    setMenuOpen(false);
                  }}
                  className={`flex min-h-[44px] items-center justify-between rounded-lg px-3 text-sm font-semibold transition-colors ${
                    activeSection === "peserta"
                      ? "bg-muted text-foreground"
                      : "text-foreground hover:bg-muted/60"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Users className="size-4" aria-hidden="true" />
                    <span>Peserta &amp; Berkas</span>
                  </span>
                  <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-primary px-2 text-xs text-primary-foreground tabular-nums">
                    {stats.total_pendaftaran}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveSection("cabang");
                    setMobileView("main");
                    setMenuOpen(false);
                  }}
                  className={`flex min-h-[44px] items-center justify-between rounded-lg px-3 text-sm font-semibold transition-colors ${
                    activeSection === "cabang"
                      ? "bg-muted text-foreground"
                      : "text-foreground hover:bg-muted/60"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Trophy
                      className={`size-4 ${
                        activeSection === "cabang" ? "" : "text-muted-foreground"
                      }`}
                      aria-hidden="true"
                    />
                    <span>Cabang Lomba</span>
                  </span>
                  <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full border bg-muted px-2 text-xs text-foreground tabular-nums">
                    {cabangList.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveSection("narahubung");
                    setMobileView("main");
                    setMenuOpen(false);
                  }}
                  className={`flex min-h-[44px] items-center justify-between rounded-lg px-3 text-sm font-semibold transition-colors ${
                    activeSection === "narahubung"
                      ? "bg-muted text-foreground"
                      : "text-foreground hover:bg-muted/60"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <MessageCircle
                      className={`size-4 ${
                        activeSection === "narahubung"
                          ? ""
                          : "text-muted-foreground"
                      }`}
                      aria-hidden="true"
                    />
                    <span>Narahubung</span>
                  </span>
                  <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full border bg-muted px-2 text-xs text-foreground tabular-nums">
                    {waContacts.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveSection("pengaturan");
                    setMobileView("main");
                    setMenuOpen(false);
                  }}
                  className={`flex min-h-[44px] items-center justify-between rounded-lg px-3 text-sm font-semibold transition-colors ${
                    activeSection === "pengaturan"
                      ? "bg-muted text-foreground"
                      : "text-foreground hover:bg-muted/60"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Settings
                      className={`size-4 ${
                        activeSection === "pengaturan"
                          ? ""
                          : "text-muted-foreground"
                      }`}
                      aria-hidden="true"
                    />
                    <span>Pengaturan</span>
                  </span>
                </button>
              </nav>

              {/* Pintasan Group */}
              <div className="flex flex-col gap-1">
                <span className="px-2 pb-1 text-xs font-semibold text-muted-foreground">
                  Pintasan
                </span>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onNavigate("/");
                  }}
                  className="flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted/60"
                >
                  <ExternalLink className="size-4 text-muted-foreground" aria-hidden="true" />
                  <span>Form Publik</span>
                </button>

                <button
                  type="button"
                  disabled={exportingExcel}
                  onClick={() => {
                    setMenuOpen(false);
                    setExportDialogOpen(true);
                  }}
                  className="flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted/60 disabled:opacity-50"
                >
                  <FileSpreadsheet
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span>
                    {exportingExcel ? "Mengekspor..." : "Ekspor Excel (.xlsx)"}
                  </span>
                </button>

                <div className="flex min-h-[44px] items-center justify-between rounded-lg px-3">
                  <span className="flex items-center gap-3 text-sm font-semibold">
                    <Moon className="size-4 text-muted-foreground" aria-hidden="true" />
                    <span>Mode Gelap</span>
                  </span>
                  <Switch
                    checked={isDark}
                    aria-label="Aktifkan mode gelap"
                    onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")}
                  />
                </div>
              </div>

              {/* Admin Profile Card + Keluar */}
              <footer className="flex items-center justify-between gap-3 border-t pt-4">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-full border bg-muted text-sm font-semibold">
                    {getInitials(admin.nama)}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{admin.nama}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      @{admin.username}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onLogout();
                  }}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-destructive/25 bg-destructive/10 px-3 text-xs font-semibold text-destructive transition-transform active:scale-95"
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  <span>Keluar</span>
                </button>
              </footer>
            </motion.section>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
