import * as React from "react";
import { RefreshCw } from "lucide-react";
import {
  RippleButton,
  RippleButtonRipples,
} from "@/components/animate-ui/components/buttons/ripple";
import { apiJson } from "@/lib/api";

interface Dilewati {
  kode: string;
  nama: string;
  nis: string;
  alasan: string;
}

/** Mengisi data lahir dan asal peserta lama dari SIP. Tidak tampil bila semua sudah lengkap. */
export function LengkapiBiodata() {
  const [kosong, setKosong] = React.useState<number | null>(null);
  const [diproses, setDiproses] = React.useState<number | null>(null);
  const [dilewati, setDilewati] = React.useState<Dilewati[]>([]);
  const [error, setError] = React.useState("");
  const [selesai, setSelesai] = React.useState(false);
  const aktif = React.useRef(true);

  const muatJumlah = React.useCallback(async () => {
    const res = await apiJson<{ total: number }>("/api/admin/biodata-kosong");
    if (aktif.current) setKosong(res.total);
  }, []);

  React.useEffect(() => {
    aktif.current = true;
    muatJumlah().catch(() => {});
    return () => {
      aktif.current = false;
    };
  }, [muatJumlah]);

  async function jalankan() {
    setError("");
    setSelesai(false);
    setDilewati([]);
    setDiproses(0);
    try {
      let afterId: number | null = 0;
      while (afterId !== null && aktif.current) {
        const res: { diproses: number; dilewati: Dilewati[]; next_after_id: number | null } =
          await apiJson("/api/admin/lengkapi-biodata", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ after_id: afterId }),
          });
        setDiproses((n) => (n ?? 0) + res.diproses);
        setDilewati((list) => [...list, ...res.dilewati]);
        afterId = res.next_after_id;
      }
      setSelesai(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal melengkapi data dari SIP.");
    } finally {
      setDiproses(null);
      await muatJumlah().catch(() => {});
    }
  }

  if (kosong === null || (kosong === 0 && !selesai)) return null;
  const berjalan = diproses !== null;

  return (
    <div className="rounded-lg border p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-muted-foreground">
          {berjalan
            ? `Mengambil data dari SIP: ${diproses} peserta diperiksa`
            : kosong === 0
              ? "Data lahir dan asal semua peserta sudah lengkap."
              : `${kosong} peserta belum punya data lahir atau asal yang lengkap.`}
        </p>
        {kosong > 0 && (
          <RippleButton type="button" variant="outline" size="sm" onClick={jalankan} disabled={berjalan}>
            <RefreshCw className={berjalan ? "size-3.5 animate-spin" : "size-3.5"} />
            {berjalan ? "Memproses..." : "Lengkapi data dari SIP"}
            <RippleButtonRipples />
          </RippleButton>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-destructive">
          {error}
        </p>
      )}
      {dilewati.length > 0 && (
        <div className="mt-2 border-t pt-2">
          <p className="font-semibold">Perlu dicek ({dilewati.length})</p>
          <ul className="mt-1 max-h-32 space-y-1 overflow-y-auto">
            {dilewati.map((d, i) => (
              <li key={`${d.kode}-${d.nis}-${i}`}>
                {d.nama} <span className="text-muted-foreground">({d.kode}, NIS {d.nis})</span>:{" "}
                {d.alasan}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
