import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { useTheme } from "next-themes";
import {
  ArrowLeft,
  ArrowRight,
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
  buildWaUrl,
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
  activeSection: "peserta" | "cabang" | "pengaturan";
  setActiveSection: React.Dispatch<
    React.SetStateAction<"peserta" | "cabang" | "pengaturan">
  >;
  stats: {
    total_pendaftaran: number;
    total_peserta: number;
    status_counts: Array<{ status: string; total: number }>;
  };
  cabangList: AdminCabang[];
  regList: PendaftaranRow[];
  allRegSnapshot: PendaftaranRow[];
  loading: boolean;
  filterCabang: string;
  setFilterCabang: (val: string) => void;
  filterStatus: string;
  setFilterStatus: (val: string) => void;
  searchQuery: string;
  setSearchQuery: (val: string) => void;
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
    loading,
    filterCabang,
    setFilterCabang,
    filterStatus,
    setFilterStatus,
    searchQuery,
    setSearchQuery,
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
    toastMsg,
    notify,
    onLogout,
    onNavigate,
  } = props;

  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  // Screen 1 ("asrama") >> Screen 2/5 ("main")
  const [mobileView, setMobileView] = React.useState<"asrama" | "main">("asrama");
  const [selectedAsrama, setSelectedAsrama] = React.useState<string>("ALL");
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [waPickerOpen, setWaPickerOpen] = React.useState(false);

  const validWaContacts = React.useMemo(
    () =>
      waContacts
        .map((c) => {
          const href = buildWaUrl(c.nomor, c.pesan || waPesan);
          if (!href) return null;
          return {
            label: c.label?.trim() || "Narahubung",
            nomor: c.nomor,
            href,
          };
        })
        .filter((item): item is { label: string; nomor: string; href: string } => item !== null),
    [waContacts, waPesan]
  );

  // Per-asrama counts from unfiltered snapshot (falls back to regList)
  const asramaCounts = React.useMemo(() => {
    const source = allRegSnapshot.length > 0 ? allRegSnapshot : regList;
    const map: Record<string, number> = {};
    for (const d of daerahList) {
      map[d] = source.filter((r) => matchesDaerah(r, d)).length;
    }
    return map;
  }, [allRegSnapshot, regList, daerahList]);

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
    setSelectedAsrama(code);
    setActiveSection("peserta");
    setMobileView("main");
  };

  const renderFloatingWaPill = () => {
    if (validWaContacts.length === 1) {
      return (
        <a
          href={validWaContacts[0].href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="WhatsApp Narahubung Panitia"
          className="pointer-events-auto inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#16A34A] px-3.5 text-xs font-medium text-white shadow-sm transition-transform duration-150 active:scale-95"
        >
          <MessageCircle className="size-4" aria-hidden="true" />
          <span>Narahubung</span>
        </a>
      );
    }

    return (
      <button
        type="button"
        aria-label="WhatsApp Narahubung Panitia"
        onClick={() => {
          if (validWaContacts.length > 1) {
            setWaPickerOpen(true);
          } else {
            notify("Nomor WhatsApp narahubung belum diatur di Pengaturan.");
          }
        }}
        className="pointer-events-auto inline-flex min-h-[44px] items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3.5 text-xs font-medium text-emerald-700 shadow-sm transition-transform duration-150 active:scale-95 dark:text-emerald-400"
      >
        <MessageCircle className="size-4" aria-hidden="true" />
        <span>Narahubung</span>
      </button>
    );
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
            {/* Minimal Floating Top Bar: Solely WhatsApp Narahubung */}
            <div className="pointer-events-none sticky top-0 z-30 flex items-center justify-end py-3">
              {renderFloatingWaPill()}
            </div>

            {/* Animated Intro Header */}
            <motion.header
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: 0.04, ease: ENTER_EASE }}
              className="pt-2 pb-4"
            >
              <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1">
                <ShieldCheck className="size-3.5 text-foreground" aria-hidden="true" />
                <span className="text-xs font-semibold">Panel Panitia Lomba</span>
              </div>
              <h1 className="text-2xl font-bold leading-8 tracking-tight text-balance">
                MAS Ke XIII — Pilih Asrama
              </h1>
              <p className="mt-1 text-sm text-muted-foreground text-pretty">
                Pilih asrama untuk memantau pendaftaran santri dan verifikasi berkas lomba.
              </p>
            </motion.header>

            <main className="flex flex-1 flex-col gap-3">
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
                    className="flex h-full flex-col justify-between gap-3 rounded-xl border bg-card p-4 text-left shadow-xs transition-colors hover:border-primary"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="truncate text-base font-semibold text-card-foreground">
                        {formatAsramaTitle(code)}
                      </span>
                      <ChevronRight
                        className="size-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-code inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-foreground">
                        {asramaCounts[code] ?? 0}
                      </span>
                      <span className="text-xs text-muted-foreground">Peserta</span>
                    </div>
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
            {/* Minimal Sticky Top Bar */}
            <div className="sticky top-0 z-30 flex items-center justify-between bg-background/95 py-3 backdrop-blur-sm">
              {activeSection === "peserta" ? (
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
              ) : (
                <div />
              )}

              {renderFloatingWaPill()}
            </div>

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
                      <div className="font-mono-code text-xl font-bold tabular-nums tracking-tight">
                        <SlidingNumber number={kpiPendaftaran} thousandSeparator="." />
                      </div>
                    </article>

                    <article className="flex flex-col justify-between gap-1 rounded-xl border bg-card p-3 shadow-xs">
                      <span className="text-[11px] font-semibold leading-tight text-muted-foreground">
                        Total Santri
                      </span>
                      <div className="font-mono-code text-xl font-bold tabular-nums tracking-tight">
                        <SlidingNumber number={kpiSantri} thousandSeparator="." />
                      </div>
                    </article>

                    <article className="flex flex-col justify-between gap-1 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 shadow-xs">
                      <span className="text-[11px] font-semibold leading-tight text-emerald-700 dark:text-emerald-400">
                        Terverifikasi
                      </span>
                      <div className="font-mono-code text-xl font-bold tabular-nums tracking-tight text-emerald-700 dark:text-emerald-400">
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
                              <span className="font-mono-code text-xs font-medium text-muted-foreground">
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
                              <span className="font-mono-code font-medium text-foreground">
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
                  </section>
                </main>
              </>
            ) : (
              /* SCREEN 5: CABANG & PENGATURAN */
              <>
                <header className="flex flex-col gap-3 pt-1 pb-4">
                  <h1 className="text-xl font-bold tracking-tight">
                    Cabang &amp; Pengaturan
                  </h1>
                  <div
                    role="tablist"
                    aria-label="Bagian Manajemen"
                    className="grid grid-cols-2 rounded-lg border bg-muted p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeSection === "cabang"}
                      onClick={() => setActiveSection("cabang")}
                      className={`min-h-[40px] rounded-md px-3 text-xs font-semibold transition-all ${
                        activeSection === "cabang"
                          ? "bg-card text-card-foreground shadow-xs"
                          : "text-muted-foreground"
                      }`}
                    >
                      Cabang Lomba
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeSection === "pengaturan"}
                      onClick={() => setActiveSection("pengaturan")}
                      className={`min-h-[40px] rounded-md px-3 text-xs font-semibold transition-all ${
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

                      {cabangList.length === 0 ? (
                        <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
                          Belum ada cabang lomba. Tap &ldquo;Tambah Cabang&rdquo; untuk memulai.
                        </div>
                      ) : (
                        cabangList.map((c) => (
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
                              {c.wajib_kk === 1 && (
                                <span className="rounded-full border border-amber-500/25 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                                  Wajib KK
                                </span>
                              )}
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
                  ) : (
                    <form onSubmit={saveSettings} className="flex flex-col gap-4">
                      {/* Pengaturan Sistem Card */}
                      <article className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-xs">
                        <h2 className="text-base font-semibold">Pengaturan Sistem</h2>

                        <div>
                          <label
                            htmlFor="m_judul_acara"
                            className="block text-xs font-medium"
                          >
                            Judul Acara
                          </label>
                          <Input
                            id="m_judul_acara"
                            type="text"
                            required
                            value={judulAcara}
                            onChange={(e) => setJudulAcara(e.target.value)}
                            className="mt-1.5 min-h-[44px]"
                          />
                        </div>

                        <div className="flex min-h-[44px] items-center justify-between gap-4">
                          <label htmlFor="m_sw_open" className="text-sm font-medium">
                            Buka Pendaftaran Publik
                          </label>
                          <Switch
                            id="m_sw_open"
                            checked={pendaftaranDibuka}
                            onCheckedChange={setPendaftaranDibuka}
                          />
                        </div>

                        <div className="flex min-h-[44px] items-center justify-between gap-4">
                          <label htmlFor="m_sw_cetak" className="text-sm font-medium">
                            Cetak Bukti PDF
                          </label>
                          <Switch
                            id="m_sw_cetak"
                            checked={cetakKartuAktif}
                            onCheckedChange={setCetakKartuAktif}
                          />
                        </div>

                        <div className="space-y-3 border-t pt-3">
                          <h3 className="text-xs font-semibold">Daftar Asrama</h3>
                          <div className="grid grid-cols-1 gap-2">
                            {daerahList.map((item, idx) => (
                              <div key={idx} className="flex items-center gap-1.5">
                                <Input
                                  type="text"
                                  maxLength={20}
                                  value={item}
                                  aria-label={`Kode asrama ke-${idx + 1}`}
                                  onChange={(e) => {
                                    const val = e.target.value.toUpperCase();
                                    setDaerahList((prev) =>
                                      prev.map((d, i) => (i === idx ? val : d))
                                    );
                                  }}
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
                            <Input
                              type="text"
                              maxLength={20}
                              value={newDaerah}
                              placeholder="Tambah asrama (misal: H)"
                              aria-label="Tambah asrama baru"
                              onChange={(e) => setNewDaerah(e.target.value.toUpperCase())}
                              className="min-h-[44px] flex-1 uppercase"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              disabled={daerahList.length >= 40 || !newDaerah.trim()}
                              className="min-h-[44px] shrink-0"
                              onClick={() => {
                                const code = newDaerah
                                  .trim()
                                  .replace(/\s+/g, " ")
                                  .toUpperCase();
                                if (!code) return;
                                if (
                                  daerahList.some((d) => d.trim().toUpperCase() === code)
                                ) {
                                  notify(`Asrama "${code}" sudah ada.`);
                                  return;
                                }
                                setDaerahList((prev) => [...prev, code]);
                                setNewDaerah("");
                              }}
                            >
                              <Plus className="mr-1 size-4" />
                              Tambah
                            </Button>
                          </div>
                        </div>
                      </article>

                      {/* Floating WhatsApp Narahubung Card */}
                      <article className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-xs">
                        <div className="flex items-center justify-between gap-3">
                          <label htmlFor="m_sw_wa" className="text-base font-semibold">
                            Floating WhatsApp Narahubung
                          </label>
                          <Switch
                            id="m_sw_wa"
                            checked={waAktif}
                            onCheckedChange={setWaAktif}
                          />
                        </div>

                        <div className="space-y-3 border-t pt-3">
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
                                <Input
                                  id={`m_wa_label_${idx}`}
                                  type="text"
                                  maxLength={40}
                                  placeholder="Misal: Admin Putra"
                                  value={contact.label}
                                  onChange={(e) =>
                                    setWaContacts((prev) =>
                                      prev.map((item, i) =>
                                        i === idx
                                          ? { ...item, label: e.target.value }
                                          : item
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
                                <Input
                                  id={`m_wa_nomor_${idx}`}
                                  type="tel"
                                  inputMode="numeric"
                                  placeholder="Contoh: 081234567890"
                                  value={contact.nomor}
                                  onChange={(e) =>
                                    setWaContacts((prev) =>
                                      prev.map((item, i) =>
                                        i === idx
                                          ? { ...item, nomor: e.target.value }
                                          : item
                                      )
                                    )
                                  }
                                  className="font-mono-code mt-1 min-h-[44px]"
                                />
                              </div>

                              <div>
                                <label
                                  htmlFor={`m_wa_pesan_${idx}`}
                                  className="block text-xs font-medium text-muted-foreground"
                                >
                                  Pesan Khusus (Opsional)
                                </label>
                                <Input
                                  id={`m_wa_pesan_${idx}`}
                                  type="text"
                                  maxLength={300}
                                  placeholder="Kosongkan untuk pesan default"
                                  value={contact.pesan || ""}
                                  onChange={(e) =>
                                    setWaContacts((prev) =>
                                      prev.map((item, i) =>
                                        i === idx
                                          ? { ...item, pesan: e.target.value }
                                          : item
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
                            onClick={() =>
                              setWaContacts((prev) => [
                                ...prev,
                                {
                                  label: `Narahubung ${prev.length + 1}`,
                                  nomor: "",
                                  pesan: "",
                                },
                              ])
                            }
                          >
                            <Plus className="mr-1.5 size-4" />
                            Tambah Narahubung
                          </Button>
                        </div>

                        <div>
                          <label
                            htmlFor="m_wa_pesan_default"
                            className="block text-xs font-medium text-muted-foreground"
                          >
                            Pesan Otomatis Default (Opsional)
                          </label>
                          <textarea
                            id="m_wa_pesan_default"
                            rows={3}
                            maxLength={300}
                            value={waPesan}
                            onChange={(e) => setWaPesan(e.target.value)}
                            className="mt-1.5 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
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
              transition={{ duration: 0.2 }}
              onClick={() => setMenuOpen(false)}
              className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px]"
            />

            <motion.section
              role="dialog"
              aria-modal="true"
              aria-label="Menu Navigasi Panel Panitia"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 32, stiffness: 320 }}
              className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[85dvh] max-w-md flex-col gap-5 overflow-y-auto rounded-t-2xl border-t bg-card px-4 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-card-foreground shadow-2xl"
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
                  <span className="font-mono-code inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-primary px-2 text-xs text-primary-foreground tabular-nums">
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
                  <span className="font-mono-code inline-flex h-6 min-w-[24px] items-center justify-center rounded-full border bg-muted px-2 text-xs text-foreground tabular-nums">
                    {cabangList.length}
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

      {/* Multi-Contact WA Picker Sheet */}
      <AnimatePresence>
        {waPickerOpen && validWaContacts.length > 1 && (
          <>
            <motion.button
              type="button"
              aria-label="Tutup daftar narahubung"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setWaPickerOpen(false)}
              className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px]"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Pilih narahubung WhatsApp"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 32, stiffness: 320 }}
              className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-md rounded-t-2xl border-t bg-card px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl"
            >
              <div className="mb-3 flex justify-center">
                <span className="h-1 w-10 rounded-full bg-border" />
              </div>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold">Pilih Narahubung WhatsApp</h2>
                <button
                  type="button"
                  aria-label="Tutup"
                  onClick={() => setWaPickerOpen(false)}
                  className="inline-flex size-9 items-center justify-center rounded-lg border"
                >
                  <X className="size-4" />
                </button>
              </div>
              <div className="flex flex-col gap-2">
                {validWaContacts.map((c, idx) => (
                  <a
                    key={`${c.nomor}-${idx}`}
                    href={c.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setWaPickerOpen(false)}
                    className="flex min-h-[48px] items-center gap-3 rounded-xl border bg-background px-3.5 py-2.5 transition-colors hover:bg-muted"
                  >
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                      <MessageCircle className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{c.label}</p>
                      <p className="font-mono-code truncate text-xs text-muted-foreground">
                        {c.nomor}
                      </p>
                    </div>
                  </a>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
