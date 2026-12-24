import * as React from "react";
import { createPortal } from "react-dom";
import { AlertCircle, Loader2, QrCode, Search } from "lucide-react";
import { fetchSantriPhoto, lookupSantriByNis, type SantriProfile } from "@/lib/api";
import { QrScannerModal } from "@/components/qr-scanner-modal";
import { Button } from "@/components/animate-ui/components/buttons/button";
import { Input } from "@/components/ui/input";

const MUTED = "text-[#6B6B70] dark:text-[#A1A1AA]";
const SECONDARY_BUTTON =
  "h-12 min-h-[48px] rounded-[10px] bg-[#E3F1E8] text-[15px] font-semibold text-[#166534] hover:bg-[#d4eadb] dark:bg-[#122D1E] dark:text-[#86EFAC] dark:hover:bg-[#193b28]";
const PRIMARY_BUTTON =
  "h-12 min-h-[48px] rounded-[10px] bg-[#15803D] text-[15px] font-semibold text-white hover:bg-[#166534] dark:bg-[#16A34A] dark:text-white dark:hover:bg-[#15803D]";

function SantriPhoto({ src, nama }: { src: string; nama: string }) {
  const [failed, setFailed] = React.useState(false);
  if (failed) return null;
  return (
    <img
      src={src}
      alt={`Foto ${nama}`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-28 w-21 shrink-0 rounded-[10px] bg-[#F2F2F7] object-cover dark:bg-[#1F1F1F]"
    />
  );
}

export function SantriIdentity({ santri }: { santri: SantriProfile }) {
  return (
    <div className="flex items-start gap-4">
      {santri.foto && <SantriPhoto key={santri.foto} src={santri.foto} nama={santri.nama} />}
      <dl className="min-w-0 flex-1 space-y-3">
        <div>
          <dt className={`text-[13px] ${MUTED}`}>Nama</dt>
          <dd className="text-[18px] font-semibold leading-snug text-black dark:text-[#F5F5F5]">
            {santri.nama}
          </dd>
        </div>
        <div className="grid grid-cols-3 gap-3 text-black dark:text-[#F5F5F5]">
          <div>
            <dt className={`text-[13px] ${MUTED}`}>Daerah</dt>
            <dd className="text-[16px] font-semibold">{santri.daerah}</dd>
          </div>
          <div>
            <dt className={`text-[13px] ${MUTED}`}>Kamar</dt>
            <dd className="text-[16px] font-semibold">{santri.asrama}</dd>
          </div>
          <div className="min-w-0">
            <dt className={`text-[13px] ${MUTED}`}>NIS</dt>
            <dd className="font-mono-code break-all text-[15px] font-medium tabular-nums">
              {santri.nis}
            </dd>
          </div>
        </div>
      </dl>
    </div>
  );
}

function PhotoUnlock({
  id,
  nis,
  onUnlocked,
}: {
  id: string;
  nis: string;
  onUnlocked: (foto: string) => void;
}) {
  const [tanggalLahir, setTanggalLahir] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");

  async function unlock() {
    if (loading || !tanggalLahir) return;
    setError("");
    setLoading(true);
    try {
      onUnlocked(await fetchSantriPhoto(nis, tanggalLahir));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat foto. Coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <label htmlFor={id} className={`block text-[13px] font-medium ${MUTED}`}>
        Tanggal lahir santri, untuk menampilkan foto
      </label>
      <div className="mt-1.5 flex items-center gap-2">
        <Input
          id={id}
          type="date"
          value={tanggalLahir}
          readOnly={loading}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}_error` : undefined}
          onChange={(e) => {
            setTanggalLahir(e.target.value);
            setError("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void unlock();
            }
          }}
          className="h-12 min-h-[48px] min-w-0 flex-1 rounded-[10px] border-0 bg-[#F2F2F7] px-3.5 text-base text-black focus-visible:ring-2 focus-visible:ring-[#15803D] md:text-base dark:bg-[#1F1F1F] dark:text-[#F5F5F5] dark:[color-scheme:dark] dark:focus-visible:ring-[#22C55E]"
        />
        <Button
          type="button"
          disabled={loading || !tanggalLahir}
          onClick={() => void unlock()}
          className={`${SECONDARY_BUTTON} shrink-0 px-4`}
        >
          {loading ? "Memuat" : "Lihat foto"}
        </Button>
      </div>
      {error && (
        <p
          id={`${id}_error`}
          role="alert"
          className="mt-2 text-[13px] font-medium text-red-700 dark:text-red-400"
        >
          {error}
        </p>
      )}
    </div>
  );
}

/** Cari santri dari NIS (ketik atau scan KTS), lalu minta konfirmasi sebelum dipakai. */
export function SantriLookup({
  id,
  initialNis = "",
  requiredDaerah,
  takenNis = [],
  onConfirm,
  onCancel,
}: {
  id: string;
  initialNis?: string;
  requiredDaerah?: string;
  takenNis?: string[];
  onConfirm: (santri: SantriProfile) => void;
  onCancel?: () => void;
}) {
  const [nis, setNis] = React.useState(initialNis);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  const [found, setFound] = React.useState<SantriProfile | null>(null);
  const [scannerOpen, setScannerOpen] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const confirmRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (found) confirmRef.current?.focus();
  }, [found]);

  async function search(rawNis: string) {
    const cleaned = rawNis.trim();
    if (loading) return;
    if (!/^[A-Za-z0-9._-]{4,25}$/.test(cleaned)) {
      setError("NIS terdiri dari 4-25 huruf atau angka, sesuai KTS.");
      return;
    }
    if (takenNis.some((n) => n.toLowerCase() === cleaned.toLowerCase())) {
      setError("Santri ini sudah ada di daftar peserta.");
      return;
    }

    setError("");
    setLoading(true);
    try {
      const santri = await lookupSantriByNis(cleaned);
      if (requiredDaerah && santri.daerah !== requiredDaerah) {
        setError(
          `${santri.nama} berasal dari Daerah ${santri.daerah}. Peserta harus dari Daerah ${requiredDaerah}.`
        );
        return;
      }
      setFound(santri);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memeriksa NIS. Coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  const handleDetected = React.useCallback((value: string) => {
    setScannerOpen(false);
    setNis(value.slice(0, 25));
    searchRef.current(value);
  }, []);
  const searchRef = React.useRef(search);
  searchRef.current = search;

  if (found) {
    return (
      <div
        ref={confirmRef}
        tabIndex={-1}
        role="group"
        aria-labelledby={`${id}_confirm`}
        className="space-y-4 rounded-[12px] bg-white p-4 outline-none dark:bg-[#141414] dark:shadow-[0_0_0_1px_rgba(255,255,255,0.08)]"
      >
        <h2
          id={`${id}_confirm`}
          className="text-[15px] font-semibold text-[#166534] dark:text-[#86EFAC]"
        >
          Apakah data ini sudah benar?
        </h2>
        <SantriIdentity santri={found} />
        {found.ada_foto && !found.foto && (
          <PhotoUnlock
            id={`${id}_tanggal_lahir`}
            nis={found.nis}
            onUnlocked={(foto) => setFound({ ...found, foto })}
          />
        )}
        <div className="grid grid-cols-2 gap-2.5">
          <Button
            type="button"
            className={SECONDARY_BUTTON}
            onClick={() => {
              setFound(null);
              window.setTimeout(() => inputRef.current?.select(), 0);
            }}
          >
            Bukan, ulangi
          </Button>
          <Button type="button" className={PRIMARY_BUTTON} onClick={() => onConfirm(found)}>
            Ya, benar
          </Button>
        </div>
        <p className={`text-[13px] leading-relaxed ${MUTED}`}>
          NIS cocok tetapi nama atau daerahnya keliru? Hubungi panitia sebelum mendaftar.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-[12px] bg-white p-4 dark:bg-[#141414] dark:shadow-[0_0_0_1px_rgba(255,255,255,0.08)]">
      <div>
        <label htmlFor={id} className={`block text-[13px] font-medium ${MUTED}`}>
          NIS (Nomor Induk Santri)
        </label>
        <div className="mt-1.5 flex items-center gap-2">
          <Input
            ref={inputRef}
            id={id}
            type="text"
            inputMode="numeric"
            maxLength={25}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            value={nis}
            readOnly={loading}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${id}_error` : undefined}
            onChange={(e) => {
              setNis(e.target.value.replace(/[^A-Za-z0-9._-]/g, "").slice(0, 25));
              setError("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void search(nis);
              }
            }}
            placeholder="Sesuai KTS"
            className="font-mono-code h-12 min-h-[48px] min-w-0 flex-1 rounded-[10px] border-0 bg-[#F2F2F7] px-3.5 text-base text-black tabular-nums placeholder:text-[#6B6B70] focus-visible:ring-2 focus-visible:ring-[#15803D] md:text-base dark:bg-[#1F1F1F] dark:text-[#F5F5F5] dark:placeholder:text-[#A1A1AA] dark:focus-visible:ring-[#22C55E]"
          />
          <Button
            type="button"
            disabled={loading || !nis.trim()}
            onClick={() => void search(nis)}
            className={`${PRIMARY_BUTTON} shrink-0 gap-1.5 px-4`}
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="h-4 w-4" aria-hidden="true" />
            )}
            {loading ? "Mencari" : "Cari"}
          </Button>
        </div>
      </div>

      {error && (
        <p
          id={`${id}_error`}
          role="alert"
          className="flex items-start gap-1.5 text-[13px] font-medium text-red-700 dark:text-red-400"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}

      <Button
        type="button"
        disabled={loading}
        onClick={() => {
          setError("");
          setScannerOpen(true);
        }}
        className={`${SECONDARY_BUTTON} w-full gap-2`}
      >
        <QrCode className="h-4 w-4" aria-hidden="true" />
        Scan QR di KTS
      </Button>

      {onCancel && (
        <Button
          type="button"
          variant="ghost"
          onClick={onCancel}
          className={`h-11 w-full rounded-[10px] text-[14px] font-medium ${MUTED}`}
        >
          Batal
        </Button>
      )}

      {createPortal(
        <QrScannerModal
          open={scannerOpen}
          onClose={() => setScannerOpen(false)}
          onDetected={handleDetected}
        />,
        document.body
      )}
    </div>
  );
}
