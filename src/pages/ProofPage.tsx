import * as React from "react";
import { MotionConfig, motion } from "motion/react";
import { ArrowLeft, CheckCircle2, Loader2, Printer } from "lucide-react";
import { apiJson } from "@/lib/api";
import {
  RippleButton,
  RippleButtonRipples,
} from "@/components/animate-ui/components/buttons/ripple";

interface BuktiData {
  kode_pendaftaran: string;
  daerah: string;
  cabang_nama: string;
  kategori: string;
  kategori_pilihan: string | null;
  nama_tim: string | null;
  nama_utama: string;
  asrama_utama: string;
  nis_utama_masked: string;
  status: string;
  created_at: string;
  anggota: Array<{
    urutan: number;
    nama: string;
    asrama: string;
    peran: string | null;
    nis_masked: string;
  }>;
}

export function ProofPage({
  kode,
  onNavigate,
}: {
  kode: string;
  onNavigate: (path: string) => void;
}) {
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const [judulAcara, setJudulAcara] = React.useState("");
  const [bukti, setBukti] = React.useState<BuktiData | null>(null);

  React.useEffect(() => {
    apiJson<{ ok: boolean; judul_acara: string; bukti: BuktiData }>(
      `/api/public/bukti/${encodeURIComponent(kode)}`
    )
      .then((res) => {
        setJudulAcara(res.judul_acara);
        setBukti(res.bukti);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Bukti tidak ditemukan.");
      })
      .finally(() => setLoading(false));
  }, [kode]);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F2F2F7] p-6 text-black dark:bg-[#07110C] dark:text-[#F0FDF4]">
        <Loader2 className="h-6 w-6 animate-spin text-[#15803D] dark:text-[#4ADE80]" />
      </div>
    );
  }

  if (error || !bukti) {
    return (
      <div className="min-h-dvh overflow-x-hidden bg-[#F2F2F7] px-4 py-12 text-black dark:bg-[#07110C] dark:text-[#F0FDF4]">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="mx-auto max-w-[520px] rounded-[12px] bg-white p-5 dark:bg-[#101E17] dark:shadow-[0_0_0_1px_rgba(134,239,172,0.1)]"
        >
          <h1 className="text-[17px] font-semibold">Bukti Tidak Tersedia</h1>
          <p className="mt-1 text-[14px] text-[#6B6B70] dark:text-[#9CAFA3]">{error}</p>
          <RippleButton
            onClick={() => onNavigate("/")}
            className="mt-4 h-12 min-h-[48px] w-full rounded-[12px] bg-[#E3F1E8] text-[16px] font-semibold text-[#166534] hover:bg-[#d4eadb] dark:bg-[#122D1E] dark:text-[#86EFAC]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Kembali ke Pendaftaran
            <RippleButtonRipples />
          </RippleButton>
        </motion.div>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-dvh flex-col overflow-x-hidden bg-[#F2F2F7] px-4 py-6 text-black dark:bg-[#07110C] dark:text-[#F0FDF4]">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto flex w-full max-w-[520px] flex-1 flex-col justify-between gap-6"
        >
          <div className="space-y-6">
            <div className="print-card space-y-6">
              <section className="flex flex-col items-center gap-3 pt-2 text-center">
                <motion.div
                  initial={{ opacity: 0, scale: 0.72 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ type: "spring", stiffness: 320, damping: 26, mass: 0.8 }}
                  className="flex h-16 w-16 items-center justify-center rounded-full bg-[#E3F1E8] text-[#16A34A] dark:bg-[#122D1E] dark:text-[#4ADE80]"
                >
                  <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
                </motion.div>
              <div className="space-y-1">
                <p className="text-[12px] font-semibold uppercase tracking-wider text-[#6B6B70] dark:text-[#9CAFA3]">
                  Kartu Bukti Pendaftaran Resmi
                </p>
                <h1 className="text-[26px] font-bold leading-tight tracking-[-0.3px] text-black sm:text-[30px] dark:text-[#F0FDF4]">
                  {judulAcara}
                </h1>
                <p className="mx-auto max-w-[36ch] text-[13px] leading-[18px] text-[#6B6B70] dark:text-[#9CAFA3]">
                  Simpan kode pendaftaran ini untuk verifikasi ulang di meja panitia.
                </p>
              </div>
              <div className="pt-1">
                <span
                  role="status"
                  className="font-mono-code inline-flex items-center justify-center rounded-full bg-[#E3F1E8] px-4 py-2 text-[17px] font-semibold tracking-wider text-[#166534] tabular-nums dark:bg-[#122D1E] dark:text-[#86EFAC]"
                >
                  {bukti.kode_pendaftaran}
                </span>
              </div>
            </section>

            <section
              aria-label="Ringkasan Pendaftaran"
              className="overflow-hidden rounded-[12px] bg-white dark:bg-[#101E17] dark:shadow-[0_0_0_1px_rgba(134,239,172,0.1)]"
            >
              <ul>
                {bukti.daerah && (
                  <li>
                    <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-3">
                      <span className="shrink-0 text-[15px] text-[#6B6B70] dark:text-[#9CAFA3]">
                        Daerah
                      </span>
                      <span className="text-right text-[16px] font-medium">
                        {bukti.daerah.toLowerCase().startsWith("asrama")
                          ? bukti.daerah
                          : `Asrama ${bukti.daerah}`}
                      </span>
                    </div>
                    <div
                      className="ml-4 h-[0.5px] bg-[#C6C6C8]/80 dark:bg-[#1E3529]"
                      aria-hidden="true"
                    />
                  </li>
                )}
                <li>
                  <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-3">
                    <span className="shrink-0 text-[15px] text-[#6B6B70] dark:text-[#9CAFA3]">
                      Cabang Lomba
                    </span>
                    <span className="text-right text-[16px] font-medium">{bukti.cabang_nama}</span>
                  </div>
                  <div
                    className="ml-4 h-[0.5px] bg-[#C6C6C8]/80 dark:bg-[#1E3529]"
                    aria-hidden="true"
                  />
                </li>
                {bukti.kategori_pilihan && (
                  <li>
                    <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-3">
                      <span className="shrink-0 text-[15px] text-[#6B6B70] dark:text-[#9CAFA3]">
                        Kategori
                      </span>
                      <span className="text-right text-[16px] font-medium">
                        {bukti.kategori_pilihan}
                      </span>
                    </div>
                    <div
                      className="ml-4 h-[0.5px] bg-[#C6C6C8]/80 dark:bg-[#1E3529]"
                      aria-hidden="true"
                    />
                  </li>
                )}
                {bukti.nama_tim && (
                  <li>
                    <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-3">
                      <span className="shrink-0 text-[15px] text-[#6B6B70] dark:text-[#9CAFA3]">
                        Nama Tim / Regu
                      </span>
                      <span className="text-right text-[16px] font-medium">{bukti.nama_tim}</span>
                    </div>
                    <div
                      className="ml-4 h-[0.5px] bg-[#C6C6C8]/80 dark:bg-[#1E3529]"
                      aria-hidden="true"
                    />
                  </li>
                )}
                <li>
                  <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-3">
                    <span className="shrink-0 text-[15px] text-[#6B6B70] dark:text-[#9CAFA3]">
                      Nama Peserta
                    </span>
                    <span className="text-right text-[16px] font-medium">{bukti.nama_utama}</span>
                  </div>
                  <div
                    className="ml-4 h-[0.5px] bg-[#C6C6C8]/80 dark:bg-[#1E3529]"
                    aria-hidden="true"
                  />
                </li>
                {bukti.anggota.length === 1 && bukti.anggota[0]?.peran && (
                  <li>
                    <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-3">
                      <span className="shrink-0 text-[15px] text-[#6B6B70] dark:text-[#9CAFA3]">
                        Peran
                      </span>
                      <span className="text-right text-[16px] font-medium">
                        {bukti.anggota[0].peran}
                      </span>
                    </div>
                    <div
                      className="ml-4 h-[0.5px] bg-[#C6C6C8]/80 dark:bg-[#1E3529]"
                      aria-hidden="true"
                    />
                  </li>
                )}
                <li>
                  <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-3">
                    <span className="shrink-0 text-[15px] text-[#6B6B70] dark:text-[#9CAFA3]">
                      Asrama
                    </span>
                    <span className="text-right text-[16px] font-medium">{bukti.asrama_utama}</span>
                  </div>
                  <div
                    className="ml-4 h-[0.5px] bg-[#C6C6C8]/80 dark:bg-[#1E3529]"
                    aria-hidden="true"
                  />
                </li>
                <li>
                  <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-3">
                    <span className="shrink-0 text-[15px] text-[#6B6B70] dark:text-[#9CAFA3]">
                      NIS
                    </span>
                    <span className="font-mono-code text-right text-[16px] font-medium tabular-nums">
                      {bukti.nis_utama_masked}
                    </span>
                  </div>
                  <div
                    className="ml-4 h-[0.5px] bg-[#C6C6C8]/80 dark:bg-[#1E3529]"
                    aria-hidden="true"
                  />
                </li>
                <li>
                  <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-3">
                    <span className="shrink-0 text-[15px] text-[#6B6B70] dark:text-[#9CAFA3]">
                      Status Verifikasi
                    </span>
                    <span className="text-right text-[15px] font-semibold uppercase text-[#15803D] dark:text-[#4ADE80]">
                      {bukti.status}
                    </span>
                  </div>
                </li>
              </ul>
            </section>

            {bukti.anggota.length > 1 && (
              <section className="space-y-2">
                <h2 className="px-4 text-[13px] font-normal uppercase tracking-wide text-[#6B6B70] dark:text-[#9CAFA3]">
                  Daftar Anggota ({bukti.anggota.length})
                </h2>
                <div className="overflow-hidden rounded-[12px] bg-white dark:bg-[#101E17] dark:shadow-[0_0_0_1px_rgba(134,239,172,0.1)]">
                  <ul>
                    {bukti.anggota.map((a, idx) => (
                      <li key={a.urutan}>
                        <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-3">
                          <div className="min-w-0">
                            <p className="truncate text-[16px] font-medium">
                              {a.urutan}. {a.nama}
                            </p>
                            <p className="text-[12px] text-[#6B6B70] dark:text-[#9CAFA3]">
                              {a.peran ? `${a.asrama} · ${a.peran}` : a.asrama}
                            </p>
                          </div>
                          <span className="font-mono-code shrink-0 text-[14px] text-[#6B6B70] tabular-nums dark:text-[#9CAFA3]">
                            {a.nis_masked}
                          </span>
                        </div>
                        {idx < bukti.anggota.length - 1 && (
                          <div
                            className="ml-4 h-[0.5px] bg-[#C6C6C8]/80 dark:bg-[#1E3529]"
                            aria-hidden="true"
                          />
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            )}
          </div>
        </div>

        <footer className="no-print flex flex-col gap-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <RippleButton
            onClick={() => window.print()}
            className="h-12 min-h-[48px] w-full rounded-[12px] bg-[#15803D] text-[16px] font-semibold text-white hover:bg-[#166534] active:scale-[0.99] dark:bg-[#16A34A] dark:text-white dark:hover:bg-[#15803D]"
          >
            <Printer className="h-5 w-5" aria-hidden="true" />
            Unduh / Cetak Bukti Pendaftaran
            <RippleButtonRipples />
          </RippleButton>

          <RippleButton
            variant="ghost"
            onClick={() => onNavigate("/")}
            className="h-12 min-h-[48px] w-full rounded-[12px] text-[16px] font-semibold text-[#166534] hover:bg-[#E3F1E8]/70 dark:text-[#86EFAC] dark:hover:bg-[#122D1E]"
          >
            Daftarkan Lomba Lain
            <RippleButtonRipples />
          </RippleButton>
        </footer>
        </motion.div>
      </div>
    </MotionConfig>
  );
}
