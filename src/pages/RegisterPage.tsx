import * as React from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  Copy,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import {
  apiJson,
  DAERAH_LIST,
  type DaerahCode,
  type PublicCabang,
  type PublicConfig,
  type SantriProfile,
} from "@/lib/api";
import { BrandLogoSvg } from "@/components/brand-logo";
import { FloatingWaButton } from "@/components/floating-wa-button";
import { AnnouncementWidget, CountdownWidget } from "@/components/dashboard-widgets";
import { SantriIdentity, SantriLookup } from "@/components/santri-lookup";
import {
  RippleButton,
  RippleButtonRipples,
} from "@/components/animate-ui/components/buttons/ripple";
import { Button } from "@/components/animate-ui/components/buttons/button";
import { ThemeTogglerButton } from "@/components/animate-ui/components/buttons/theme-toggler";
import { AnimateSelect } from "@/components/animate-ui/components/radix/select-dropdown";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

interface MemberDraft {
  key: number;
  santri: SantriProfile | null;
  peran: string;
  ktsFile: File | null;
}

const GREEN_SCOPE_STYLE = {
  "--primary": "#15803d",
  "--primary-foreground": "#ffffff",
  "--ring": "#22c55e",
} as React.CSSProperties;

const PUBLIC_INPUT_CLASS =
  "mt-1.5 h-12 min-h-[48px] w-full rounded-[10px] border-0 bg-white px-4 text-base md:text-base text-black placeholder:text-[#AEAEB2] shadow-[0_0_0_1px_rgba(0,0,0,0.04)] transition-none focus-visible:ring-2 focus-visible:ring-[#15803D] dark:bg-[#141414] dark:text-[#F5F5F5] dark:placeholder:text-[#71717A] dark:shadow-[0_0_0_1px_rgba(255,255,255,0.10)] dark:focus-visible:ring-[#22C55E]";

const PUBLIC_SELECT_CLASS =
  "mt-1.5 h-12 min-h-[48px] w-full rounded-[10px] border-0 bg-white px-4 text-base text-black shadow-[0_0_0_1px_rgba(0,0,0,0.04)] focus-visible:ring-2 focus-visible:ring-[#15803D] dark:bg-[#141414] dark:text-[#F5F5F5] dark:shadow-[0_0_0_1px_rgba(255,255,255,0.10)] dark:focus-visible:ring-[#22C55E]";

const PUBLIC_MUTED_TEXT = "text-[#6B6B70] dark:text-[#A1A1AA]";

const PUBLIC_GROUP_CARD =
  "overflow-hidden rounded-[12px] bg-white dark:bg-[#141414] dark:shadow-[0_0_0_1px_rgba(255,255,255,0.08)]";

const PUBLIC_DIVIDER = "ml-4 h-[0.5px] bg-[#C6C6C8]/80 dark:bg-[#262626]";

let memberKey = 0;

function newMember(santri: SantriProfile | null = null): MemberDraft {
  return { key: ++memberKey, santri, peran: "", ktsFile: null };
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

const VIEW_TRANSITION = {
  duration: 0.24,
  ease: EASE_OUT,
} as const;

const VIEW_EXIT = {
  duration: 0.14,
  ease: EASE_OUT,
} as const;

const ITEM_TRANSITION = {
  duration: 0.2,
  ease: EASE_OUT,
} as const;

const POP_SPRING = {
  type: "spring",
  stiffness: 320,
  damping: 26,
  mass: 0.8,
} as const;

const LOGO_GLIDE = {
  type: "spring",
  stiffness: 150,
  damping: 24,
  mass: 0.9,
} as const;

function BrandLogo({
  className = "w-[128px] sm:w-[148px]",
  sharedLayout = false,
}: {
  className?: string;
  sharedLayout?: boolean;
}) {
  if (sharedLayout) {
    return (
      <motion.div
        layoutId="public-logo"
        transition={{ layout: LOGO_GLIDE }}
        className={`inline-flex shrink-0 items-center ${className}`}
      >
        <BrandLogoSvg className="h-auto w-full" />
      </motion.div>
    );
  }

  return (
    <div className={`inline-flex shrink-0 items-center ${className}`}>
      <BrandLogoSvg className="h-auto w-full" />
    </div>
  );
}

function PublicIntroOverlay({
  show,
  onSkip,
}: {
  show: boolean;
  onSkip: () => void;
}) {
  return (
    <>
      <AnimatePresence>
        {show && (
          <motion.div
            key="public-intro"
            data-slot="home-intro"
            initial={{ opacity: 1 }}
            exit={{
              opacity: 0,
              transition: { duration: 0.6, ease: EASE_OUT },
            }}
            onClick={onSkip}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") onSkip();
            }}
            aria-label="Lewati animasi pembuka"
            className="fixed inset-0 z-[60] flex cursor-pointer items-center justify-center overflow-hidden bg-[#f6fbf8] px-6 motion-reduce:hidden dark:bg-[#000000]"
          />
        )}
      </AnimatePresence>

      {show && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[61] flex items-center justify-center motion-reduce:hidden"
        >
          <motion.div
            layoutId="public-logo"
            transition={{ layout: LOGO_GLIDE }}
            className="w-[min(74vw,380px)]"
          >
            <BrandLogoSvg draw className="h-auto w-full" />
          </motion.div>
        </div>
      )}

      <AnimatePresence>
        {show && (
          <div
            key="public-intro-theme-layer"
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-[61] flex items-center justify-center px-6 motion-reduce:hidden"
          >
            <div className="relative aspect-[14999.26/4148.79] w-[min(74vw,380px)]">
              <motion.div
                exit={{ opacity: 0, y: -8, transition: { duration: 0.2, ease: EASE_OUT } }}
                className="absolute top-full left-1/2 mt-5 flex -translate-x-1/2 flex-col items-center gap-2.5 whitespace-nowrap will-change-transform"
              >
                <motion.span
                  initial={{ scaleX: 0, opacity: 0 }}
                  animate={{ scaleX: 1, opacity: 1 }}
                  transition={{ duration: 0.42, delay: 1.2, ease: EASE_OUT }}
                  className="block h-[2px] w-14 origin-center rounded-full bg-gradient-to-r from-transparent via-[#15803d] to-transparent will-change-transform dark:via-[#4ade80]"
                />
                <p className="flex items-center gap-2 text-[clamp(1.05rem,4.2vw,1.35rem)] font-semibold tracking-[0.04em]">
                  <span className="inline-block overflow-hidden py-0.5">
                    <motion.span
                      initial={{ opacity: 0, y: "105%" }}
                      animate={{ opacity: 1, y: "0%" }}
                      transition={{ duration: 0.46, delay: 1.28, ease: EASE_OUT }}
                      className="inline-block text-[#171717] will-change-transform dark:text-[#f5f5f5]"
                    >
                      Berdaya,
                    </motion.span>
                  </span>
                  <span className="inline-block overflow-hidden py-0.5">
                    <motion.span
                      initial={{ opacity: 0, y: "105%" }}
                      animate={{ opacity: 1, y: "0%" }}
                      transition={{ duration: 0.48, delay: 1.42, ease: EASE_OUT }}
                      className="inline-block bg-gradient-to-r from-[#15803d] to-[#22c55e] bg-clip-text text-transparent will-change-transform dark:from-[#4ade80] dark:to-[#86efac]"
                    >
                      Berdampak
                    </motion.span>
                  </span>
                </p>
              </motion.div>
            </div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

export function RegisterPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [config, setConfig] = React.useState<PublicConfig | null>(null);
  const [loadingConfig, setLoadingConfig] = React.useState(true);
  const [configError, setConfigError] = React.useState("");
  const [showIntro, setShowIntro] = React.useState(true);
  const [selectedDaerah, setSelectedDaerah] = React.useState<DaerahCode | null>(null);

  const [selectedCabangId, setSelectedCabangId] = React.useState<number>(0);
  const [selectedKategoriPilihan, setSelectedKategoriPilihan] = React.useState("");
  const selectedCabangIdRef = React.useRef<number>(0);
  const selectedKategoriRef = React.useRef("");
  selectedCabangIdRef.current = selectedCabangId;
  selectedKategoriRef.current = selectedKategoriPilihan;
  const [namaTim, setNamaTim] = React.useState("");
  const [members, setMembers] = React.useState<MemberDraft[]>([]);
  const [naskahFile, setNaskahFile] = React.useState<File | null>(null);

  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState("");
  const [isReviewing, setIsReviewing] = React.useState(false);
  const [copiedCode, setCopiedCode] = React.useState(false);
  const [successData, setSuccessData] = React.useState<{
    kode_pendaftaran: string;
    cetak_kartu_aktif: boolean;
    daerah: string;
    cabang_nama: string;
    kategori_pilihan: string;
    nama_tim: string;
    peserta_utama: string;
    jumlah_peserta: number;
  } | null>(null);

  React.useEffect(() => {
    if (!showIntro) {
      document.documentElement.style.overflow = "";
      return;
    }
    document.documentElement.style.overflow = "hidden";
    const timer = window.setTimeout(() => {
      setShowIntro(false);
    }, 2750);
    return () => {
      window.clearTimeout(timer);
      document.documentElement.style.overflow = "";
    };
  }, [showIntro]);

  const loadConfig = React.useCallback(async (daerah: DaerahCode | null) => {
    setConfigError("");
    try {
      const query = daerah ? `?daerah=${encodeURIComponent(daerah)}` : "";
      const res = await apiJson<{ ok: boolean } & PublicConfig>(`/api/public/config${query}`);
      const allowedList =
        res.settings.daerah_list && res.settings.daerah_list.length > 0
          ? res.settings.daerah_list
          : [...DAERAH_LIST];
      setConfig({ settings: { ...res.settings, daerah_list: allowedList }, cabang: res.cabang });
      if (res.cabang.length > 0) {
        const stillExists = res.cabang.find((c) => c.id === selectedCabangIdRef.current);
        const target = stillExists ?? res.cabang[0];
        const nextKategori = target.available_kategori.includes(selectedKategoriRef.current)
          ? selectedKategoriRef.current
          : (target.available_kategori[0] ?? "");
        const maxCount = target.kategori === "tim" ? target.max_anggota : 1;

        setSelectedCabangId(target.id);
        setSelectedKategoriPilihan(nextKategori);
        if (target.kategori !== "tim" || target.nama_tim_aktif !== 1) {
          setNamaTim("");
        }
        setMembers((prevMembers) => prevMembers.slice(0, maxCount));
      } else {
        setSelectedCabangId(0);
        setSelectedKategoriPilihan("");
        setNamaTim("");
      }
    } catch (err) {
      setConfigError(err instanceof Error ? err.message : "Gagal memuat konfigurasi.");
    } finally {
      setLoadingConfig(false);
    }
  }, []);

  React.useEffect(() => {
    void loadConfig(selectedDaerah);
  }, [selectedDaerah, loadConfig]);

  function startWithSantri(santri: SantriProfile) {
    setMembers([newMember(santri)]);
    setSelectedDaerah(santri.daerah);
    setSubmitError("");
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  // Santri yang sama mendaftar cabang lain tanpa memasukkan NIS lagi
  function startAnotherRegistration() {
    setSubmitError("");
    setCopiedCode(false);
    setNamaTim("");
    setNaskahFile(null);
    setMembers((prev) => prev.slice(0, 1).map((m) => ({ ...m, peran: "" })));
    setSelectedKategoriPilihan(selectedCabang?.available_kategori[0] ?? "");
    setSuccessData(null);
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function backToNis() {
    setSelectedDaerah(null);
    setMembers([]);
    setNamaTim("");
    setNaskahFile(null);
    setSubmitError("");
    setIsReviewing(false);
    setSuccessData(null);
  }

  const selectedCabang: PublicCabang | undefined = React.useMemo(
    () => config?.cabang.find((c) => c.id === selectedCabangId),
    [config, selectedCabangId]
  );

  function selectCabang(cabang: PublicCabang) {
    setSelectedCabangId(cabang.id);
    setSelectedKategoriPilihan(cabang.available_kategori[0] ?? "");
    setSubmitError("");
    const maxCount = cabang.kategori === "tim" ? cabang.max_anggota : 1;
    setMembers((prev) =>
      prev.slice(0, maxCount).map((m) => ({
        ...m,
        peran: cabang.peran_anggota_list.includes(m.peran) ? m.peran : "",
      }))
    );
    if (cabang.wajib_naskah !== 1) {
      setNaskahFile(null);
    }
  }

  function updateMember(key: number, patch: Partial<MemberDraft>) {
    setMembers((prev) => prev.map((m) => (m.key === key ? { ...m, ...patch } : m)));
  }

  function addMember() {
    if (!selectedCabang || members.length >= selectedCabang.max_anggota) return;
    setMembers((prev) => [...prev, newMember()]);
  }

  function removeMember(key: number) {
    setMembers((prev) => (prev.length > 1 ? prev.filter((m) => m.key !== key) : prev));
  }

  async function handleCopyCode(kode: string) {
    try {
      await navigator.clipboard.writeText(kode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setCopiedCode(false);
    }
  }

  function validateForm(): string | null {
    if (!selectedCabang || !selectedDaerah) return "Data cabang atau daerah belum lengkap.";
    const wajibUploadKts = Boolean(config?.settings.wajib_upload_kts);

    if (selectedCabang.kategori === "tim" && members.length !== selectedCabang.max_anggota) {
      return `Cabang ${selectedCabang.nama} wajib diisi ${selectedCabang.max_anggota} anggota tim (saat ini ${members.length} dari ${selectedCabang.max_anggota}).`;
    }

    for (let i = 0; i < members.length; i++) {
      if (!members[i].santri) {
        return `Cari dan konfirmasi NIS peserta ke-${i + 1}, atau hapus peserta tersebut.`;
      }
      if (selectedCabang.peran_anggota_list.length > 0 && !members[i].peran) {
        return `Pilih kategori / peran untuk peserta ke-${i + 1}.`;
      }
      if (wajibUploadKts && !members[i].ktsFile) {
        return `Unggah foto KTS untuk peserta ke-${i + 1}.`;
      }
    }

    if (selectedCabang.available_kategori.length > 0 && !selectedKategoriPilihan) {
      return `Pilih kategori untuk cabang ${selectedCabang.nama}.`;
    }

    return null;
  }

  function handleReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCabang || !selectedDaerah || submitting) return;

    const validationError = validateForm();
    if (validationError) {
      setSubmitError(validationError);
      return;
    }

    setSubmitError("");
    setIsReviewing(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submitRegistration() {
    if (!selectedCabang || !selectedDaerah || submitting) return;

    const validationError = validateForm();
    if (validationError) {
      setSubmitError(validationError);
      return;
    }

    setSubmitError("");
    setSubmitting(true);

    try {
      const fd = new FormData();
      fd.append("cabang_id", String(selectedCabang.id));
      if (selectedKategoriPilihan) {
        fd.append("kategori_pilihan", selectedKategoriPilihan);
      }
      if (selectedCabang.kategori === "tim" && selectedCabang.nama_tim_aktif === 1 && namaTim.trim()) {
        fd.append("nama_tim", namaTim.trim());
      }

      fd.append(
        "anggota",
        JSON.stringify(members.map((m) => ({ nis: m.santri?.nis, peran: m.peran })))
      );
      if (config?.settings.wajib_upload_kts) {
        members.forEach((m, idx) => {
          if (m.ktsFile) fd.append(`kts_${idx}`, m.ktsFile);
        });
      }
      if (selectedCabang.wajib_naskah === 1 && naskahFile) {
        fd.append("naskah", naskahFile);
      }

      const submittedNamaTim =
        selectedCabang.kategori === "tim" && selectedCabang.nama_tim_aktif === 1
          ? namaTim.trim()
          : "";
      const submittedSummary = {
        daerah: selectedDaerah,
        cabang_nama: selectedCabang.nama,
        kategori_pilihan: selectedKategoriPilihan,
        nama_tim: submittedNamaTim,
        peserta_utama: members[0]?.santri?.nama ?? "-",
        jumlah_peserta: members.length,
      };

      const res = await apiJson<{
        ok: boolean;
        kode_pendaftaran: string;
        cetak_kartu_aktif: boolean;
      }>("/api/public/register", {
        method: "POST",
        body: fd,
      });

      setIsReviewing(false);
      setSuccessData({
        kode_pendaftaran: res.kode_pendaftaran,
        cetak_kartu_aktif: res.cetak_kartu_aktif,
        ...submittedSummary,
      });
      void loadConfig(selectedDaerah);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Pendaftaran gagal dikirim.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loadingConfig) {
    return (
      <div
        style={GREEN_SCOPE_STYLE}
        className="min-h-dvh overflow-x-hidden bg-[#F2F2F7] text-black dark:bg-[#000000] dark:text-[#F5F5F5]"
      >
        <PublicIntroOverlay show={showIntro} onSkip={() => setShowIntro(false)} />
        <header className="bg-[#F2F2F7] dark:bg-[#000000]">
          <div className="mx-auto flex max-w-[520px] items-center justify-between px-4 py-3">
            <Skeleton className="h-9 w-32 rounded-[10px]" />
            <Skeleton className="h-9 w-24 rounded-full" />
          </div>
        </header>
        <main className="mx-auto max-w-[520px] space-y-4 px-4 py-6">
          <Skeleton className="h-12 w-3/4 rounded-[10px]" />
          <Skeleton className="h-[392px] w-full rounded-[12px]" />
        </main>
      </div>
    );
  }

  if (configError || !config) {
    return (
      <div
        style={GREEN_SCOPE_STYLE}
        className="flex min-h-dvh items-center justify-center overflow-x-hidden bg-[#F2F2F7] px-4 py-8 text-black dark:bg-[#000000] dark:text-[#F5F5F5]"
      >
        <PublicIntroOverlay show={showIntro} onSkip={() => setShowIntro(false)} />
        <div
          role="alert"
          className="w-full max-w-[520px] rounded-[12px] border border-red-600/25 bg-white p-5 text-red-900 dark:border-red-400/30 dark:bg-[#141414] dark:text-red-200"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#FF3B30]" />
            <div>
              <h1 className="text-[17px] font-semibold">Gagal Memuat Halaman</h1>
              <p className="mt-1 text-[14px] text-[#6B6B70] dark:text-[#A1A1AA]">
                {configError || "Terjadi gangguan koneksi."}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div
        style={GREEN_SCOPE_STYLE}
        className="flex min-h-dvh flex-col overflow-x-hidden bg-[#F2F2F7] text-black dark:bg-[#000000] dark:text-[#F5F5F5]"
      >
        <PublicIntroOverlay show={showIntro} onSkip={() => setShowIntro(false)} />

        <AnimatePresence mode="wait" initial={false}>
          {successData ? (
            <motion.header
              key="header-success"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={VIEW_TRANSITION}
              className="sticky top-0 z-30 border-b border-[#C6C6C8]/60 bg-white dark:border-[#262626] dark:bg-[#0A0A0A]"
            >
              <div className="mx-auto flex max-w-[520px] items-center justify-between gap-2 px-4 py-2.5">
                <BrandLogo />
                <ThemeTogglerButton
                  variant="outline"
                  size="sm"
                  modes={["light", "dark"]}
                  aria-label="Ubah Tema"
                  className="h-9 w-9 min-h-[40px] min-w-[40px] rounded-full border-transparent bg-[#F2F2F7] text-[#15803D] hover:bg-[#E3F1E8] dark:bg-[#141414] dark:text-[#22C55E] dark:hover:bg-[#262626]"
                />
              </div>
            </motion.header>
          ) : !selectedDaerah ? (
            <motion.header
              key="header-daerah"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={VIEW_TRANSITION}
              className="sticky top-0 z-[70] bg-[#F2F2F7] dark:bg-[#000000]"
            >
              <div className="mx-auto flex max-w-[520px] items-center justify-between gap-2 px-4 pt-4 pb-2">
                <div className="flex min-h-[40px] items-center">
                  {!showIntro && <BrandLogo sharedLayout />}
                </div>
                <motion.div
                  className="ml-auto flex shrink-0 items-center gap-2"
                  initial={false}
                  animate={showIntro ? { opacity: 0 } : { opacity: 1 }}
                  transition={{ duration: 0.2, ease: EASE_OUT }}
                >
                  <ThemeTogglerButton
                    variant="outline"
                    size="sm"
                    modes={["light", "dark"]}
                    aria-label="Ubah Tema"
                    className="h-9 w-9 min-h-[40px] min-w-[40px] rounded-full border-transparent bg-white text-[#15803D] shadow-[0_0_0_1px_rgba(0,0,0,0.04)] hover:bg-[#E3F1E8] dark:bg-[#141414] dark:text-[#22C55E] dark:shadow-[0_0_0_1px_rgba(255,255,255,0.10)] dark:hover:bg-[#262626]"
                  />
                </motion.div>
              </div>
            </motion.header>
          ) : (
            <motion.header
              key="header-form"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={VIEW_TRANSITION}
              className="sticky top-0 z-[70] border-b border-[#C6C6C8]/70 bg-white dark:border-[#262626] dark:bg-[#0A0A0A]"
            >
              <div className="mx-auto grid max-w-[520px] grid-cols-3 items-center px-2 py-2 min-h-[52px]">
                <button
                  type="button"
                  onClick={() => {
                    if (isReviewing) {
                      setIsReviewing(false);
                      setSubmitError("");
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    } else {
                      backToNis();
                    }
                  }}
                  disabled={submitting}
                  className="inline-flex min-h-[40px] items-center gap-0.5 justify-self-start rounded-lg px-2 text-[16px] font-medium text-[#15803D] transition-transform duration-150 ease-out active:scale-[0.97] active:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:opacity-50 dark:text-[#4ADE80]"
                >
                  <ChevronLeft className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{isReviewing ? "Form" : "Ganti NIS"}</span>
                </button>

                <span
                  role="status"
                  className="inline-flex items-center justify-center justify-self-center whitespace-nowrap rounded-full bg-[#E3F1E8] px-3 py-1 text-[12px] font-semibold text-[#166534] dark:bg-[#122D1E] dark:text-[#86EFAC]"
                >
                  Asrama {selectedDaerah}
                </span>

                <div className="flex items-center gap-1 justify-self-end pr-1">
                  <ThemeTogglerButton
                    variant="outline"
                    size="sm"
                    modes={["light", "dark"]}
                    aria-label="Ubah Tema"
                    className="h-9 w-9 min-h-[40px] min-w-[40px] rounded-full border-transparent bg-[#F2F2F7] text-[#15803D] hover:bg-[#E3F1E8] dark:bg-[#141414] dark:text-[#22C55E] dark:hover:bg-[#262626]"
                  />
                </div>
              </div>
            </motion.header>
          )}
        </AnimatePresence>

        <motion.main
          initial={{ opacity: 0, y: 8 }}
          animate={!showIntro ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }}
          transition={VIEW_TRANSITION}
          className={`mx-auto flex w-full max-w-[520px] flex-1 flex-col px-4 ${
            successData ? "justify-between gap-6 py-8" : !selectedDaerah ? "pt-2 pb-8" : "pt-5 pb-28"
          }`}
        >
          <AnimatePresence mode="wait" initial={false}>
            {successData ? (
              <motion.div
                key="view-success"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0, transition: VIEW_TRANSITION }}
                exit={{ opacity: 0, y: -6, transition: VIEW_EXIT }}
                className="flex flex-1 flex-col justify-between gap-6"
              >
                <div className="space-y-6">
                  <section className="flex flex-col items-center gap-3 pt-2 text-center">
                    <motion.div
                      initial={{ opacity: 0, scale: 0.72 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={POP_SPRING}
                      className="flex h-16 w-16 items-center justify-center rounded-full bg-[#E3F1E8] text-[#16A34A] dark:bg-[#122D1E] dark:text-[#4ADE80]"
                    >
                      <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
                    </motion.div>

                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ ...VIEW_TRANSITION, delay: 0.05 }}
                      className="space-y-1"
                    >
                      <h1 className="text-[28px] font-bold leading-tight tracking-[-0.3px] text-black sm:text-[32px] dark:text-[#F5F5F5]">
                        Pendaftaran Berhasil
                      </h1>
                      <p className={`mx-auto max-w-[36ch] text-[14px] leading-relaxed ${PUBLIC_MUTED_TEXT}`}>
                        Simpan kode pendaftaran ini sebagai bukti resmi kepesertaan.
                      </p>
                    </motion.div>

                    <motion.div
                      initial={{ opacity: 0, scale: 0.94 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ ...VIEW_TRANSITION, delay: 0.1 }}
                      className="flex flex-wrap items-center justify-center gap-2 pt-1"
                    >
                      <span
                        role="status"
                        className="font-mono-code inline-flex items-center justify-center rounded-full bg-[#E3F1E8] px-4 py-2 text-[17px] font-semibold tracking-wider text-[#166534] tabular-nums dark:bg-[#122D1E] dark:text-[#86EFAC]"
                      >
                        {successData.kode_pendaftaran}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleCopyCode(successData.kode_pendaftaran)}
                        className="h-10 min-h-[40px] gap-1.5 rounded-full border-transparent bg-white px-3.5 text-[13px] font-semibold text-[#15803D] hover:bg-[#F9F9FB] dark:bg-[#141414] dark:text-[#86EFAC] dark:hover:bg-[#262626]"
                      >
                        {copiedCode ? (
                          <>
                            <Check className="h-4 w-4 text-[#16A34A]" aria-hidden="true" />
                            Tersalin
                          </>
                        ) : (
                          <>
                            <Copy className="h-4 w-4" aria-hidden="true" />
                            Salin
                          </>
                        )}
                      </Button>
                    </motion.div>
                  </section>

                  <motion.section
                    aria-label="Ringkasan Pendaftaran"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ ...VIEW_TRANSITION, delay: 0.14 }}
                    className={PUBLIC_GROUP_CARD}
                  >
                    <ul>
                      <li>
                        <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-3">
                          <span className={`shrink-0 text-[15px] ${PUBLIC_MUTED_TEXT}`}>Daerah</span>
                          <span className="text-right text-[16px] font-medium">
                            Asrama {successData.daerah}
                          </span>
                        </div>
                        <div className={PUBLIC_DIVIDER} aria-hidden="true" />
                      </li>
                      <li>
                        <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-3">
                          <span className={`shrink-0 text-[15px] ${PUBLIC_MUTED_TEXT}`}>Cabang Lomba</span>
                          <span className="text-right text-[16px] font-medium">
                            {successData.cabang_nama}
                          </span>
                        </div>
                        <div className={PUBLIC_DIVIDER} aria-hidden="true" />
                      </li>
                      {successData.kategori_pilihan && (
                        <li>
                          <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-3">
                            <span className={`shrink-0 text-[15px] ${PUBLIC_MUTED_TEXT}`}>Kategori</span>
                            <span className="text-right text-[16px] font-medium">
                              {successData.kategori_pilihan}
                            </span>
                          </div>
                          <div className={PUBLIC_DIVIDER} aria-hidden="true" />
                        </li>
                      )}
                      {successData.nama_tim && (
                        <li>
                          <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-3">
                            <span className={`shrink-0 text-[15px] ${PUBLIC_MUTED_TEXT}`}>Nama Tim</span>
                            <span className="text-right text-[16px] font-medium">{successData.nama_tim}</span>
                          </div>
                          <div className={PUBLIC_DIVIDER} aria-hidden="true" />
                        </li>
                      )}
                      <li>
                        <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-3">
                          <span className={`shrink-0 text-[15px] ${PUBLIC_MUTED_TEXT}`}>Peserta</span>
                          <span className="text-right text-[16px] font-medium">
                            {successData.peserta_utama}
                            {successData.jumlah_peserta > 1 ? ` (+${successData.jumlah_peserta - 1})` : ""}
                          </span>
                        </div>
                        <div className={PUBLIC_DIVIDER} aria-hidden="true" />
                      </li>
                      <li>
                        <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-3">
                          <span className={`shrink-0 text-[15px] ${PUBLIC_MUTED_TEXT}`}>Status</span>
                          <span className="text-right text-[15px] font-semibold text-[#15803D] dark:text-[#4ADE80]">
                            Terdaftar
                          </span>
                        </div>
                      </li>
                    </ul>
                  </motion.section>
                </div>

                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...VIEW_TRANSITION, delay: 0.18 }}
                  className="flex flex-col gap-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
                >
                  {successData.cetak_kartu_aktif && (
                    <RippleButton
                      onClick={() => onNavigate(`/bukti/${successData.kode_pendaftaran}`)}
                      className="h-12 min-h-[48px] w-full rounded-[12px] bg-[#15803D] text-[16px] font-semibold text-white hover:bg-[#166534] active:scale-[0.99] dark:bg-[#16A34A] dark:text-white dark:hover:bg-[#15803D]"
                    >
                      Unduh / Cetak Bukti Pendaftaran
                      <RippleButtonRipples />
                    </RippleButton>
                  )}
                  <RippleButton
                    variant="ghost"
                    onClick={startAnotherRegistration}
                    className="h-12 min-h-[48px] w-full rounded-[12px] text-[16px] font-semibold text-[#166534] hover:bg-[#E3F1E8]/70 dark:text-[#86EFAC] dark:hover:bg-[#122D1E]"
                  >
                    Daftar Lomba Lain
                    <RippleButtonRipples />
                  </RippleButton>
                  <RippleButton
                    variant="ghost"
                    onClick={backToNis}
                    className="h-12 min-h-[48px] w-full rounded-[12px] text-[16px] font-semibold text-[#166534] hover:bg-[#E3F1E8]/70 dark:text-[#86EFAC] dark:hover:bg-[#122D1E]"
                  >
                    Daftarkan Santri Lain
                    <RippleButtonRipples />
                  </RippleButton>
                </motion.div>
              </motion.div>
            ) : !selectedDaerah ? (
              <motion.div
                key="view-daerah"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0, transition: VIEW_TRANSITION }}
                exit={{ opacity: 0, y: -6, transition: VIEW_EXIT }}
                className="space-y-6"
              >
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold">
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 rounded-full ${
                        config.settings.pendaftaran_dibuka
                          ? "bg-[#16A34A]"
                          : "bg-[#B45309] dark:bg-amber-400"
                      }`}
                    />
                    <span
                      className={
                        config.settings.pendaftaran_dibuka
                          ? "text-[#15803D] dark:text-[#4ADE80]"
                          : "text-[#B45309] dark:text-amber-300"
                      }
                    >
                      {config.settings.pendaftaran_dibuka ? "Pendaftaran Dibuka" : "Pendaftaran Ditutup"}
                    </span>
                  </div>

                  <h1 className="text-[30px] font-bold leading-[36px] tracking-[-0.35px] text-black sm:text-[32px] dark:text-[#F5F5F5]">
                    Daftar Lomba
                  </h1>
                  <p className={`text-[13px] leading-[18px] ${PUBLIC_MUTED_TEXT}`}>
                    Masukkan NIS. Nama dan daerah akan terisi otomatis.
                  </p>
                </div>

                <AnnouncementWidget
                  enabled={Boolean(config.settings.widget_pengumuman_aktif)}
                  text={config.settings.widget_pengumuman_teks || ""}
                />

                <CountdownWidget
                  compact
                  enabled={Boolean(config.settings.widget_countdown_aktif)}
                  target={config.settings.widget_countdown_target || ""}
                />

                {config.settings.pendaftaran_dibuka ? (
                  <SantriLookup id="lookup_nis" onConfirm={startWithSantri} />
                ) : (
                  <p
                    role="status"
                    className={`${PUBLIC_GROUP_CARD} p-4 text-[15px] leading-relaxed`}
                  >
                    Pendaftaran lomba sedang ditutup oleh panitia.
                  </p>
                )}
              </motion.div>
            ) : !config.settings.pendaftaran_dibuka ? (
              <motion.div
                key="view-closed"
                role="status"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0, transition: VIEW_TRANSITION }}
                exit={{ opacity: 0, y: -6, transition: VIEW_EXIT }}
                className="rounded-[12px] border border-amber-600/25 bg-white p-5 text-amber-950 dark:border-amber-400/25 dark:bg-[#141414] dark:text-amber-200"
              >
                <h2 className="text-[17px] font-semibold">Pendaftaran Ditutup</h2>
                <p className={`mt-1 text-[14px] leading-relaxed ${PUBLIC_MUTED_TEXT}`}>
                  Mohon maaf, pendaftaran lomba MAS saat ini sedang ditutup oleh panitia.
                </p>
              </motion.div>
            ) : config.cabang.length === 0 ? (
              <motion.div
                key="view-all-registered"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0, transition: VIEW_TRANSITION }}
                exit={{ opacity: 0, y: -6, transition: VIEW_EXIT }}
                className={`${PUBLIC_GROUP_CARD} p-5`}
              >
                <h2 className="text-[17px] font-semibold text-black dark:text-[#F5F5F5]">
                  Semua Cabang Sudah Terdaftar
                </h2>
                <p className={`mt-1.5 text-[14px] leading-relaxed ${PUBLIC_MUTED_TEXT}`}>
                  Seluruh cabang lomba untuk{" "}
                  <span className="font-semibold text-black dark:text-[#F5F5F5]">
                    Asrama {selectedDaerah}
                  </span>{" "}
                  sudah terdaftar. Hubungi panitia jika perlu mengubah data.
                </p>
                <RippleButton
                  type="button"
                  onClick={backToNis}
                  className="mt-4 h-12 min-h-[48px] w-full rounded-[12px] bg-[#E3F1E8] text-[16px] font-semibold text-[#166534] hover:bg-[#d4eadb] dark:bg-[#122D1E] dark:text-[#86EFAC]"
                >
                  Daftarkan Santri Lain
                  <RippleButtonRipples />
                </RippleButton>
              </motion.div>
            ) : isReviewing && selectedCabang ? (
              <motion.div
                key={`view-review-${selectedDaerah}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0, transition: VIEW_TRANSITION }}
                exit={{ opacity: 0, y: -6, transition: VIEW_EXIT }}
                className="space-y-5"
              >
                <section className="space-y-1 px-1">
                  <h1 className="text-[22px] font-bold tracking-[-0.02em] text-black dark:text-[#F5F5F5]">
                    Tinjau Data Pendaftaran
                  </h1>
                  <p className={`text-[14px] leading-relaxed ${PUBLIC_MUTED_TEXT}`}>
                    Periksa kembali seluruh data sebelum dikirim.
                  </p>
                </section>

                {/* Info Lomba */}
                <section aria-label="Informasi Lomba" className="space-y-2">
                  <h2 className={`px-1 text-[13px] font-medium ${PUBLIC_MUTED_TEXT}`}>
                    Informasi Lomba
                  </h2>
                  <div className={PUBLIC_GROUP_CARD}>
                    <ul>
                      <li>
                        <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-3">
                          <span className={`shrink-0 text-[15px] ${PUBLIC_MUTED_TEXT}`}>Daerah</span>
                          <span className="text-right text-[15px] font-medium text-black dark:text-[#F5F5F5]">
                            Asrama {selectedDaerah}
                          </span>
                        </div>
                        <div className={PUBLIC_DIVIDER} aria-hidden="true" />
                      </li>
                      <li>
                        <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-3">
                          <span className={`shrink-0 text-[15px] ${PUBLIC_MUTED_TEXT}`}>Cabang Lomba</span>
                          <span className="text-right text-[15px] font-medium text-black dark:text-[#F5F5F5]">
                            {selectedCabang.nama}
                          </span>
                        </div>
                        {(selectedKategoriPilihan ||
                          (selectedCabang.kategori === "tim" &&
                            selectedCabang.nama_tim_aktif === 1 &&
                            namaTim.trim())) && (
                          <div className={PUBLIC_DIVIDER} aria-hidden="true" />
                        )}
                      </li>
                      {selectedKategoriPilihan && (
                        <li>
                          <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-3">
                            <span className={`shrink-0 text-[15px] ${PUBLIC_MUTED_TEXT}`}>Kategori</span>
                            <span className="text-right text-[15px] font-medium text-black dark:text-[#F5F5F5]">
                              {selectedKategoriPilihan}
                            </span>
                          </div>
                          {selectedCabang.kategori === "tim" &&
                            selectedCabang.nama_tim_aktif === 1 &&
                            namaTim.trim() && (
                              <div className={PUBLIC_DIVIDER} aria-hidden="true" />
                            )}
                        </li>
                      )}
                      {selectedCabang.kategori === "tim" &&
                        selectedCabang.nama_tim_aktif === 1 &&
                        namaTim.trim() && (
                          <li>
                            <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-3">
                              <span className={`shrink-0 text-[15px] ${PUBLIC_MUTED_TEXT}`}>Nama Tim</span>
                              <span className="text-right text-[15px] font-medium text-black dark:text-[#F5F5F5]">
                                {namaTim.trim()}
                              </span>
                            </div>
                          </li>
                        )}
                    </ul>
                  </div>
                </section>

                {/* Daftar Peserta */}
                <section aria-label="Daftar Peserta" className="space-y-2">
                  <h2 className={`px-1 text-[13px] font-medium ${PUBLIC_MUTED_TEXT}`}>
                    {members.length > 1 ? `Daftar Peserta (${members.length})` : "Data Peserta"}
                  </h2>
                  <div className={PUBLIC_GROUP_CARD}>
                    <ul>
                      {members.map((m, idx) => (
                        <li key={m.key}>
                          <div className="space-y-1.5 px-4 py-3.5">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-[15px] font-semibold text-black dark:text-[#F5F5F5]">
                                  {members.length > 1 ? `${idx + 1}. ` : ""}
                                  {m.santri?.nama}
                                </p>
                                <p className={`mt-0.5 text-[13px] ${PUBLIC_MUTED_TEXT}`}>
                                  {m.santri?.asrama} · NIS {m.santri?.nis}
                                </p>
                                {config?.settings.wajib_upload_kts && m.ktsFile && (
                                  <p className={`mt-1 flex items-center gap-1.5 text-[12px] ${PUBLIC_MUTED_TEXT}`}>
                                    <ImageIcon className="h-3.5 w-3.5 shrink-0 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
                                    <span className="truncate">
                                      KTS: {m.ktsFile.name} · {formatFileSize(m.ktsFile.size)}
                                    </span>
                                  </p>
                                )}
                              </div>
                              {m.peran && (
                                <span className="shrink-0 rounded-full bg-[#E3F1E8] px-2.5 py-0.5 text-[12px] font-medium text-[#166534] dark:bg-[#122D1E] dark:text-[#86EFAC]">
                                  {m.peran}
                                </span>
                              )}
                            </div>
                          </div>
                          {idx < members.length - 1 && (
                            <div className={PUBLIC_DIVIDER} aria-hidden="true" />
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>

                {/* Berkas */}
                {selectedCabang.wajib_naskah === 1 && naskahFile && (
                  <section aria-label="Berkas Terlampir" className="space-y-2">
                    <h2 className={`px-1 text-[13px] font-medium ${PUBLIC_MUTED_TEXT}`}>
                      Berkas yang Akan Diunggah
                    </h2>
                    <div className={PUBLIC_GROUP_CARD}>
                      <ul>
                          <li>
                            <div className="flex items-center gap-3 px-4 py-3">
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-[#E3F1E8] text-[#15803D] dark:bg-[#122D1E] dark:text-[#4ADE80]">
                                <FileText className="h-5 w-5" aria-hidden="true" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-[14px] font-medium text-black dark:text-[#F5F5F5]">
                                  File Naskah
                                </p>
                                <p className={`truncate text-[12px] ${PUBLIC_MUTED_TEXT}`}>
                                  {naskahFile.name} · {formatFileSize(naskahFile.size)}
                                </p>
                              </div>
                            </div>
                          </li>
                      </ul>
                    </div>
                  </section>
                )}

                {/* Pengingat sebelum kirim */}
                <div
                  role="note"
                  className="flex items-start gap-2.5 rounded-[12px] border border-amber-600/25 bg-amber-50/90 px-3.5 py-3 text-[13px] leading-relaxed text-amber-950 dark:border-amber-400/25 dark:bg-amber-950/40 dark:text-amber-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <span>
                    Pastikan semua data sudah benar. Setelah dikirim, perubahan hanya bisa dilakukan dengan menghubungi panitia.
                  </span>
                </div>

                {/* Bottom Sticky Action Bar */}
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0, transition: VIEW_TRANSITION }}
                  exit={{ opacity: 0, y: 10, transition: VIEW_EXIT }}
                  className="fixed inset-x-0 bottom-0 z-20 border-t border-[#C6C6C8]/70 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-[#262626] dark:bg-[#0A0A0A]"
                >
                  <div className="mx-auto max-w-[520px]">
                    <AnimatePresence initial={false}>
                      {submitError && (
                        <motion.div
                          key="review-submit-error"
                          role="alert"
                          aria-live="assertive"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0, transition: ITEM_TRANSITION }}
                          exit={{ opacity: 0, y: 4, transition: VIEW_EXIT }}
                          className="mb-2.5 flex items-start gap-2 rounded-[10px] border border-[#FF3B30]/30 bg-red-50 px-3 py-2.5 text-[13px] font-medium text-red-900 dark:border-red-400/30 dark:bg-red-950/60 dark:text-red-200"
                        >
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF3B30]" aria-hidden="true" />
                          <span>{submitError}</span>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <div className="grid grid-cols-5 gap-2.5">
                      <RippleButton
                        type="button"
                        disabled={submitting}
                        onClick={() => {
                          setIsReviewing(false);
                          setSubmitError("");
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className="col-span-2 h-12 min-h-[48px] rounded-[12px] bg-[#E3F1E8] text-[15px] font-semibold text-[#166534] hover:bg-[#d4eadb] active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2 dark:bg-[#122D1E] dark:text-[#86EFAC] dark:hover:bg-[#193b28]"
                      >
                        Ubah Data
                        <RippleButtonRipples />
                      </RippleButton>

                      <RippleButton
                        type="button"
                        disabled={submitting}
                        onClick={() => void submitRegistration()}
                        className="col-span-3 h-12 min-h-[48px] rounded-[12px] bg-[#15803D] text-[15px] font-semibold text-white hover:bg-[#166534] active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2 dark:bg-[#16A34A] dark:text-white dark:hover:bg-[#15803D]"
                      >
                        {submitting ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            Mengirim...
                          </>
                        ) : (
                          "Kirim Pendaftaran"
                        )}
                        <RippleButtonRipples />
                      </RippleButton>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            ) : (
              <motion.form
                key={`view-form-${selectedDaerah}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0, transition: VIEW_TRANSITION }}
                exit={{ opacity: 0, y: -6, transition: VIEW_EXIT }}
                onSubmit={handleReviewSubmit}
                className="space-y-6"
              >
                {/* Bagian 1: Cabang Lomba */}
                <section aria-labelledby="section-cabang" className="space-y-3">
                  <div>
                    <label
                      id="section-cabang"
                      htmlFor="cabang_id"
                      className={`block px-1 text-[13px] font-medium ${PUBLIC_MUTED_TEXT}`}
                    >
                      Cabang Lomba <span className="text-[#FF3B30]">*</span>
                    </label>
                    <AnimateSelect
                      id="cabang_id"
                      ariaLabel="Cabang Lomba"
                      value={String(selectedCabangId)}
                      onValueChange={(val) => {
                        const found = config.cabang.find((c) => c.id === Number(val));
                        if (found) selectCabang(found);
                      }}
                      className={PUBLIC_SELECT_CLASS}
                      options={config.cabang.map((c) => ({
                        value: String(c.id),
                        label: c.nama,
                      }))}
                    />
                  </div>

                  <AnimatePresence initial={false}>
                    {selectedCabang && selectedCabang.available_kategori.length > 0 && (
                      <motion.div
                        key="kategori-field"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0, transition: ITEM_TRANSITION }}
                        exit={{ opacity: 0, y: -4, transition: VIEW_EXIT }}
                      >
                        <label
                          htmlFor="kategori_pilihan"
                          className={`block px-1 text-[13px] font-medium ${PUBLIC_MUTED_TEXT}`}
                        >
                          Kategori Lomba <span className="text-[#FF3B30]">*</span>
                        </label>
                        <AnimateSelect
                          id="kategori_pilihan"
                          ariaLabel="Kategori Lomba"
                          value={selectedKategoriPilihan}
                          onValueChange={setSelectedKategoriPilihan}
                          placeholder="Pilih kategori..."
                          className={PUBLIC_SELECT_CLASS}
                          options={selectedCabang.available_kategori.map((opt) => ({
                            value: opt,
                            label: opt,
                          }))}
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <AnimatePresence mode="wait" initial={false}>
                    {selectedCabang?.deskripsi && (
                      <motion.p
                        key={`desc-${selectedCabang.id}`}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0, transition: ITEM_TRANSITION }}
                        exit={{ opacity: 0, y: -2, transition: VIEW_EXIT }}
                        className={`px-1 text-[13px] leading-relaxed ${PUBLIC_MUTED_TEXT}`}
                      >
                        {selectedCabang.deskripsi}
                      </motion.p>
                    )}
                  </AnimatePresence>

                  <AnimatePresence initial={false}>
                    {selectedCabang?.kategori === "tim" && selectedCabang.nama_tim_aktif === 1 && (
                      <motion.div
                        key="nama-tim-field"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0, transition: ITEM_TRANSITION }}
                        exit={{ opacity: 0, y: -4, transition: VIEW_EXIT }}
                        className="pt-1"
                      >
                        <label
                          htmlFor="nama_tim"
                          className={`block px-1 text-[13px] font-medium ${PUBLIC_MUTED_TEXT}`}
                        >
                          Nama Tim / Regu{" "}
                          <span className="font-normal opacity-80">(opsional)</span>
                        </label>
                        <Input
                          id="nama_tim"
                          name="nama_tim"
                          type="text"
                          minLength={2}
                          maxLength={80}
                          value={namaTim}
                          onChange={(e) => setNamaTim(e.target.value)}
                          placeholder="Contoh: Regu Al-Farabi"
                          className={PUBLIC_INPUT_CLASS}
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </section>

                {/* Bagian 2: Data Peserta */}
                <section aria-label="Data Peserta" className="space-y-3">
                  <div className="space-y-4">
                    <AnimatePresence initial={false}>
                      {members.map((member, idx) => (
                        <motion.fieldset
                          key={member.key}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0, transition: VIEW_TRANSITION }}
                          exit={{ opacity: 0, y: -6, transition: VIEW_EXIT }}
                          className="space-y-3"
                        >
                          {selectedCabang?.kategori === "tim" ? (
                            <div className="flex min-h-[44px] items-center justify-between gap-2 px-1">
                              <legend className="text-[14px] font-semibold text-black dark:text-[#F5F5F5]">
                                {`Peserta ${idx + 1}`}
                              </legend>
                              {members.length > 1 && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => removeMember(member.key)}
                                  aria-label={`Hapus peserta ${idx + 1}`}
                                  className="h-11 min-h-[44px] rounded-full px-3 text-[13px] font-semibold text-red-700 hover:bg-red-500/10 dark:text-red-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Hapus
                                </Button>
                              )}
                            </div>
                          ) : (
                            <legend className={`px-1 text-[13px] font-medium ${PUBLIC_MUTED_TEXT}`}>
                              Data Santri
                            </legend>
                          )}

                          {member.santri ? (
                            <div className={`${PUBLIC_GROUP_CARD} p-4`}>
                              <SantriIdentity santri={member.santri} />
                            </div>
                          ) : (
                            <SantriLookup
                              id={`nis_${member.key}`}
                              requiredDaerah={selectedDaerah}
                              takenNis={members.flatMap((m) => (m.santri ? [m.santri.nis] : []))}
                              onConfirm={(santri) => {
                                updateMember(member.key, { santri });
                                setSubmitError("");
                              }}
                            />
                          )}

                          {selectedCabang && selectedCabang.peran_anggota_list.length > 0 && (
                            <div>
                              <label
                                htmlFor={`peran_${member.key}`}
                                className={`block px-1 text-[13px] font-medium ${PUBLIC_MUTED_TEXT}`}
                              >
                                Kategori / Peran Peserta <span className="text-[#FF3B30]">*</span>
                              </label>
                              <AnimateSelect
                                id={`peran_${member.key}`}
                                ariaLabel={`Kategori atau peran peserta ${idx + 1}`}
                                value={member.peran}
                                onValueChange={(val) => updateMember(member.key, { peran: val })}
                                placeholder="Pilih kategori / peran..."
                                className={PUBLIC_SELECT_CLASS}
                                options={selectedCabang.peran_anggota_list.map((p) => ({
                                  value: p,
                                  label: p,
                                }))}
                              />
                            </div>
                          )}

                          {config?.settings.wajib_upload_kts && (
                            <div>
                              <label
                                htmlFor={`kts_${member.key}`}
                                className={`block px-1 text-[13px] font-medium ${PUBLIC_MUTED_TEXT}`}
                              >
                                Foto KTS Peserta{" "}
                                {selectedCabang?.kategori === "tim" ? idx + 1 : ""}{" "}
                                <span className="text-[#FF3B30]">*</span>
                              </label>
                              <label
                                htmlFor={`kts_${member.key}`}
                                className="mt-1.5 flex min-h-[76px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[12px] border border-dashed border-[#C6C6C8] bg-white px-4 py-3 text-center transition-[background-color,transform] duration-150 ease-out hover:bg-[#F9F9FB] active:scale-[0.99] focus-within:ring-2 focus-within:ring-[#15803D] dark:border-[#3A3A3A] dark:bg-[#141414] dark:hover:bg-[#1F1F1F]"
                              >
                                {member.ktsFile ? (
                                  <div className="flex w-full items-center gap-3 text-left">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#E3F1E8] text-[#15803D] dark:bg-[#122D1E] dark:text-[#4ADE80]">
                                      <ImageIcon className="h-5 w-5" aria-hidden="true" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <span className="inline-flex max-w-full items-center rounded-full bg-[#E3F1E8] px-2.5 py-0.5 text-[12px] font-medium text-[#166534] dark:bg-[#122D1E] dark:text-[#86EFAC]">
                                        <span className="truncate">{member.ktsFile.name}</span>
                                      </span>
                                      <p className={`mt-0.5 text-[12px] ${PUBLIC_MUTED_TEXT}`}>
                                        {formatFileSize(member.ktsFile.size)} · Ketuk untuk ganti
                                      </p>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex flex-col items-center gap-0.5">
                                    <div className="flex items-center gap-2 text-[#15803D] dark:text-[#4ADE80]">
                                      <ImageIcon className="h-4 w-4" aria-hidden="true" />
                                      <span className="text-[15px] font-semibold">
                                        Pilih foto KTS
                                      </span>
                                    </div>
                                    <span className={`text-[12px] ${PUBLIC_MUTED_TEXT}`}>
                                      JPG, PNG, atau WebP (maks. 3 MB)
                                    </span>
                                  </div>
                                )}
                                <input
                                  id={`kts_${member.key}`}
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  onChange={(e) => {
                                    const picked = e.target.files?.[0] ?? null;
                                    if (picked && picked.size > 3 * 1024 * 1024) {
                                      setSubmitError(
                                        `Foto KTS peserta ke-${idx + 1} terlalu besar (maks. 3 MB).`
                                      );
                                      e.target.value = "";
                                      return;
                                    }
                                    updateMember(member.key, { ktsFile: picked });
                                    setSubmitError("");
                                  }}
                                  className="sr-only"
                                />
                              </label>
                            </div>
                          )}
                        </motion.fieldset>
                      ))}
                    </AnimatePresence>

                    {selectedCabang &&
                      selectedCabang.kategori === "tim" &&
                      members.length < selectedCabang.max_anggota && (
                        <RippleButton
                          type="button"
                          onClick={addMember}
                          className="h-12 min-h-[48px] w-full rounded-[12px] bg-[#E3F1E8] text-[16px] font-semibold text-[#166534] hover:bg-[#d4eadb] active:scale-[0.99] dark:bg-[#122D1E] dark:text-[#86EFAC] dark:hover:bg-[#193b28]"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                          Tambah Peserta ({members.length}/{selectedCabang.max_anggota})
                          <RippleButtonRipples />
                        </RippleButton>
                      )}
                  </div>
                </section>

                {/* Bagian 3: Berkas Tambahan */}
                <AnimatePresence initial={false}>
                  {selectedCabang?.wajib_naskah === 1 && (
                    <motion.section
                      key="section-berkas-wrapper"
                      aria-labelledby="section-berkas"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0, transition: VIEW_TRANSITION }}
                      exit={{ opacity: 0, y: -4, transition: VIEW_EXIT }}
                      className="space-y-3"
                    >
                      <div className="px-4">
                        <h2
                          id="section-berkas"
                          className={`text-[13px] font-normal uppercase tracking-wide ${PUBLIC_MUTED_TEXT}`}
                        >
                          Berkas Tambahan
                        </h2>
                      </div>

                        <div>
                          <label
                            htmlFor="naskah_file"
                            className={`block px-1 text-[13px] font-medium ${PUBLIC_MUTED_TEXT}`}
                          >
                            Upload Naskah Lomba (Word / PDF){" "}
                            <span className="text-[#FF3B30]">*</span>
                          </label>
                          <label
                            htmlFor="naskah_file"
                            className="mt-1.5 flex min-h-[88px] cursor-pointer flex-col items-center justify-center gap-2 rounded-[12px] border border-dashed border-[#C6C6C8] bg-white px-4 py-4 text-center transition-[background-color,transform] duration-150 ease-out hover:bg-[#F9F9FB] active:scale-[0.99] focus-within:ring-2 focus-within:ring-[#15803D] dark:border-[#3A3A3A] dark:bg-[#141414] dark:hover:bg-[#1F1F1F]"
                          >
                            <AnimatePresence mode="wait" initial={false}>
                              {naskahFile ? (
                                <motion.div
                                  key="naskah-filled"
                                  initial={{ opacity: 0, scale: 0.97 }}
                                  animate={{ opacity: 1, scale: 1, transition: ITEM_TRANSITION }}
                                  exit={{ opacity: 0, scale: 0.97, transition: VIEW_EXIT }}
                                  className="flex w-full items-center gap-3 text-left"
                                >
                                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[10px] bg-[#E3F1E8] text-[#15803D] dark:bg-[#122D1E] dark:text-[#4ADE80]">
                                    <FileText className="h-5 w-5" aria-hidden="true" />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <span className="inline-flex max-w-full items-center rounded-full bg-[#E3F1E8] px-3 py-1 text-[12px] font-medium text-[#166534] dark:bg-[#122D1E] dark:text-[#86EFAC]">
                                      <span className="truncate">{naskahFile.name}</span>
                                    </span>
                                    <p className={`mt-1 text-[12px] ${PUBLIC_MUTED_TEXT}`}>
                                      {formatFileSize(naskahFile.size)} · Ketuk untuk ganti
                                    </p>
                                  </div>
                                </motion.div>
                              ) : (
                                <motion.div
                                  key="naskah-empty"
                                  initial={{ opacity: 0, scale: 0.97 }}
                                  animate={{ opacity: 1, scale: 1, transition: ITEM_TRANSITION }}
                                  exit={{ opacity: 0, scale: 0.97, transition: VIEW_EXIT }}
                                  className="flex flex-col items-center gap-1"
                                >
                                  <div className="flex items-center gap-2 text-[#15803D] dark:text-[#4ADE80]">
                                    <FileText className="h-5 w-5" aria-hidden="true" />
                                    <span className="text-[16px] font-semibold">
                                      Pilih file naskah (Word / PDF)
                                    </span>
                                  </div>
                                  <span className={`text-[12px] ${PUBLIC_MUTED_TEXT}`}>
                                    DOC, DOCX, atau PDF (maks. 8 MB)
                                  </span>
                                </motion.div>
                              )}
                            </AnimatePresence>
                            <input
                              id="naskah_file"
                              type="file"
                              required={!naskahFile}
                              accept=".doc,.docx,.pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf"
                              onChange={(e) => setNaskahFile(e.target.files?.[0] ?? null)}
                              className="sr-only"
                            />
                          </label>
                        </div>
                    </motion.section>
                  )}
                </AnimatePresence>

                {/* Bottom Sticky Safe-Area Bar */}
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0, transition: VIEW_TRANSITION }}
                  exit={{ opacity: 0, y: 10, transition: VIEW_EXIT }}
                  className="fixed inset-x-0 bottom-0 z-20 border-t border-[#C6C6C8]/70 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-[#262626] dark:bg-[#0A0A0A]"
                >
                  <div className="mx-auto max-w-[520px]">
                    <AnimatePresence initial={false}>
                      {submitError && (
                        <motion.div
                          key="submit-error"
                          role="alert"
                          aria-live="assertive"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0, transition: ITEM_TRANSITION }}
                          exit={{ opacity: 0, y: 4, transition: VIEW_EXIT }}
                          className="mb-2.5 flex items-start gap-2 rounded-[10px] border border-[#FF3B30]/30 bg-red-50 px-3 py-2.5 text-[13px] font-medium text-red-900 dark:border-red-400/30 dark:bg-red-950/60 dark:text-red-200"
                        >
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF3B30]" aria-hidden="true" />
                          <span>{submitError}</span>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <RippleButton
                      type="submit"
                      size="lg"
                      disabled={submitting}
                      className="h-12 min-h-[48px] w-full rounded-[12px] bg-[#15803D] text-[16px] font-semibold text-white hover:bg-[#166534] active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2 dark:bg-[#16A34A] dark:text-white dark:hover:bg-[#15803D]"
                    >
                      Periksa Data
                      <RippleButtonRipples />
                    </RippleButton>
                  </div>
                </motion.div>
              </motion.form>
            )}
          </AnimatePresence>
        </motion.main>

        <AnimatePresence initial={false}>
          {!selectedDaerah && !successData && (
            <motion.footer
              key="public-footer"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.24, delay: 0.12, ease: EASE_OUT } }}
              exit={{ opacity: 0, transition: VIEW_EXIT }}
              className={`px-4 py-6 text-center text-[12px] ${PUBLIC_MUTED_TEXT}`}
            >
              Panitia {config.settings.judul_acara}
            </motion.footer>
          )}
        </AnimatePresence>

        <FloatingWaButton
          aktif={config.settings.wa_aktif}
          contacts={config.settings.wa_contacts}
          defaultPesan={config.settings.wa_pesan}
          aboveStickyBar={Boolean(selectedDaerah) && !successData}
        />

      </div>
    </MotionConfig>
  );
}
