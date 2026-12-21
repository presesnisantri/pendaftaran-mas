import * as React from "react";
import { MotionConfig, motion } from "motion/react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileText,
  ImagePlus,
  Loader2,
  Save,
  X,
} from "lucide-react";
import { apiJson, isValidAsramaForDaerah, type RevisionPayload } from "@/lib/api";
import { compressImageFile } from "@/lib/image-compress";
import {
  RippleButton,
  RippleButtonRipples,
} from "@/components/animate-ui/components/buttons/ripple";

interface MemberDraft {
  id: number;
  urutan: number;
  nama: string;
  asrama: string;
  nis: string;
  peran: string;
  has_kts: boolean;
}

function formatExpiry(ms: number): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString("id-ID");
  }
}

export function EditRegistrationPage({
  token,
  onNavigate,
}: {
  token: string;
  onNavigate: (path: string) => void;
}) {
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState("");
  const [judulAcara, setJudulAcara] = React.useState("");
  const [data, setData] = React.useState<RevisionPayload | null>(null);

  const [kategoriPilihan, setKategoriPilihan] = React.useState("");
  const [namaTim, setNamaTim] = React.useState("");
  const [members, setMembers] = React.useState<MemberDraft[]>([]);

  const [ktsFiles, setKtsFiles] = React.useState<Record<number, File | null>>({});
  const [kkFile, setKkFile] = React.useState<File | null>(null);
  const [naskahFile, setNaskahFile] = React.useState<File | null>(null);

  const [submitError, setSubmitError] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [successInfo, setSuccessInfo] = React.useState<{
    kode_pendaftaran: string;
    replaced_files: number;
  } | null>(null);

  React.useEffect(() => {
    if (!token) {
      setLoadError("Link revisi tidak valid.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError("");
    apiJson<{ ok: boolean; judul_acara: string; revisi: RevisionPayload }>(
      `/api/public/revisi/${encodeURIComponent(token)}`
    )
      .then((res) => {
        setJudulAcara(res.judul_acara);
        setData(res.revisi);
        setKategoriPilihan(res.revisi.kategori_pilihan || "");
        setNamaTim(res.revisi.nama_tim || "");
        setMembers(res.revisi.anggota.map((a) => ({ ...a })));
      })
      .catch((err) => {
        setLoadError(
          err instanceof Error
            ? err.message
            : "Link revisi tidak valid atau sudah kedaluwarsa."
        );
      })
      .finally(() => setLoading(false));
  }, [token]);

  const updateMember = (id: number, patch: Partial<MemberDraft>) => {
    setMembers((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const handleImagePick = async (
    file: File | undefined,
    onSet: (f: File | null) => void,
    label: string
  ) => {
    if (!file) return;
    setSubmitError("");
    try {
      const compressed = await compressImageFile(file);
      if (compressed.size > 3 * 1024 * 1024) {
        setSubmitError(`${label} maksimal 3 MB setelah kompresi.`);
        return;
      }
      onSet(compressed);
    } catch {
      setSubmitError(`Gagal memproses ${label}. Pastikan file berupa gambar JPG/PNG/WebP.`);
    }
  };

  const handleNaskahPick = (file: File | undefined) => {
    if (!file) return;
    setSubmitError("");
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".pdf") && !lower.endsWith(".doc") && !lower.endsWith(".docx")) {
      setSubmitError("File naskah harus berformat PDF, DOC, atau DOCX.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setSubmitError("File naskah maksimal 8 MB.");
      return;
    }
    setNaskahFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setSubmitError("");

    if (data.kategori_opsi_list.length > 0 && !kategoriPilihan) {
      setSubmitError("Kategori pilihan wajib dipilih.");
      return;
    }
    if (data.kategori === "tim" && data.nama_tim_aktif && namaTim.trim() && namaTim.trim().length < 2) {
      setSubmitError("Nama tim/regu minimal 2 karakter jika diisi.");
      return;
    }

    const seenNis = new Set<string>();
    for (let i = 0; i < members.length; i++) {
      const m = members[i];
      if (m.nama.trim().length < 2) {
        setSubmitError(`Nama peserta ke-${i + 1} minimal 2 karakter.`);
        return;
      }
      if (!isValidAsramaForDaerah(m.asrama, data.daerah)) {
        setSubmitError(
          `Asrama peserta ke-${i + 1} harus diawali kode Daerah ${data.daerah} (contoh: ${data.daerah}-1, ${data.daerah} 2).`
        );
        return;
      }
      if (!/^[A-Za-z0-9._-]{4,25}$/.test(m.nis.trim())) {
        setSubmitError(`NIS peserta ke-${i + 1} tidak valid (4-25 karakter huruf/angka).`);
        return;
      }
      const nisKey = m.nis.trim().toLowerCase();
      if (seenNis.has(nisKey)) {
        setSubmitError(`NIS ${m.nis.trim()} duplikat di dalam tim yang sama.`);
        return;
      }
      seenNis.add(nisKey);
      if (data.peran_anggota_list.length > 0 && !m.peran) {
        setSubmitError(`Peran peserta ke-${i + 1} wajib dipilih.`);
        return;
      }
    }

    const formData = new FormData();
    formData.append("kategori_pilihan", kategoriPilihan);
    formData.append("nama_tim", namaTim.trim());
    formData.append(
      "anggota",
      JSON.stringify(
        members.map((m) => ({
          id: m.id,
          nama: m.nama.trim(),
          asrama: m.asrama.trim(),
          nis: m.nis.trim(),
          peran: m.peran,
        }))
      )
    );

    members.forEach((m, idx) => {
      const f = ktsFiles[m.id];
      if (f) {
        formData.append(`kts_${idx}`, f);
      }
    });
    if (kkFile) formData.append("kk", kkFile);
    if (naskahFile) formData.append("naskah", naskahFile);

    setSubmitting(true);
    try {
      const res = await apiJson<{
        ok: boolean;
        kode_pendaftaran: string;
        replaced_files: number;
      }>(`/api/public/revisi/${encodeURIComponent(token)}`, {
        method: "POST",
        body: formData,
      });
      setSuccessInfo({
        kode_pendaftaran: res.kode_pendaftaran,
        replaced_files: res.replaced_files,
      });
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Gagal menyimpan revisi pendaftaran."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F2F2F7] p-6 text-black dark:bg-[#07110C] dark:text-[#F0FDF4]">
        <Loader2 className="h-6 w-6 animate-spin text-[#15803D] dark:text-[#4ADE80]" />
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div className="min-h-dvh overflow-x-hidden bg-[#F2F2F7] px-4 py-12 text-black dark:bg-[#07110C] dark:text-[#F0FDF4]">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="mx-auto max-w-[520px] rounded-[12px] bg-white p-6 text-center shadow-sm dark:bg-[#101E17] dark:shadow-[0_0_0_1px_rgba(134,239,172,0.1)]"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400">
            <AlertCircle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-3 text-[18px] font-semibold">Link Revisi Tidak Tersedia</h1>
          <p className="mt-1.5 text-[14px] text-[#6B6B70] dark:text-[#9CAFA3]">
            {loadError || "Link revisi tidak valid atau sudah digunakan."}
          </p>
          <RippleButton
            onClick={() => onNavigate("/")}
            className="mt-5 h-12 min-h-[48px] w-full rounded-[12px] bg-[#E3F1E8] text-[15px] font-semibold text-[#166534] hover:bg-[#d4eadb] dark:bg-[#122D1E] dark:text-[#86EFAC]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Kembali ke Beranda
            <RippleButtonRipples />
          </RippleButton>
        </motion.div>
      </div>
    );
  }

  if (successInfo) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="min-h-dvh overflow-x-hidden bg-[#F2F2F7] px-4 py-12 text-black dark:bg-[#07110C] dark:text-[#F0FDF4]">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24 }}
            className="mx-auto max-w-[520px] rounded-[12px] bg-white p-6 text-center shadow-sm dark:bg-[#101E17] dark:shadow-[0_0_0_1px_rgba(134,239,172,0.1)]"
          >
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#E3F1E8] text-[#16A34A] dark:bg-[#122D1E] dark:text-[#4ADE80]">
              <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-[22px] font-bold">Revisi Berhasil Dikirim</h1>
            <p className="mt-1.5 text-[14px] text-[#6B6B70] dark:text-[#9CAFA3]">
              Perubahan data dan berkas untuk kode pendaftaran{" "}
              <strong className="font-mono text-black dark:text-[#F0FDF4]">
                {successInfo.kode_pendaftaran}
              </strong>{" "}
              sudah tersimpan.
            </p>
            <p className="mt-2 rounded-[10px] bg-[#E3F1E8]/70 px-3 py-2 text-[13px] text-[#166534] dark:bg-[#122D1E] dark:text-[#86EFAC]">
              Status pendaftaran otomatis kembali ke <strong>Terdaftar</strong> agar
              diverifikasi ulang oleh panitia. Link revisi ini sudah tidak berlaku lagi.
            </p>
            {successInfo.replaced_files > 0 && (
              <p className="mt-2 text-[12px] text-[#6B6B70] dark:text-[#9CAFA3]">
                {successInfo.replaced_files} berkas lama telah diperbarui dengan versi terbaru.
              </p>
            )}
            <RippleButton
              onClick={() => onNavigate("/")}
              className="mt-6 h-12 min-h-[48px] w-full rounded-[12px] bg-[#15803D] text-[15px] font-semibold text-white hover:bg-[#166534]"
            >
              Kembali ke Halaman Utama
              <RippleButtonRipples />
            </RippleButton>
          </motion.div>
        </div>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh overflow-x-hidden bg-[#F2F2F7] px-4 py-6 text-black dark:bg-[#07110C] dark:text-[#F0FDF4]">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-[560px] space-y-4"
        >
          <div className="text-center">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[#15803D] dark:text-[#4ADE80]">
              Revisi Pendaftaran
            </p>
            <h1 className="mt-1 text-[24px] font-bold leading-tight tracking-[-0.3px]">
              {judulAcara}
            </h1>
            <p className="mt-1 text-[13px] text-[#6B6B70] dark:text-[#9CAFA3]">
              Perbaiki data atau unggah ulang berkas yang diminta panitia.
            </p>
          </div>

          {/* Info read-only */}
          <div className="rounded-[12px] bg-white p-4 shadow-sm dark:bg-[#101E17] dark:shadow-[0_0_0_1px_rgba(134,239,172,0.1)]">
            <div className="grid grid-cols-2 gap-3 text-[13px]">
              <div>
                <p className="text-[#6B6B70] dark:text-[#9CAFA3]">Kode Pendaftaran</p>
                <p className="font-mono font-semibold">{data.kode_pendaftaran}</p>
              </div>
              <div>
                <p className="text-[#6B6B70] dark:text-[#9CAFA3]">Daerah Asal</p>
                <p className="font-semibold">Daerah {data.daerah}</p>
              </div>
              <div className="col-span-2">
                <p className="text-[#6B6B70] dark:text-[#9CAFA3]">Cabang Lomba</p>
                <p className="font-semibold">{data.cabang_nama}</p>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-1.5 rounded-[8px] bg-[#F2F2F7] px-2.5 py-1.5 text-[12px] text-[#6B6B70] dark:bg-[#0B1711] dark:text-[#9CAFA3]">
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Link berlaku hingga{" "}
                <strong className="text-black dark:text-[#F0FDF4]">
                  {formatExpiry(data.expires_at)}
                </strong>{" "}
                (1x kirim).
              </span>
            </div>
          </div>

          {data.revisi_catatan && (
            <div className="rounded-[12px] border border-amber-200 bg-amber-50 p-4 text-[13px] text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
              <p className="font-semibold">Catatan dari Panitia</p>
              <p className="mt-0.5 leading-relaxed">{data.revisi_catatan}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Kategori & Nama Tim */}
            {(data.kategori_opsi_list.length > 0 ||
              (data.kategori === "tim" && data.nama_tim_aktif)) && (
              <div className="space-y-3 rounded-[12px] bg-white p-4 shadow-sm dark:bg-[#101E17] dark:shadow-[0_0_0_1px_rgba(134,239,172,0.1)]">
                {data.kategori_opsi_list.length > 0 && (
                  <div>
                    <label
                      htmlFor="rev_kategori"
                      className="block text-[13px] font-semibold"
                    >
                      Kategori Lomba
                    </label>
                    <select
                      id="rev_kategori"
                      value={kategoriPilihan}
                      onChange={(e) => setKategoriPilihan(e.target.value)}
                      className="mt-1.5 h-11 w-full rounded-[10px] border border-[#D1D5DB] bg-white px-3 text-[14px] outline-none focus:border-[#15803D] dark:border-[#243B2E] dark:bg-[#0B1711]"
                    >
                      {data.kategori_opsi_list.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {data.kategori === "tim" && data.nama_tim_aktif && (
                  <div>
                    <label
                      htmlFor="rev_nama_tim"
                      className="block text-[13px] font-semibold"
                    >
                      Nama Tim / Regu
                    </label>
                    <input
                      id="rev_nama_tim"
                      type="text"
                      value={namaTim}
                      onChange={(e) => setNamaTim(e.target.value)}
                      placeholder="Opsional"
                      className="mt-1.5 h-11 w-full rounded-[10px] border border-[#D1D5DB] bg-white px-3 text-[14px] outline-none focus:border-[#15803D] dark:border-[#243B2E] dark:bg-[#0B1711]"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Data Peserta */}
            {members.map((m, idx) => {
              const selectedKts = ktsFiles[m.id] ?? null;
              return (
                <div
                  key={m.id}
                  className="space-y-3 rounded-[12px] bg-white p-4 shadow-sm dark:bg-[#101E17] dark:shadow-[0_0_0_1px_rgba(134,239,172,0.1)]"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-[14px] font-semibold">
                      {data.kategori === "tim"
                        ? `Peserta ${idx + 1}`
                        : "Data Peserta"}
                    </h2>
                    <span className="text-[11px] font-medium text-[#6B6B70] dark:text-[#9CAFA3]">
                      Daerah {data.daerah}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <label
                        htmlFor={`rev_nama_${m.id}`}
                        className="block text-[12px] font-medium text-[#6B6B70] dark:text-[#9CAFA3]"
                      >
                        Nama Lengkap
                      </label>
                      <input
                        id={`rev_nama_${m.id}`}
                        type="text"
                        required
                        value={m.nama}
                        onChange={(e) => updateMember(m.id, { nama: e.target.value })}
                        className="mt-1 h-11 w-full rounded-[10px] border border-[#D1D5DB] bg-white px-3 text-[14px] outline-none focus:border-[#15803D] dark:border-[#243B2E] dark:bg-[#0B1711]"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor={`rev_asrama_${m.id}`}
                          className="block text-[12px] font-medium text-[#6B6B70] dark:text-[#9CAFA3]"
                        >
                          Asrama / Kamar
                        </label>
                        <input
                          id={`rev_asrama_${m.id}`}
                          type="text"
                          required
                          value={m.asrama}
                          onChange={(e) =>
                            updateMember(m.id, { asrama: e.target.value })
                          }
                          placeholder={`Contoh: ${data.daerah}-1`}
                          className="mt-1 h-11 w-full rounded-[10px] border border-[#D1D5DB] bg-white px-3 text-[14px] outline-none focus:border-[#15803D] dark:border-[#243B2E] dark:bg-[#0B1711]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`rev_nis_${m.id}`}
                          className="block text-[12px] font-medium text-[#6B6B70] dark:text-[#9CAFA3]"
                        >
                          NIS (sesuai KTS)
                        </label>
                        <input
                          id={`rev_nis_${m.id}`}
                          type="text"
                          required
                          value={m.nis}
                          onChange={(e) =>
                            updateMember(m.id, { nis: e.target.value })
                          }
                          className="mt-1 h-11 w-full rounded-[10px] border border-[#D1D5DB] bg-white px-3 text-[14px] outline-none focus:border-[#15803D] dark:border-[#243B2E] dark:bg-[#0B1711]"
                        />
                      </div>
                    </div>

                    {data.peran_anggota_list.length > 0 && (
                      <div>
                        <label
                          htmlFor={`rev_peran_${m.id}`}
                          className="block text-[12px] font-medium text-[#6B6B70] dark:text-[#9CAFA3]"
                        >
                          Peran / Kategori Anggota
                        </label>
                        <select
                          id={`rev_peran_${m.id}`}
                          value={m.peran}
                          onChange={(e) =>
                            updateMember(m.id, { peran: e.target.value })
                          }
                          className="mt-1 h-11 w-full rounded-[10px] border border-[#D1D5DB] bg-white px-3 text-[14px] outline-none focus:border-[#15803D] dark:border-[#243B2E] dark:bg-[#0B1711]"
                        >
                          {data.peran_anggota_list.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {/* Ganti Foto KTS (opsional) */}
                    <div className="pt-1">
                      <p className="text-[12px] font-medium text-[#6B6B70] dark:text-[#9CAFA3]">
                        Foto KTS (Opsional — pilih file baru hanya jika ingin mengganti)
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-dashed border-[#15803D]/50 bg-[#E3F1E8]/40 px-3 py-2 text-[13px] font-medium text-[#166534] hover:bg-[#E3F1E8] dark:border-[#4ADE80]/40 dark:bg-[#122D1E]/70 dark:text-[#86EFAC]">
                          <ImagePlus className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {selectedKts ? "Ganti Pilihan" : "Pilih Foto KTS Baru"}
                          </span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            onChange={(e) => {
                              handleImagePick(
                                e.target.files?.[0],
                                (file) =>
                                  setKtsFiles((prev) => ({
                                    ...prev,
                                    [m.id]: file,
                                  })),
                                `Foto KTS peserta ke-${idx + 1}`
                              );
                              e.target.value = "";
                            }}
                          />
                        </label>
                        {selectedKts ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#E3F1E8] px-2.5 py-1 text-[12px] font-medium text-[#166534] dark:bg-[#122D1E] dark:text-[#86EFAC]">
                            {selectedKts.name}
                            <button
                              type="button"
                              onClick={() =>
                                setKtsFiles((prev) => ({ ...prev, [m.id]: null }))
                              }
                              aria-label="Batalkan pilihan foto KTS baru"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </span>
                        ) : (
                          <span className="text-[12px] text-[#6B6B70] dark:text-[#9CAFA3]">
                            {m.has_kts
                              ? "Memakai foto KTS sebelumnya"
                              : "Belum ada foto KTS"}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Berkas KK & Naskah */}
            {(data.wajib_kk || data.has_kk || data.wajib_naskah || data.has_naskah) && (
              <div className="space-y-3 rounded-[12px] bg-white p-4 shadow-sm dark:bg-[#101E17] dark:shadow-[0_0_0_1px_rgba(134,239,172,0.1)]">
                <h2 className="text-[14px] font-semibold">Berkas Pendukung</h2>

                {(data.wajib_kk || data.has_kk) && (
                  <div>
                    <p className="text-[12px] font-medium text-[#6B6B70] dark:text-[#9CAFA3]">
                      Foto Kartu Keluarga (KK) — opsional ganti
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-dashed border-[#15803D]/50 bg-[#E3F1E8]/40 px-3 py-2 text-[13px] font-medium text-[#166534] hover:bg-[#E3F1E8] dark:border-[#4ADE80]/40 dark:bg-[#122D1E]/70 dark:text-[#86EFAC]">
                        <ImagePlus className="h-4 w-4" aria-hidden="true" />
                        <span>{kkFile ? "Ganti Pilihan" : "Pilih Foto KK Baru"}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            handleImagePick(
                              e.target.files?.[0],
                              setKkFile,
                              "Foto Kartu Keluarga (KK)"
                            );
                            e.target.value = "";
                          }}
                        />
                      </label>
                      {kkFile ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#E3F1E8] px-2.5 py-1 text-[12px] font-medium text-[#166534] dark:bg-[#122D1E] dark:text-[#86EFAC]">
                          {kkFile.name}
                          <button
                            type="button"
                            onClick={() => setKkFile(null)}
                            aria-label="Batalkan pilihan foto KK baru"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      ) : (
                        <span className="text-[12px] text-[#6B6B70] dark:text-[#9CAFA3]">
                          {data.has_kk ? "Memakai foto KK sebelumnya" : "Belum diunggah"}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {(data.wajib_naskah || data.has_naskah) && (
                  <div>
                    <p className="text-[12px] font-medium text-[#6B6B70] dark:text-[#9CAFA3]">
                      File Naskah (PDF / Word) — opsional ganti
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-dashed border-[#15803D]/50 bg-[#E3F1E8]/40 px-3 py-2 text-[13px] font-medium text-[#166534] hover:bg-[#E3F1E8] dark:border-[#4ADE80]/40 dark:bg-[#122D1E]/70 dark:text-[#86EFAC]">
                        <FileText className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {naskahFile ? "Ganti Pilihan" : "Pilih Naskah Baru"}
                        </span>
                        <input
                          type="file"
                          accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                          className="hidden"
                          onChange={(e) => {
                            handleNaskahPick(e.target.files?.[0]);
                            e.target.value = "";
                          }}
                        />
                      </label>
                      {naskahFile ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#E3F1E8] px-2.5 py-1 text-[12px] font-medium text-[#166534] dark:bg-[#122D1E] dark:text-[#86EFAC]">
                          {naskahFile.name}
                          <button
                            type="button"
                            onClick={() => setNaskahFile(null)}
                            aria-label="Batalkan pilihan naskah baru"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      ) : (
                        <span className="text-[12px] text-[#6B6B70] dark:text-[#9CAFA3]">
                          {data.has_naskah
                            ? `File saat ini: ${data.naskah_nama_file || "Naskah tersimpan"}`
                            : "Belum diunggah"}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {submitError && (
              <div className="flex items-start gap-2 rounded-[10px] border border-red-200 bg-red-50 p-3 text-[13px] text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            )}

            <RippleButton
              type="submit"
              disabled={submitting}
              className="h-12 min-h-[48px] w-full rounded-[12px] bg-[#15803D] text-[16px] font-semibold text-white hover:bg-[#166534] disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Menyimpan Revisi...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  Kirim Revisi Pendaftaran
                </>
              )}
              <RippleButtonRipples />
            </RippleButton>
          </form>
        </motion.div>
      </div>
    </MotionConfig>
  );
}
