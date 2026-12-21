import * as React from "react";
import { motion } from "motion/react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FolderKanban,
  Home,
  Loader2,
  LogOut,
  Plus,
  Search,
  Settings,
  Shield,
  Trash2,
  Trophy,
  Users,
} from "lucide-react";
import {
  DAERAH_LIST,
  adminFileUrl,
  apiJson,
  type AdminCabang,
  type AnggotaRow,
  type PendaftaranRow,
  type WaContact,
} from "@/lib/api";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
} from "@/components/animate-ui/components/radix/sidebar";
import {
  Tabs,
  TabsContent,
  TabsContents,
  TabsList,
  TabsTrigger,
} from "@/components/animate-ui/components/radix/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/animate-ui/components/radix/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/animate-ui/components/radix/alert-dialog";
import { AnimateSelect } from "@/components/animate-ui/components/radix/select-dropdown";
import { Switch } from "@/components/animate-ui/components/radix/switch";
import { Button } from "@/components/animate-ui/components/buttons/button";
import {
  RippleButton,
  RippleButtonRipples,
} from "@/components/animate-ui/components/buttons/ripple";
import { SlidingNumber } from "@/components/animate-ui/primitives/texts/sliding-number";
import { Input } from "@/components/ui/input";
import { ThemeTogglerButton } from "@/components/animate-ui/components/buttons/theme-toggler";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsMobile } from "@/hooks/use-mobile";
import { AdminMobileDashboard } from "@/components/admin-mobile-dashboard";
import {
  AddDaerahRow,
  AnnouncementTextarea,
  AnnouncementWidget,
  AsramaCountWidget,
  CountdownWidget,
  DraftInput,
  DraftTextarea,
  type DaerahCabangCountItem,
  type DaerahCountItem,
} from "@/components/dashboard-widgets";

interface StatsData {
  total_pendaftaran: number;
  total_peserta: number;
  status_counts: Array<{ status: string; total: number }>;
  per_daerah?: DaerahCountItem[];
  per_daerah_cabang?: DaerahCabangCountItem[];
}

type AdminSection = "beranda" | "peserta" | "cabang" | "pengaturan";

const STATUS_BADGE: Record<string, string> = {
  terdaftar:
    "bg-secondary text-secondary-foreground border-border",
  terverifikasi:
    "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
  ditolak:
    "bg-destructive/10 text-destructive border-destructive/25",
};

const SECTION_META: Record<AdminSection, { title: string; subtitle: string }> = {
  beranda: {
    title: "Beranda",
    subtitle: "Ringkasan pendaftaran, pengumuman, dan hitung mundur penutupan.",
  },
  peserta: {
    title: "Peserta & Berkas",
    subtitle: "Verifikasi data santri, foto KTS, KK, dan naskah lomba.",
  },
  cabang: {
    title: "Cabang Lomba",
    subtitle: "Atur cabang lomba serta kewajiban upload KK dan Naskah.",
  },
  pengaturan: {
    title: "Pengaturan",
    subtitle: "Konfigurasi judul acara, buka/tutup formulir, dan cetak bukti.",
  },
};

export function AdminDashboardPage({
  admin,
  onLogout,
  onNavigate,
}: {
  admin: { username: string; nama: string };
  onLogout: () => void;
  onNavigate: (path: string) => void;
}) {
  const isMobile = useIsMobile();
  const [activeSection, setActiveSection] = React.useState<AdminSection>("beranda");

  const [stats, setStats] = React.useState<StatsData>({
    total_pendaftaran: 0,
    total_peserta: 0,
    status_counts: [],
  });
  const [cabangList, setCabangList] = React.useState<AdminCabang[]>([]);
  const [regList, setRegList] = React.useState<PendaftaranRow[]>([]);
  const [allRegSnapshot, setAllRegSnapshot] = React.useState<PendaftaranRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const PAGE_SIZE = 50;
  const [regPage, setRegPage] = React.useState(1);
  const [regTotal, setRegTotal] = React.useState(0);
  const [regTotalPages, setRegTotalPages] = React.useState(1);

  // Filter peserta
  const [filterDaerah, setFilterDaerah] = React.useState("");
  const [filterCabang, setFilterCabang] = React.useState("");
  const [filterStatus, setFilterStatus] = React.useState("");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const hasLoadedOnceRef = React.useRef(false);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const filtersRef = React.useRef({
    daerah: filterDaerah,
    cabang: filterCabang,
    status: filterStatus,
    q: debouncedSearch,
  });
  filtersRef.current = {
    daerah: filterDaerah,
    cabang: filterCabang,
    status: filterStatus,
    q: debouncedSearch,
  };

  // Detail & Media Dialog
  const [detailOpen, setDetailOpen] = React.useState(false);
  const [detailLoading, setDetailLoading] = React.useState(false);
  const [detailReg, setDetailReg] = React.useState<PendaftaranRow | null>(null);
  const [detailAnggota, setDetailAnggota] = React.useState<AnggotaRow[]>([]);
  const [editStatus, setEditStatus] = React.useState<"terdaftar" | "terverifikasi" | "ditolak">("terdaftar");
  const [editCatatan, setEditCatatan] = React.useState("");
  const [savingDetail, setSavingDetail] = React.useState(false);

  // Cabang Dialog
  const [cabangDialogOpen, setCabangDialogOpen] = React.useState(false);
  const [editingCabang, setEditingCabang] = React.useState<AdminCabang | null>(null);
  const [cabNama, setCabNama] = React.useState("");
  const [cabKategori, setCabKategori] = React.useState<"individu" | "tim">("individu");
  const [cabKategoriOpsi, setCabKategoriOpsi] = React.useState("");
  const [cabPeranAnggotaOpsi, setCabPeranAnggotaOpsi] = React.useState("");
  const [cabMax, setCabMax] = React.useState(3);
  const [cabNamaTimAktif, setCabNamaTimAktif] = React.useState(true);
  const [cabWajibKk, setCabWajibKk] = React.useState(false);
  const [cabWajibNaskah, setCabWajibNaskah] = React.useState(false);
  const [cabBatasDaerah, setCabBatasDaerah] = React.useState(1);
  const [cabAktif, setCabAktif] = React.useState(true);
  const [cabDeskripsi, setCabDeskripsi] = React.useState("");
  const [savingCabang, setSavingCabang] = React.useState(false);

  // Settings
  const [judulAcara, setJudulAcara] = React.useState("Musabaqah Akhirus Sanah (MAS)");
  const [pendaftaranDibuka, setPendaftaranDibuka] = React.useState(true);
  const [cetakKartuAktif, setCetakKartuAktif] = React.useState(false);
  const [ktsLookupAktif, setKtsLookupAktif] = React.useState(false);
  const [waAktif, setWaAktif] = React.useState(false);
  const [waContacts, setWaContacts] = React.useState<WaContact[]>([
    { label: "Narahubung", nomor: "", pesan: "" },
  ]);
  const [waPesan, setWaPesan] = React.useState(
    "Assalamu'alaikum panitia MAS Ke XIII, saya ingin bertanya tentang pendaftaran lomba."
  );
  const [daerahList, setDaerahList] = React.useState<string[]>([...DAERAH_LIST]);
  const [newDaerah, setNewDaerah] = React.useState("");
  const [widgetCountdownAktif, setWidgetCountdownAktif] = React.useState(false);
  const [widgetCountdownTarget, setWidgetCountdownTarget] = React.useState("");
  const [widgetPengumumanAktif, setWidgetPengumumanAktif] = React.useState(false);
  const [widgetPengumumanTeks, setWidgetPengumumanTeks] = React.useState("");
  const widgetPengumumanTeksRef = React.useRef("");
  const judulAcaraRef = React.useRef(judulAcara);
  const waPesanRef = React.useRef(waPesan);
  const daerahListRef = React.useRef<string[]>(daerahList);
  const waContactsRef = React.useRef<WaContact[]>(waContacts);
  daerahListRef.current = daerahList;
  waContactsRef.current = waContacts;
  const handlePengumumanDraftChange = React.useCallback((val: string) => {
    widgetPengumumanTeksRef.current = val;
  }, []);
  const handleJudulDraftChange = React.useCallback((val: string) => {
    judulAcaraRef.current = val;
  }, []);
  const handleWaPesanDraftChange = React.useCallback((val: string) => {
    waPesanRef.current = val;
  }, []);
  const handleDaerahDraftChange = React.useCallback((idx: number, val: string) => {
    const next = daerahListRef.current.slice();
    next[idx] = val;
    daerahListRef.current = next;
  }, []);
  const handleWaContactDraftChange = React.useCallback(
    (idx: number, field: "label" | "nomor" | "pesan", val: string) => {
      const next = waContactsRef.current.slice();
      if (!next[idx]) return;
      next[idx] = { ...next[idx], [field]: val };
      waContactsRef.current = next;
    },
    []
  );
  const handleAddDaerah = React.useCallback((code: string) => {
    const current = daerahListRef.current;
    if (current.length >= 40) return false;
    if (current.some((d) => d.trim().toUpperCase() === code)) {
      setToastMsg(`Asrama "${code}" sudah ada.`);
      setTimeout(() => setToastMsg(""), 3500);
      return false;
    }
    const next = [...current, code];
    daerahListRef.current = next;
    setDaerahList(next);
    return true;
  }, []);
  const [savingSettings, setSavingSettings] = React.useState(false);
  const [toastMsg, setToastMsg] = React.useState("");
  const [confirmDeleteRegId, setConfirmDeleteRegId] = React.useState<number | null>(null);
  const [confirmDeleteCabangId, setConfirmDeleteCabangId] = React.useState<number | null>(null);
  const [deletingTarget, setDeletingTarget] = React.useState(false);
  const [exportingExcel, setExportingExcel] = React.useState(false);
  const [exportDialogOpen, setExportDialogOpen] = React.useState(false);
  const [exportDaerah, setExportDaerah] = React.useState<string>("all");
  const [exportCabangId, setExportCabangId] = React.useState<string>("all");
  const [previewImage, setPreviewImage] = React.useState<{ url: string; title: string } | null>(
    null
  );

  function notify(msg: string) {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(""), 3500);
  }

  async function handleExportExcel() {
    if (exportingExcel) return;
    setExportingExcel(true);
    try {
      const params = new URLSearchParams();
      if (exportDaerah !== "all") params.set("daerah", exportDaerah);
      if (exportCabangId !== "all") params.set("cabang_id", exportCabangId);
      const qs = params.toString();
      const res = await fetch(`/api/admin/export${qs ? `?${qs}` : ""}`, {
        credentials: "same-origin",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? "Gagal mengekspor data Excel.");
      }
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const match = disposition.match(/filename="([^"]+)"/);
      const filename =
        match?.[1] ?? `pendaftaran-mas-${new Date().toISOString().slice(0, 10)}.xlsx`;

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setExportDialogOpen(false);
      notify("Data Excel berhasil diekspor.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal mengekspor data Excel.");
    } finally {
      setExportingExcel(false);
    }
  }

  const fetchPendaftaran = React.useCallback(
    async (daerah: string, cabang: string, status: string, q: string, page = 1) => {
      setLoading(true);
      try {
        const reg = await apiJson<{
          ok: boolean;
          pendaftaran: PendaftaranRow[];
          pagination?: { page: number; limit: number; total: number; total_pages: number };
        }>(
          `/api/admin/pendaftaran?daerah=${encodeURIComponent(daerah)}&cabang_id=${encodeURIComponent(cabang)}&status=${encodeURIComponent(status)}&q=${encodeURIComponent(q)}&page=${page}&limit=${PAGE_SIZE}`
        );
        setRegList(reg.pendaftaran);
        setRegPage(reg.pagination?.page ?? page);
        setRegTotal(reg.pagination?.total ?? reg.pendaftaran.length);
        setRegTotalPages(reg.pagination?.total_pages ?? 1);
        if (!daerah && !cabang && !status && !q && (reg.pagination?.page ?? page) === 1) {
          setAllRegSnapshot(reg.pendaftaran);
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : "Gagal memuat data.");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const handlePageChange = React.useCallback(
    (nextPage: number) => {
      const clamped = Math.max(1, Math.min(regTotalPages, nextPage));
      if (clamped === regPage && !loading) return;
      const { daerah, cabang, status, q } = filtersRef.current;
      fetchPendaftaran(daerah, cabang, status, q, clamped);
    },
    [regTotalPages, regPage, loading, fetchPendaftaran]
  );

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    const { daerah, cabang, status, q } = filtersRef.current;
    try {
      const [st, cb, reg, stg] = await Promise.all([
        apiJson<{ ok: boolean; stats: StatsData }>("/api/admin/stats"),
        apiJson<{ ok: boolean; cabang: AdminCabang[] }>("/api/admin/cabang"),
        apiJson<{
          ok: boolean;
          pendaftaran: PendaftaranRow[];
          pagination?: { page: number; limit: number; total: number; total_pages: number };
        }>(
          `/api/admin/pendaftaran?daerah=${encodeURIComponent(daerah)}&cabang_id=${encodeURIComponent(cabang)}&status=${encodeURIComponent(status)}&q=${encodeURIComponent(q)}&page=${regPage}&limit=${PAGE_SIZE}`
        ),
        apiJson<{
          ok: boolean;
          settings: {
            judul_acara: string;
            pendaftaran_dibuka: boolean;
            cetak_kartu_aktif: boolean;
            kts_lookup_aktif?: boolean;
            wa_aktif: boolean;
            wa_nomor: string;
            wa_label: string;
            wa_pesan: string;
            wa_contacts?: WaContact[];
            daerah_list?: string[];
            widget_countdown_aktif?: boolean;
            widget_countdown_target?: string;
            widget_pengumuman_aktif?: boolean;
            widget_pengumuman_teks?: string;
          };
        }>("/api/admin/settings"),
      ]);
      setStats(st.stats);
      setCabangList(cb.cabang);
      setRegList(reg.pendaftaran);
      setRegPage(reg.pagination?.page ?? regPage);
      setRegTotal(reg.pagination?.total ?? reg.pendaftaran.length);
      setRegTotalPages(reg.pagination?.total_pages ?? 1);
      if (!daerah && !cabang && !status && !q && (reg.pagination?.page ?? regPage) === 1) {
        setAllRegSnapshot(reg.pendaftaran);
      }
      judulAcaraRef.current = stg.settings.judul_acara;
      setJudulAcara(stg.settings.judul_acara);
      setPendaftaranDibuka(stg.settings.pendaftaran_dibuka);
      setCetakKartuAktif(stg.settings.cetak_kartu_aktif);
      setKtsLookupAktif(Boolean(stg.settings.kts_lookup_aktif));
      setWaAktif(stg.settings.wa_aktif);
      const loadedContacts =
        stg.settings.wa_contacts && stg.settings.wa_contacts.length > 0
          ? stg.settings.wa_contacts.map((c) => ({
              label: c.label || "Narahubung",
              nomor: c.nomor || "",
              pesan: c.pesan || "",
            }))
          : [{ label: "Narahubung", nomor: "", pesan: "" }];
      waContactsRef.current = loadedContacts;
      setWaContacts(loadedContacts);
      waPesanRef.current = stg.settings.wa_pesan;
      setWaPesan(stg.settings.wa_pesan);
      if (stg.settings.daerah_list && stg.settings.daerah_list.length > 0) {
        daerahListRef.current = stg.settings.daerah_list;
        setDaerahList(stg.settings.daerah_list);
      }
      setWidgetCountdownAktif(Boolean(stg.settings.widget_countdown_aktif));
      setWidgetCountdownTarget(stg.settings.widget_countdown_target || "");
      setWidgetPengumumanAktif(Boolean(stg.settings.widget_pengumuman_aktif));
      const loadedPengumumanTeks = stg.settings.widget_pengumuman_teks || "";
      widgetPengumumanTeksRef.current = loadedPengumumanTeks;
      setWidgetPengumumanTeks(loadedPengumumanTeks);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal memuat data.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    hasLoadedOnceRef.current = true;
    loadAll();
  }, [loadAll]);

  const skipFirstFilterFetchRef = React.useRef(true);
  React.useEffect(() => {
    if (skipFirstFilterFetchRef.current) {
      skipFirstFilterFetchRef.current = false;
      return;
    }
    if (!hasLoadedOnceRef.current) return;
    setRegPage(1);
    fetchPendaftaran(filterDaerah, filterCabang, filterStatus, debouncedSearch, 1);
  }, [filterDaerah, filterCabang, filterStatus, debouncedSearch, fetchPendaftaran]);

  async function openDetail(id: number) {
    setDetailOpen(true);
    setDetailLoading(true);
    try {
      const res = await apiJson<{
        ok: boolean;
        pendaftaran: PendaftaranRow;
        anggota: AnggotaRow[];
      }>(`/api/admin/pendaftaran/${id}`);
      setDetailReg(res.pendaftaran);
      setDetailAnggota(res.anggota);
      setEditStatus(res.pendaftaran.status);
      setEditCatatan(res.pendaftaran.catatan_admin || "");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal memuat detail.");
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  }

  async function saveDetail() {
    if (!detailReg) return;
    setSavingDetail(true);
    try {
      await apiJson(`/api/admin/pendaftaran/${detailReg.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: editStatus, catatan_admin: editCatatan }),
      });
      notify("Status verifikasi berhasil diperbarui.");
      setDetailOpen(false);
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal menyimpan status.");
    } finally {
      setSavingDetail(false);
    }
  }

  async function executeDeleteRegistration(id: number) {
    setDeletingTarget(true);
    try {
      await apiJson(`/api/admin/pendaftaran/${id}`, { method: "DELETE" });
      notify("Pendaftaran & berkas peserta dihapus.");
      setDetailOpen(false);
      setConfirmDeleteRegId(null);
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal menghapus data.");
    } finally {
      setDeletingTarget(false);
    }
  }

  function openNewCabang() {
    setEditingCabang(null);
    setCabNama("");
    setCabKategori("individu");
    setCabKategoriOpsi("");
    setCabPeranAnggotaOpsi("");
    setCabMax(3);
    setCabNamaTimAktif(true);
    setCabWajibKk(false);
    setCabWajibNaskah(false);
    setCabBatasDaerah(1);
    setCabAktif(true);
    setCabDeskripsi("");
    setCabangDialogOpen(true);
  }

  function openEditCabang(c: AdminCabang) {
    setEditingCabang(c);
    setCabNama(c.nama);
    setCabKategori(c.kategori);
    setCabKategoriOpsi(c.kategori_opsi || "");
    setCabPeranAnggotaOpsi(c.peran_anggota_opsi || "");
    setCabMax(c.max_anggota);
    setCabNamaTimAktif(c.nama_tim_aktif !== 0);
    setCabWajibKk(c.wajib_kk === 1);
    setCabWajibNaskah(c.wajib_naskah === 1);
    setCabBatasDaerah(c.batas_daerah ?? 1);
    setCabAktif(c.aktif === 1);
    setCabDeskripsi(c.deskripsi || "");
    setCabangDialogOpen(true);
  }

  async function saveCabang(e: React.FormEvent) {
    e.preventDefault();
    setSavingCabang(true);
    try {
      const payload = {
        nama: cabNama,
        kategori: cabKategori,
        kategori_opsi: cabKategoriOpsi,
        peran_anggota_opsi: cabKategori === "tim" ? cabPeranAnggotaOpsi : "",
        min_anggota: 1,
        max_anggota: cabMax,
        nama_tim_aktif: cabKategori === "tim" ? cabNamaTimAktif : false,
        wajib_kk: cabWajibKk,
        wajib_naskah: cabWajibNaskah,
        batas_daerah: cabBatasDaerah,
        aktif: cabAktif,
        deskripsi: cabDeskripsi,
      };
      if (editingCabang) {
        await apiJson(`/api/admin/cabang/${editingCabang.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        notify("Cabang lomba diperbarui.");
      } else {
        await apiJson("/api/admin/cabang", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        notify("Cabang lomba baru ditambahkan.");
      }
      setCabangDialogOpen(false);
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal menyimpan cabang.");
    } finally {
      setSavingCabang(false);
    }
  }

  async function executeDeleteCabang(id: number) {
    setDeletingTarget(true);
    try {
      await apiJson(`/api/admin/cabang/${id}`, { method: "DELETE" });
      notify("Cabang lomba dihapus.");
      setConfirmDeleteCabangId(null);
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal menghapus cabang.");
    } finally {
      setDeletingTarget(false);
    }
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    const cleanedDaerah = daerahListRef.current
      .map((d) => d.trim().replace(/\s+/g, " ").toUpperCase())
      .filter(Boolean);
    const uniqueDaerah = Array.from(new Set(cleanedDaerah));
    if (uniqueDaerah.length === 0) {
      notify("Daftar asrama tidak boleh kosong.");
      return;
    }
    const nextJudul = judulAcaraRef.current;
    const nextWaPesan = waPesanRef.current;
    const nextContacts = waContactsRef.current
      .map((c) => ({
        label: c.label.trim() || "Narahubung",
        nomor: c.nomor.trim(),
        ...(c.pesan?.trim() ? { pesan: c.pesan.trim() } : {}),
      }))
      .filter((c) => c.nomor.length > 0);
    setSavingSettings(true);
    try {
      await apiJson("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify({
          judul_acara: nextJudul,
          pendaftaran_dibuka: pendaftaranDibuka,
          cetak_kartu_aktif: cetakKartuAktif,
          kts_lookup_aktif: ktsLookupAktif,
          wa_aktif: waAktif,
          wa_contacts: nextContacts,
          wa_pesan: nextWaPesan,
          daerah_list: uniqueDaerah,
          widget_countdown_aktif: widgetCountdownAktif,
          widget_countdown_target: widgetCountdownTarget,
          widget_pengumuman_aktif: widgetPengumumanAktif,
          widget_pengumuman_teks: widgetPengumumanTeksRef.current,
        }),
      });
      setJudulAcara(nextJudul);
      setWaPesan(nextWaPesan);
      setWaContacts(
        nextContacts.length > 0
          ? nextContacts.map((c) => ({ label: c.label, nomor: c.nomor, pesan: c.pesan || "" }))
          : [{ label: "Narahubung", nomor: "", pesan: "" }]
      );
      setWidgetPengumumanTeks(widgetPengumumanTeksRef.current);
      daerahListRef.current = uniqueDaerah;
      setDaerahList(uniqueDaerah);
      notify("Pengaturan aplikasi berhasil disimpan.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal menyimpan pengaturan.");
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleLogout() {
    await apiJson("/api/admin/logout", { method: "POST" });
    onLogout();
  }

  const verifiedCount =
    stats.status_counts.find((s) => s.status === "terverifikasi")?.total ?? 0;

  const setMobileSection = React.useCallback<
    React.Dispatch<React.SetStateAction<"peserta" | "cabang" | "pengaturan">>
  >((value) => {
    setActiveSection((prev) => {
      const current = prev === "beranda" ? "peserta" : prev;
      return typeof value === "function" ? value(current) : value;
    });
  }, []);

  return (
    <>
      {isMobile ? (
        <AdminMobileDashboard
          admin={admin}
          activeSection={activeSection === "beranda" ? "peserta" : activeSection}
          setActiveSection={setMobileSection}
          stats={stats}
          cabangList={cabangList}
          regList={regList}
          allRegSnapshot={allRegSnapshot}
          pagination={{
            page: regPage,
            limit: PAGE_SIZE,
            total: regTotal,
            totalPages: regTotalPages,
            onPageChange: handlePageChange,
          }}
          loading={loading}
          filterDaerah={filterDaerah}
          setFilterDaerah={setFilterDaerah}
          filterCabang={filterCabang}
          setFilterCabang={setFilterCabang}
          filterStatus={filterStatus}
          setFilterStatus={setFilterStatus}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          openDetail={openDetail}
          openNewCabang={openNewCabang}
          openEditCabang={openEditCabang}
          setConfirmDeleteCabangId={setConfirmDeleteCabangId}
          exportingExcel={exportingExcel}
          setExportDialogOpen={setExportDialogOpen}
          judulAcara={judulAcara}
          setJudulAcara={setJudulAcara}
          pendaftaranDibuka={pendaftaranDibuka}
          setPendaftaranDibuka={setPendaftaranDibuka}
          cetakKartuAktif={cetakKartuAktif}
          setCetakKartuAktif={setCetakKartuAktif}
          ktsLookupAktif={ktsLookupAktif}
          setKtsLookupAktif={setKtsLookupAktif}
          waAktif={waAktif}
          setWaAktif={setWaAktif}
          waContacts={waContacts}
          setWaContacts={setWaContacts}
          waPesan={waPesan}
          setWaPesan={setWaPesan}
          daerahList={daerahList}
          setDaerahList={setDaerahList}
          newDaerah={newDaerah}
          setNewDaerah={setNewDaerah}
          savingSettings={savingSettings}
          saveSettings={saveSettings}
          widgetCountdownAktif={widgetCountdownAktif}
          setWidgetCountdownAktif={setWidgetCountdownAktif}
          widgetCountdownTarget={widgetCountdownTarget}
          setWidgetCountdownTarget={setWidgetCountdownTarget}
          widgetPengumumanAktif={widgetPengumumanAktif}
          setWidgetPengumumanAktif={setWidgetPengumumanAktif}
          widgetPengumumanTeks={widgetPengumumanTeks}
          setWidgetPengumumanTeks={setWidgetPengumumanTeks}
          onAnnouncementDraftChange={handlePengumumanDraftChange}
          onJudulDraftChange={handleJudulDraftChange}
          onWaPesanDraftChange={handleWaPesanDraftChange}
          onDaerahDraftChange={handleDaerahDraftChange}
          onWaContactDraftChange={handleWaContactDraftChange}
          onAddDaerah={handleAddDaerah}
          toastMsg={toastMsg}
          notify={notify}
          onLogout={handleLogout}
          onNavigate={onNavigate}
        />
      ) : (
        <SidebarProvider>
      <Sidebar collapsible="icon" variant="inset">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" asChild>
                <a href="#dashboard" onClick={(e) => e.preventDefault()}>
                  <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                    <Shield className="size-4" />
                  </div>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-semibold">MAS Admin</span>
                    <span className="truncate text-xs text-muted-foreground">
                      Panel Panitia Lomba
                    </span>
                  </div>
                </a>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarSeparator />

        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Manajemen</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={activeSection === "beranda"}
                    tooltip="Beranda"
                    onClick={() => setActiveSection("beranda")}
                  >
                    <Home />
                    <span>Beranda</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>

                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={activeSection === "peserta"}
                    tooltip="Peserta & Berkas"
                    onClick={() => setActiveSection("peserta")}
                  >
                    <Users />
                    <span>Peserta & Berkas</span>
                    <SidebarMenuBadge>{stats.total_pendaftaran}</SidebarMenuBadge>
                  </SidebarMenuButton>
                </SidebarMenuItem>

                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={activeSection === "cabang"}
                    tooltip="Cabang Lomba"
                    onClick={() => setActiveSection("cabang")}
                  >
                    <Trophy />
                    <span>Cabang Lomba</span>
                    <SidebarMenuBadge>{cabangList.length}</SidebarMenuBadge>
                  </SidebarMenuButton>
                </SidebarMenuItem>

                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={activeSection === "pengaturan"}
                    tooltip="Pengaturan"
                    onClick={() => setActiveSection("pengaturan")}
                  >
                    <Settings />
                    <span>Pengaturan</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarGroup>
            <SidebarGroupLabel>Pintasan</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    tooltip="Form Pendaftaran Publik"
                    onClick={() => onNavigate("/")}
                  >
                    <ExternalLink />
                    <span>Form Publik</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    tooltip="Ekspor Data Excel"
                    onClick={() => setExportDialogOpen(true)}
                    disabled={exportingExcel}
                  >
                    <Download />
                    <span>{exportingExcel ? "Mengekspor..." : "Ekspor Excel"}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <div className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs text-sidebar-foreground group-data-[collapsible=icon]:hidden">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{admin.nama}</p>
                  <p className="truncate text-muted-foreground">@{admin.username}</p>
                </div>
              </div>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton tooltip="Keluar" onClick={handleLogout}>
                <LogOut />
                <span>Keluar</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>

        <SidebarRail />
      </Sidebar>

      <SidebarInset>
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background/80 px-4 backdrop-blur-md">
          <div className="flex items-center gap-2">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="mr-2 h-4" />
            <div>
              <h1 className="text-sm font-semibold leading-none">
                {SECTION_META[activeSection].title}
              </h1>
              <p className="hidden text-xs text-muted-foreground sm:block mt-0.5">
                {SECTION_META[activeSection].subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <ThemeTogglerButton
              variant="outline"
              size="sm"
              modes={["light", "dark"]}
              aria-label="Ubah Tema"
            />

            <RippleButton
              variant="outline"
              size="sm"
              onClick={() => onNavigate("/")}
            >
              Form Publik
              <RippleButtonRipples />
            </RippleButton>
          </div>
        </header>

        <main className="flex-1 space-y-6 p-4 md:p-6">
          {toastMsg && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              role="status"
              aria-live="polite"
              className="rounded-lg border bg-card px-4 py-3 text-sm font-medium text-card-foreground shadow-xs"
            >
              {toastMsg}
            </motion.div>
          )}

          {/* SECTION 0: BERANDA (Desktop) */}
          {activeSection === "beranda" && (
            <motion.section
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              {/* KPI Cards dengan Animate UI SlidingNumber */}
              <div className="grid gap-4 sm:grid-cols-3">
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: 0 }}
                  className="rounded-xl border bg-card p-5 text-card-foreground shadow-xs"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Total Pendaftaran
                    </p>
                    <FolderKanban className="size-4 text-muted-foreground" />
                  </div>
                  <div className="mt-2 text-3xl font-bold tracking-tight">
                    <SlidingNumber number={stats.total_pendaftaran} thousandSeparator="." />
                  </div>
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: 0.05 }}
                  className="rounded-xl border bg-card p-5 text-card-foreground shadow-xs"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Total Santri Terdaftar
                    </p>
                    <Users className="size-4 text-muted-foreground" />
                  </div>
                  <div className="mt-2 text-3xl font-bold tracking-tight">
                    <SlidingNumber number={stats.total_peserta} thousandSeparator="." />
                  </div>
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: 0.1 }}
                  className="rounded-xl border bg-card p-5 text-card-foreground shadow-xs"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Terverifikasi Panitia
                    </p>
                    <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div className="mt-2 text-3xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400">
                    <SlidingNumber number={verifiedCount} thousandSeparator="." />
                  </div>
                </motion.div>
              </div>

              <AnnouncementWidget
                enabled={widgetPengumumanAktif}
                text={widgetPengumumanTeks}
              />

              <CountdownWidget
                enabled={widgetCountdownAktif}
                target={widgetCountdownTarget}
              />

              <AsramaCountWidget
                daerahList={daerahList}
                counts={stats.per_daerah ?? []}
                cabangList={cabangList}
                perDaerahCabang={stats.per_daerah_cabang ?? []}
                onSelectDaerah={(code) => {
                  setFilterDaerah(code);
                  setActiveSection("peserta");
                }}
              />

              {(!widgetPengumumanAktif || !widgetPengumumanTeks.trim()) &&
                (!widgetCountdownAktif || !widgetCountdownTarget) && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
                    <span>
                      Widget <strong>Pengumuman</strong> dan <strong>Hitung Mundur Penutupan</strong> sedang tidak aktif.
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setActiveSection("pengaturan")}
                    >
                      Atur di Pengaturan
                    </Button>
                  </div>
                )}
            </motion.section>
          )}

          {/* SECTION 1: PESERTA */}
          {activeSection === "peserta" && (
            <motion.section
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="rounded-xl border bg-card p-5 text-card-foreground shadow-xs"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <search className="flex flex-1 flex-wrap items-center gap-2.5">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari nama, NIS, asrama, kode..."
                      aria-label="Cari pendaftaran"
                      className="pl-9"
                    />
                  </div>
                  <AnimateSelect
                    ariaLabel="Filter asrama"
                    value={filterDaerah}
                    onValueChange={setFilterDaerah}
                    className="min-w-[160px]"
                    options={[
                      { value: "", label: "Semua Asrama" },
                      ...daerahList.map((d) => ({
                        value: d,
                        label: /^asrama\b/i.test(d.trim()) ? d.trim() : `Asrama ${d}`,
                      })),
                    ]}
                  />
                  <AnimateSelect
                    ariaLabel="Filter cabang lomba"
                    value={filterCabang}
                    onValueChange={setFilterCabang}
                    className="min-w-[180px]"
                    options={[
                      { value: "", label: "Semua Cabang" },
                      ...cabangList.map((c) => ({ value: String(c.id), label: c.nama })),
                    ]}
                  />
                  <AnimateSelect
                    ariaLabel="Filter status verifikasi"
                    value={filterStatus}
                    onValueChange={setFilterStatus}
                    className="min-w-[160px]"
                    options={[
                      { value: "", label: "Semua Status" },
                      { value: "terdaftar", label: "Terdaftar" },
                      { value: "terverifikasi", label: "Terverifikasi" },
                      { value: "ditolak", label: "Ditolak" },
                    ]}
                  />
                </search>

                <RippleButton
                  variant="default"
                  size="sm"
                  onClick={() => setExportDialogOpen(true)}
                  disabled={exportingExcel}
                >
                  <Download className="size-4" />{" "}
                  {exportingExcel ? "Mengekspor..." : "Ekspor Excel"}
                  <RippleButtonRipples />
                </RippleButton>
              </div>

              <div
                tabIndex={0}
                role="region"
                aria-label="Tabel data pendaftaran peserta"
                className="table-wrapper mt-5 rounded-lg border"
              >
                {loading ? (
                  <div className="space-y-3 p-4">
                    <Skeleton className="h-9 w-full" />
                    <Skeleton className="h-9 w-full" />
                    <Skeleton className="h-9 w-full" />
                  </div>
                ) : regList.length === 0 ? (
                  <div className="p-10 text-center text-sm text-muted-foreground">
                    Belum ada data pendaftaran yang sesuai filter.
                  </div>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead className="border-b bg-muted/50 text-xs font-medium uppercase text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3">Kode</th>
                        <th className="px-4 py-3">Peserta / Tim</th>
                        <th className="px-4 py-3">Cabang Lomba</th>
                        <th className="px-4 py-3">Asrama & NIS</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {regList.map((row) => (
                        <tr key={row.id} className="transition-colors hover:bg-muted/40">
                          <td className="px-4 py-3 text-xs font-medium tabular-nums">
                            {row.kode_pendaftaran}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium">
                              {row.nama_tim ? `${row.nama_tim} (${row.nama_utama})` : row.nama_utama}
                            </div>
                            {row.kategori === "tim" && (
                              <span className="text-xs text-muted-foreground">
                                Tim ({row.jumlah_anggota ?? 1} anggota)
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            <div>{row.cabang_nama}</div>
                            {row.kategori_pilihan && (
                              <span className="mt-0.5 inline-block rounded border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                                {row.kategori_pilihan}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div>{row.asrama_utama}</div>
                            <div className="text-xs text-muted-foreground tabular-nums">
                              NIS: {row.nis_utama}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
                                STATUS_BADGE[row.status] || STATUS_BADGE.terdaftar
                              }`}
                            >
                              {row.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <RippleButton
                              variant="outline"
                              size="sm"
                              onClick={() => openDetail(row.id)}
                            >
                              <Eye className="size-3.5" /> Detail & Media
                              <RippleButtonRipples />
                            </RippleButton>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {!loading && regTotal > 0 && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-xs text-muted-foreground">
                  <span className="tabular-nums">
                    Menampilkan{" "}
                    <strong className="font-medium text-foreground">
                      {(regPage - 1) * PAGE_SIZE + 1}–
                      {Math.min(regPage * PAGE_SIZE, regTotal)}
                    </strong>{" "}
                    dari{" "}
                    <strong className="font-medium text-foreground">{regTotal}</strong>{" "}
                    pendaftaran
                  </span>
                  {regTotalPages > 1 && (
                    <div className="flex items-center gap-1.5">
                      <RippleButton
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={regPage <= 1}
                        onClick={() => handlePageChange(regPage - 1)}
                      >
                        <ChevronLeft className="size-3.5" /> Sebelumnya
                        <RippleButtonRipples />
                      </RippleButton>
                      <span className="px-2 font-medium text-foreground tabular-nums">
                        {regPage} / {regTotalPages}
                      </span>
                      <RippleButton
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={regPage >= regTotalPages}
                        onClick={() => handlePageChange(regPage + 1)}
                      >
                        Berikutnya <ChevronRight className="size-3.5" />
                        <RippleButtonRipples />
                      </RippleButton>
                    </div>
                  )}
                </div>
              )}
            </motion.section>
          )}

          {/* SECTION 2: CABANG LOMBA */}
          {activeSection === "cabang" && (
            <motion.section
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="rounded-xl border bg-card p-5 text-card-foreground shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold">
                    Pengaturan Cabang Lomba & Syarat Berkas
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Tentukan cabang mana yang wajib upload Foto KK dan Naskah (Word/PDF).
                  </p>
                </div>
                <RippleButton size="sm" onClick={openNewCabang}>
                  <Plus className="size-4" /> Tambah Cabang
                  <RippleButtonRipples />
                </RippleButton>
              </div>

              <div className="mt-5 grid gap-4 md:grid-cols-2">
                {cabangList.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-col justify-between gap-3 rounded-lg border bg-background/50 p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold">{c.nama}</h3>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-xs font-medium ${
                            c.aktif === 1
                              ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                              : "border-border bg-muted text-muted-foreground"
                          }`}
                        >
                          {c.aktif === 1 ? "Aktif" : "Nonaktif"}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {c.deskripsi || "Tidak ada deskripsi."}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {c.kategori_opsi && (
                          <span className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            Kategori: {c.kategori_opsi}
                          </span>
                        )}
                        {c.kategori === "tim" && c.peran_anggota_opsi && (
                          <span className="rounded-md border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 text-xs font-medium text-cyan-700 dark:text-cyan-400">
                            Peran: {c.peran_anggota_opsi}
                          </span>
                        )}
                        <span className="rounded-md border bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                          {c.kategori === "tim" ? `Tim (Maks ${c.max_anggota})` : "Individu"}
                        </span>
                        {c.wajib_kk === 1 && (
                          <span className="rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                            Wajib KK
                          </span>
                        )}
                        {c.wajib_naskah === 1 && (
                          <span className="rounded-md border border-blue-500/25 bg-blue-500/10 px-2 py-0.5 text-xs font-medium text-blue-700 dark:text-blue-400">
                            Wajib Naskah
                          </span>
                        )}
                        <span className="rounded-md border border-purple-500/25 bg-purple-500/10 px-2 py-0.5 text-xs font-medium text-purple-700 dark:text-purple-400">
                          {c.batas_daerah === 0 ? "Kuota Bebas" : `Maks ${c.batas_daerah}x / Daerah`}
                        </span>
                      </div>
                    </div>
                    <div className="flex justify-end gap-2 border-t pt-3">
                      <RippleButton variant="outline" size="sm" onClick={() => openEditCabang(c)}>
                        Edit
                        <RippleButtonRipples />
                      </RippleButton>
                      <RippleButton
                        variant="destructive"
                        size="sm"
                        onClick={() => setConfirmDeleteCabangId(c.id)}
                        aria-label={`Hapus ${c.nama}`}
                      >
                        <Trash2 className="size-3.5" />
                        <RippleButtonRipples />
                      </RippleButton>
                    </div>
                  </div>
                ))}
              </div>
            </motion.section>
          )}

          {/* SECTION 3: PENGATURAN */}
          {activeSection === "pengaturan" && (
            <motion.section
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="w-full"
            >
              <form onSubmit={saveSettings} className="space-y-6">
                <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                  {/* Kolom Kiri: Pengaturan Umum */}
                  <div className="space-y-5 rounded-xl border bg-card p-6 text-card-foreground shadow-xs lg:col-span-5">
                    <div>
                      <h2 className="text-base font-semibold">Pengaturan Sistem</h2>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Atur informasi acara dan fitur pendaftaran publik.
                      </p>
                    </div>

                    <div>
                      <label htmlFor="judul_acara" className="block text-sm font-medium">
                        Judul Acara / Kegiatan
                      </label>
                      <DraftInput
                        id="judul_acara"
                        type="text"
                        required
                        value={judulAcara}
                        onCommit={setJudulAcara}
                        onDraftChange={handleJudulDraftChange}
                        className="mt-1.5"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
                      <div>
                        <label htmlFor="sw_open" className="text-sm font-medium">
                          Buka Pendaftaran Publik
                        </label>
                        <p className="text-xs text-muted-foreground">
                          Jika dimatikan, form pendaftaran publik akan ditutup sementara.
                        </p>
                      </div>
                      <Switch
                        id="sw_open"
                        checked={pendaftaranDibuka}
                        onCheckedChange={setPendaftaranDibuka}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
                      <div>
                        <label htmlFor="sw_cetak" className="text-sm font-medium">
                          Aktifkan Cetak Bukti Pendaftaran (PDF)
                        </label>
                        <p className="text-xs text-muted-foreground">
                          Peserta bisa mencetak kartu bukti pendaftaran setelah submit.
                        </p>
                      </div>
                      <Switch
                        id="sw_cetak"
                        checked={cetakKartuAktif}
                        onCheckedChange={setCetakKartuAktif}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
                      <div>
                        <label htmlFor="sw_kts_lookup" className="text-sm font-medium">
                          Aktifkan Isi Otomatis KTS (Scan QR / NIS)
                        </label>
                        <p className="text-xs text-muted-foreground">
                          Jika dimatikan, kolom input NIS dan tombol Scan QR KTS disembunyikan dari form pendaftaran publik.
                        </p>
                      </div>
                      <Switch
                        id="sw_kts_lookup"
                        checked={ktsLookupAktif}
                        onCheckedChange={setKtsLookupAktif}
                      />
                    </div>

                    <div className="space-y-3 rounded-lg border p-4">
                      <div>
                        <h3 className="text-sm font-medium">Daftar Asrama</h3>
                        <p className="text-xs text-muted-foreground">
                          Semua asrama diperlakukan sama pada form pendaftaran dan ekspor Excel.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {daerahList.map((item, idx) => (
                          <div key={idx} className="flex items-center gap-1.5">
                            <DraftInput
                              type="text"
                              maxLength={20}
                              value={item}
                              aria-label={`Kode asrama ke-${idx + 1}`}
                              placeholder="Misal: A, B, LPBA"
                              transform={(v) => v.toUpperCase()}
                              onDraftChange={(val) => handleDaerahDraftChange(idx, val)}
                              onCommit={(val) =>
                                setDaerahList((prev) =>
                                  prev.map((d, i) => (i === idx ? val : d))
                                )
                              }
                              className="h-9 min-w-0 flex-1 font-medium uppercase"
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={daerahList.length <= 1}
                              aria-label={`Hapus asrama ${item || idx + 1}`}
                              className="h-9 shrink-0 px-2 text-destructive hover:text-destructive"
                              onClick={() => {
                                const next = daerahListRef.current.filter((_, i) => i !== idx);
                                daerahListRef.current = next;
                                setDaerahList(next);
                              }}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center gap-2 border-t pt-3">
                        <AddDaerahRow
                          disabled={daerahList.length >= 40}
                          inputClassName="h-9 flex-1 uppercase"
                          onAdd={handleAddDaerah}
                        />
                      </div>
                    </div>

                    <div className="hidden lg:block lg:pt-2">
                      <RippleButton type="submit" disabled={savingSettings}>
                        {savingSettings ? "Menyimpan..." : "Simpan Pengaturan"}
                        <RippleButtonRipples />
                      </RippleButton>
                    </div>
                  </div>

                  {/* Kolom Kanan: Floating WhatsApp Narahubung */}
                  <div className="space-y-4 rounded-xl border bg-card p-6 text-card-foreground shadow-xs lg:col-span-7">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <label htmlFor="sw_wa" className="text-base font-semibold">
                          Floating WhatsApp Narahubung
                        </label>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Tampilkan tombol WhatsApp melayang di halaman pendaftaran publik.
                        </p>
                      </div>
                      <Switch
                        id="sw_wa"
                        checked={waAktif}
                        onCheckedChange={setWaAktif}
                      />
                    </div>

                    <div className="space-y-4 border-t pt-4">
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-medium">Daftar Nomor Narahubung</span>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={waContacts.length >= 10}
                            onClick={() => {
                              const current = waContactsRef.current;
                              const next = [
                                ...current,
                                { label: `Narahubung ${current.length + 1}`, nomor: "", pesan: "" },
                              ];
                              waContactsRef.current = next;
                              setWaContacts(next);
                            }}
                          >
                            <Plus className="mr-1 size-3.5" />
                            Tambah Narahubung
                          </Button>
                        </div>

                        <div className="space-y-3">
                          {waContacts.map((contact, idx) => (
                            <div
                              key={idx}
                              className="space-y-3 rounded-lg border bg-muted/20 p-3.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-medium text-muted-foreground">
                                  Narahubung #{idx + 1}
                                </span>
                                {waContacts.length > 1 && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 px-2 text-destructive hover:text-destructive"
                                    onClick={() => {
                                      const next = waContactsRef.current.filter((_, i) => i !== idx);
                                      waContactsRef.current = next;
                                      setWaContacts(next);
                                    }}
                                  >
                                    <Trash2 className="mr-1 size-3.5" />
                                    Hapus
                                  </Button>
                                )}
                              </div>

                              <div className="grid gap-3 sm:grid-cols-2">
                                <div>
                                  <label
                                    htmlFor={`wa_label_${idx}`}
                                    className="block text-xs font-medium"
                                  >
                                    Label / Nama
                                  </label>
                                  <DraftInput
                                    id={`wa_label_${idx}`}
                                    type="text"
                                    maxLength={40}
                                    placeholder="Misal: Admin Putra"
                                    value={contact.label}
                                    onDraftChange={(val) =>
                                      handleWaContactDraftChange(idx, "label", val)
                                    }
                                    onCommit={(val) =>
                                      setWaContacts((prev) =>
                                        prev.map((item, i) =>
                                          i === idx ? { ...item, label: val } : item
                                        )
                                      )
                                    }
                                    className="mt-1"
                                  />
                                </div>

                                <div>
                                  <label
                                    htmlFor={`wa_nomor_${idx}`}
                                    className="block text-xs font-medium"
                                  >
                                    Nomor WhatsApp
                                  </label>
                                  <DraftInput
                                    id={`wa_nomor_${idx}`}
                                    type="tel"
                                    inputMode="numeric"
                                    placeholder="Contoh: 081234567890"
                                    value={contact.nomor}
                                    onDraftChange={(val) =>
                                      handleWaContactDraftChange(idx, "nomor", val)
                                    }
                                    onCommit={(val) =>
                                      setWaContacts((prev) =>
                                        prev.map((item, i) =>
                                          i === idx ? { ...item, nomor: val } : item
                                        )
                                      )
                                    }
                                    className="mt-1"
                                  />
                                </div>
                              </div>

                              <div>
                                <label
                                  htmlFor={`wa_pesan_${idx}`}
                                  className="block text-xs font-medium"
                                >
                                  Pesan Khusus (Opsional)
                                </label>
                                <DraftInput
                                  id={`wa_pesan_${idx}`}
                                  type="text"
                                  maxLength={300}
                                  placeholder="Kosongkan untuk memakai pesan default di bawah"
                                  value={contact.pesan || ""}
                                  onDraftChange={(val) =>
                                    handleWaContactDraftChange(idx, "pesan", val)
                                  }
                                  onCommit={(val) =>
                                    setWaContacts((prev) =>
                                      prev.map((item, i) =>
                                        i === idx ? { ...item, pesan: val } : item
                                      )
                                    )
                                  }
                                  className="mt-1"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Format 08... otomatis diubah ke wa.me. Jika lebih dari 1 nomor, peserta memilih saat klik tombol WA.
                        </p>
                      </div>

                      <div>
                        <label htmlFor="wa_pesan" className="block text-sm font-medium">
                          Pesan Otomatis Default (Opsional)
                        </label>
                        <DraftTextarea
                          id="wa_pesan"
                          rows={3}
                          maxLength={300}
                          placeholder="Assalamu'alaikum panitia MAS Ke XIII, saya ingin bertanya..."
                          value={waPesan}
                          onDraftChange={handleWaPesanDraftChange}
                          onCommit={setWaPesan}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Widget Beranda (Pengumuman & Hitung Mundur) */}
                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="space-y-4 rounded-xl border bg-card p-6 text-card-foreground shadow-xs">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <label htmlFor="sw_widget_pengumuman" className="text-base font-semibold">
                          Widget Pengumuman Singkat
                        </label>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Tampilkan pesan singkat panitia di Beranda &amp; form pendaftaran publik. Otomatis sembunyi jika kosong.
                        </p>
                      </div>
                      <Switch
                        id="sw_widget_pengumuman"
                        checked={widgetPengumumanAktif}
                        onCheckedChange={setWidgetPengumumanAktif}
                      />
                    </div>
                    <div>
                      <label htmlFor="widget_pengumuman_teks" className="block text-sm font-medium">
                        Isi Pengumuman
                      </label>
                      <AnnouncementTextarea
                        id="widget_pengumuman_teks"
                        value={widgetPengumumanTeks}
                        onChange={setWidgetPengumumanTeks}
                        onDraftChange={handlePengumumanDraftChange}
                      />
                    </div>
                  </div>

                  <div className="space-y-4 rounded-xl border bg-card p-6 text-card-foreground shadow-xs">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <label htmlFor="sw_widget_countdown" className="text-base font-semibold">
                          Widget Hitung Mundur Penutupan
                        </label>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Tampilkan sisa waktu menuju batas penutupan pendaftaran di Beranda &amp; form publik.
                        </p>
                      </div>
                      <Switch
                        id="sw_widget_countdown"
                        checked={widgetCountdownAktif}
                        onCheckedChange={setWidgetCountdownAktif}
                      />
                    </div>
                    <div>
                      <label htmlFor="widget_countdown_target" className="block text-sm font-medium">
                        Tanggal & Jam Batas Penutupan
                      </label>
                      <Input
                        id="widget_countdown_target"
                        type="datetime-local"
                        value={widgetCountdownTarget}
                        onChange={(e) => setWidgetCountdownTarget(e.target.value)}
                        className="mt-1.5"
                      />
                    </div>
                  </div>
                </div>

                <div className="lg:hidden">
                  <RippleButton type="submit" disabled={savingSettings} className="w-full sm:w-auto">
                    {savingSettings ? "Menyimpan..." : "Simpan Pengaturan"}
                    <RippleButtonRipples />
                  </RippleButton>
                </div>
              </form>
            </motion.section>
          )}
        </main>
      </SidebarInset>
        </SidebarProvider>
      )}

      {/* DIALOG DETAIL & MEDIA PESERTA */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent
          className={
            isMobile
              ? "top-auto bottom-0 left-0 right-0 flex max-h-[90dvh] w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-t-2xl rounded-b-none p-0"
              : "max-h-[90vh] overflow-y-auto sm:max-w-3xl"
          }
        >
          {isMobile && (
            <div className="flex justify-center pt-3 pb-1">
              <span className="h-1 w-10 rounded-full bg-border" />
            </div>
          )}
          <div className={isMobile ? "flex-1 overflow-y-auto px-4 pt-2 pb-4" : ""}>
          <DialogHeader>
            <DialogTitle>
              Detail Pendaftaran {detailReg?.kode_pendaftaran || ""}
            </DialogTitle>
            <DialogDescription>
              {detailReg?.cabang_nama} • Terdaftar pada {detailReg?.created_at}
            </DialogDescription>
          </DialogHeader>

          {detailLoading || !detailReg ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <Tabs defaultValue="berkas" className="mt-2">
              <TabsList className="w-full">
                <TabsTrigger value="berkas">Identitas & Berkas</TabsTrigger>
                <TabsTrigger value="verifikasi">Verifikasi Panitia</TabsTrigger>
              </TabsList>

              <TabsContents>
                <TabsContent value="berkas" className="mt-4 space-y-5">
                  {detailReg.nama_tim && (
                    <div className="rounded-lg border bg-muted/50 p-3 text-sm">
                      <span className="text-muted-foreground">Nama Tim: </span>
                      <strong className="font-semibold">{detailReg.nama_tim}</strong>
                    </div>
                  )}

                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Identitas & Foto KTS Anggota
                    </h3>
                    <div className="mt-2 space-y-3">
                      {detailAnggota.map((a) => (
                        <div
                          key={a.id}
                          className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div>
                            <p className="font-semibold">
                              {a.urutan}. {a.nama}
                              {a.peran && (
                                <span className="ml-2 rounded border border-cyan-500/25 bg-cyan-500/10 px-1.5 py-0.5 text-[11px] font-medium text-cyan-700 dark:text-cyan-400">
                                  {a.peran}
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Asrama: {a.asrama} •{" "}
                              <span className="font-medium text-foreground tabular-nums">
                                NIS: {a.nis}
                              </span>
                            </p>
                            <div className="mt-2 flex flex-wrap items-center gap-3">
                              {a.kts_file_id ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewImage({
                                        url: adminFileUrl(a.kts_file_id, "inline"),
                                        title: `KTS ${a.nama}`,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                                  >
                                    <Eye className="size-3.5" /> Lihat KTS
                                  </button>
                                  <a
                                    href={adminFileUrl(a.kts_file_id, "download")}
                                    download
                                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                                  >
                                    <Download className="size-3.5" /> Unduh KTS
                                  </a>
                                </>
                              ) : (
                                <span className="inline-flex items-center rounded border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                                  Terverifikasi via KTS
                                </span>
                              )}
                            </div>
                          </div>
                          {a.kts_file_id && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewImage({
                                  url: adminFileUrl(a.kts_file_id, "inline"),
                                  title: `KTS ${a.nama}`,
                                })
                              }
                              className="shrink-0 overflow-hidden rounded-md border bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                              aria-label={`Perbesar KTS ${a.nama}`}
                            >
                              <img
                                src={adminFileUrl(a.kts_file_id, "inline")}
                                alt={`KTS ${a.nama}`}
                                className="h-24 w-36 object-cover transition-transform duration-150 hover:scale-105"
                              />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {detailReg.kk_file_id && (
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Foto Kartu Keluarga (KK)
                        </h3>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewImage({
                                url: adminFileUrl(detailReg.kk_file_id, "inline"),
                                title: `Kartu Keluarga — ${detailReg.kode_pendaftaran}`,
                              })
                            }
                            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                          >
                            <Eye className="size-3.5" /> Lihat Besar
                          </button>
                          <a
                            href={adminFileUrl(detailReg.kk_file_id, "download")}
                            download
                            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                          >
                            <Download className="size-3.5" /> Unduh KK
                          </a>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewImage({
                            url: adminFileUrl(detailReg.kk_file_id, "inline"),
                            title: `Kartu Keluarga — ${detailReg.kode_pendaftaran}`,
                          })
                        }
                        className="mt-2 block w-full overflow-hidden rounded-lg border bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        aria-label="Perbesar Foto Kartu Keluarga"
                      >
                        <img
                          src={adminFileUrl(detailReg.kk_file_id, "inline")}
                          alt="Kartu Keluarga"
                          className="max-h-64 w-full object-contain"
                        />
                      </button>
                    </div>
                  )}

                  {detailReg.naskah_file_id && (
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          <FileText className="size-4" /> Naskah ({detailReg.naskah_nama_file})
                        </h3>
                        <a
                          href={adminFileUrl(detailReg.naskah_file_id, "download")}
                          download={detailReg.naskah_nama_file || undefined}
                          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                        >
                          <Download className="size-3.5" /> Unduh Naskah
                        </a>
                      </div>
                      {detailReg.naskah_nama_file?.toLowerCase().endsWith(".pdf") ? (
                        <iframe
                          title="Preview Naskah"
                          src={adminFileUrl(detailReg.naskah_file_id, "inline")}
                          className="mt-2 h-72 w-full rounded-lg border bg-muted"
                        />
                      ) : (
                        <div className="mt-2 flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/40 px-4 py-8 text-center">
                          <FileText className="size-8 text-muted-foreground" />
                          <p className="text-xs text-muted-foreground">
                            Preview langsung hanya tersedia untuk file PDF. Silakan unduh naskah untuk membuka dokumen.
                          </p>
                          <a
                            href={adminFileUrl(detailReg.naskah_file_id, "download")}
                            download={detailReg.naskah_nama_file || undefined}
                            className="inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-medium text-primary hover:bg-muted"
                          >
                            <Download className="size-3.5" /> Unduh Naskah
                          </a>
                        </div>
                      )}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="verifikasi" className="mt-4 space-y-4">
                  <div className="grid gap-4 rounded-lg border bg-muted/30 p-4">
                    <div>
                      <label htmlFor="edit_status" className="block text-xs font-semibold">
                        Status Verifikasi
                      </label>
                      <AnimateSelect
                        id="edit_status"
                        value={editStatus}
                        onValueChange={(val) =>
                          setEditStatus(val as "terdaftar" | "terverifikasi" | "ditolak")
                        }
                        className="mt-1.5 w-full"
                        options={[
                          { value: "terdaftar", label: "Terdaftar" },
                          { value: "terverifikasi", label: "Terverifikasi" },
                          { value: "ditolak", label: "Ditolak" },
                        ]}
                      />
                    </div>
                    <div>
                      <label htmlFor="edit_catatan" className="block text-xs font-semibold">
                        Catatan Panitia
                      </label>
                      <Input
                        id="edit_catatan"
                        type="text"
                        value={editCatatan}
                        onChange={(e) => setEditCatatan(e.target.value)}
                        placeholder="Opsional..."
                        className="mt-1.5"
                      />
                    </div>
                  </div>
                </TabsContent>
              </TabsContents>
            </Tabs>
          )}

          </div>
          {isMobile ? (
            <div className="sticky bottom-0 z-20 flex flex-col gap-2 border-t bg-card px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
              <RippleButton
                onClick={saveDetail}
                disabled={savingDetail}
                className="min-h-[44px] w-full"
              >
                {savingDetail ? "Menyimpan..." : "Simpan Verifikasi"}
                <RippleButtonRipples />
              </RippleButton>
              <div className={detailReg ? "grid grid-cols-2 gap-2" : "flex"}>
                {detailReg && (
                  <RippleButton
                    variant="destructive"
                    onClick={() => setConfirmDeleteRegId(detailReg.id)}
                    className="min-h-[44px] w-full"
                  >
                    <Trash2 className="size-4" /> Hapus Data
                    <RippleButtonRipples />
                  </RippleButton>
                )}
                <RippleButton
                  variant="outline"
                  onClick={() => setDetailOpen(false)}
                  className="min-h-[44px] w-full"
                >
                  Tutup
                  <RippleButtonRipples />
                </RippleButton>
              </div>
            </div>
          ) : (
            <DialogFooter className="mt-4 sm:justify-between">
              {detailReg && (
                <RippleButton
                  variant="destructive"
                  size="sm"
                  onClick={() => setConfirmDeleteRegId(detailReg.id)}
                >
                  <Trash2 className="size-4" /> Hapus Data
                  <RippleButtonRipples />
                </RippleButton>
              )}
              <div className="flex gap-2">
                <RippleButton variant="outline" onClick={() => setDetailOpen(false)}>
                  Tutup
                  <RippleButtonRipples />
                </RippleButton>
                <RippleButton onClick={saveDetail} disabled={savingDetail}>
                  {savingDetail ? "Menyimpan..." : "Simpan Verifikasi"}
                  <RippleButtonRipples />
                </RippleButton>
              </div>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      {/* DIALOG TAMBAH/EDIT CABANG LOMBA */}
      <Dialog open={cabangDialogOpen} onOpenChange={setCabangDialogOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingCabang ? "Edit Cabang Lomba" : "Tambah Cabang Lomba"}
            </DialogTitle>
            <DialogDescription>
              Atur syarat KK, Naskah, serta format individu atau beregu/tim.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={saveCabang} className="mt-2 space-y-4">
            <div>
              <label htmlFor="cab_nama" className="block text-sm font-medium">
                Nama Cabang Lomba
              </label>
              <Input
                id="cab_nama"
                type="text"
                required
                value={cabNama}
                onChange={(e) => setCabNama(e.target.value)}
                className="mt-1.5"
              />
            </div>

            <div>
              <label htmlFor="cab_kat_opsi" className="block text-sm font-medium">
                Kategori Lomba (Opsional)
              </label>
              <Input
                id="cab_kat_opsi"
                type="text"
                value={cabKategoriOpsi}
                onChange={(e) => setCabKategoriOpsi(e.target.value)}
                placeholder="Contoh: Anak-Anak, Dewasa"
                className="mt-1.5"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Pisahkan dengan koma jika cabang memiliki pilihan kategori. Kosongkan jika tidak ada.
              </p>
            </div>

            <div>
              <label htmlFor="cab_kat" className="block text-sm font-medium">
                Format Peserta
              </label>
              <AnimateSelect
                id="cab_kat"
                value={cabKategori}
                onValueChange={(val) => setCabKategori(val as "individu" | "tim")}
                className="mt-1.5 w-full"
                options={[
                  { value: "individu", label: "Individu (1 santri)" },
                  { value: "tim", label: "Tim / Beregu" },
                ]}
              />
            </div>

            {cabKategori === "tim" && (
              <>
                <div>
                  <label htmlFor="cab_max" className="block text-sm font-medium">
                    Maksimal Anggota Tim
                  </label>
                  <Input
                    id="cab_max"
                    type="number"
                    min={1}
                    max={20}
                    value={cabMax}
                    onChange={(e) => setCabMax(Number(e.target.value))}
                    className="mt-1.5"
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Tidak ada batas minimal anggota (minimal 1 peserta per regu).
                  </p>
                </div>
                <div>
                  <label htmlFor="cab_peran_opsi" className="block text-sm font-medium">
                    Kategori / Peran Anggota Tim (Opsional)
                  </label>
                  <Input
                    id="cab_peran_opsi"
                    type="text"
                    value={cabPeranAnggotaOpsi}
                    onChange={(e) => setCabPeranAnggotaOpsi(e.target.value)}
                    placeholder="Contoh: Vokal, Musisi"
                    className="mt-1.5"
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Pisahkan dengan koma jika tiap anggota harus memilih peran/kategori. Kosongkan jika tidak ada.
                  </p>
                </div>
              </>
            )}

            <div>
              <label htmlFor="cab_desc" className="block text-sm font-medium">
                Deskripsi Singkat
              </label>
              <textarea
                id="cab_desc"
                rows={2}
                value={cabDeskripsi}
                onChange={(e) => setCabDeskripsi(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-input bg-background p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div>
              <label htmlFor="cab_batas" className="block text-sm font-medium">
                Batas Daftar per Daerah
              </label>
              <Input
                id="cab_batas"
                type="number"
                min={0}
                max={100}
                value={cabBatasDaerah}
                onChange={(e) => setCabBatasDaerah(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1.5"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Isi <span className="font-medium">1</span> agar cabang otomatis hilang setelah 1x didaftar per Daerah (0 = tanpa batas).
              </p>
            </div>

            <div className="space-y-3 rounded-lg border p-3.5">
              {cabKategori === "tim" && (
                <div className="flex items-center justify-between">
                  <label htmlFor="sw_nama_tim" className="text-sm font-medium">
                    Aktifkan Input Nama Tim / Regu (Opsional)
                  </label>
                  <Switch
                    id="sw_nama_tim"
                    checked={cabNamaTimAktif}
                    onCheckedChange={setCabNamaTimAktif}
                  />
                </div>
              )}
              <div className="flex items-center justify-between">
                <label htmlFor="sw_kk" className="text-sm font-medium">
                  Wajib Upload Foto KK
                </label>
                <Switch id="sw_kk" checked={cabWajibKk} onCheckedChange={setCabWajibKk} />
              </div>
              <div className="flex items-center justify-between">
                <label htmlFor="sw_naskah" className="text-sm font-medium">
                  Wajib Upload Naskah (Word/PDF)
                </label>
                <Switch
                  id="sw_naskah"
                  checked={cabWajibNaskah}
                  onCheckedChange={setCabWajibNaskah}
                />
              </div>
              <div className="flex items-center justify-between">
                <label htmlFor="sw_aktif" className="text-sm font-medium">
                  Cabang Aktif
                </label>
                <Switch id="sw_aktif" checked={cabAktif} onCheckedChange={setCabAktif} />
              </div>
            </div>

            <DialogFooter>
              <RippleButton
                variant="outline"
                type="button"
                onClick={() => setCabangDialogOpen(false)}
              >
                Batal
                <RippleButtonRipples />
              </RippleButton>
              <RippleButton type="submit" disabled={savingCabang}>
                {savingCabang ? "Menyimpan..." : "Simpan Cabang"}
                <RippleButtonRipples />
              </RippleButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DIALOG EKSPOR EXCEL BERDASARKAN ASRAMA / CABANG LOMBA */}
      <Dialog open={exportDialogOpen} onOpenChange={setExportDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Ekspor Data Excel (.xlsx)</DialogTitle>
            <DialogDescription>
              Pilih Asrama / Daerah atau Cabang Lomba yang ingin diekspor dalam satu file Excel.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label htmlFor="export_daerah" className="mb-1.5 block text-xs font-semibold">
                Asrama / Daerah
              </label>
              <AnimateSelect
                id="export_daerah"
                value={exportDaerah}
                onValueChange={setExportDaerah}
                ariaLabel="Filter Asrama untuk ekspor Excel"
                options={[
                  { value: "all", label: "Semua Asrama" },
                  ...daerahList.map((d) => ({
                    value: d,
                    label: `Asrama ${d}`,
                  })),
                ]}
              />
            </div>

            <div>
              <label htmlFor="export_cabang" className="mb-1.5 block text-xs font-semibold">
                Cabang Lomba
              </label>
              <AnimateSelect
                id="export_cabang"
                value={exportCabangId}
                onValueChange={setExportCabangId}
                ariaLabel="Filter Cabang Lomba untuk ekspor Excel"
                options={[
                  { value: "all", label: "Semua Cabang Lomba" },
                  ...cabangList.map((c) => ({
                    value: String(c.id),
                    label: c.nama,
                  })),
                ]}
              />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-2">
            <RippleButton
              type="button"
              variant="outline"
              onClick={() => setExportDialogOpen(false)}
              disabled={exportingExcel}
            >
              Batal
              <RippleButtonRipples />
            </RippleButton>
            <RippleButton
              type="button"
              onClick={handleExportExcel}
              disabled={exportingExcel}
            >
              <Download className="size-4" />
              {exportingExcel ? "Mengekspor..." : "Unduh Excel"}
              <RippleButtonRipples />
            </RippleButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG PRATINJAU FOTO KTS / KK */}
      <Dialog
        open={previewImage !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewImage(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{previewImage?.title || "Pratinjau Berkas"}</DialogTitle>
          </DialogHeader>
          {previewImage && (
            <div className="space-y-4">
              <div className="overflow-hidden rounded-lg border bg-muted">
                <img
                  src={previewImage.url}
                  alt={previewImage.title}
                  className="max-h-[70vh] w-full object-contain"
                />
              </div>
              <DialogFooter>
                <RippleButton
                  type="button"
                  variant="outline"
                  onClick={() => setPreviewImage(null)}
                >
                  Tutup
                  <RippleButtonRipples />
                </RippleButton>
                <a
                  href={previewImage.url.replace("mode=inline", "mode=download")}
                  download
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                >
                  <Download className="size-4" /> Unduh Berkas
                </a>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ALERT DIALOG KONFIRMASI HAPUS PENDAFTARAN */}
      <AlertDialog
        open={confirmDeleteRegId !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmDeleteRegId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Pendaftaran Ini?</AlertDialogTitle>
            <AlertDialogDescription>
              Data pendaftaran beserta berkas KTS/KK/Naskah peserta akan dihapus permanen.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingTarget}>Batal</AlertDialogCancel>
            <AlertDialogAction
              disabled={deletingTarget}
              onClick={() => {
                if (confirmDeleteRegId !== null) void executeDeleteRegistration(confirmDeleteRegId);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deletingTarget ? "Menghapus..." : "Ya, Hapus Permanen"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ALERT DIALOG KONFIRMASI HAPUS CABANG */}
      <AlertDialog
        open={confirmDeleteCabangId !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmDeleteCabangId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Cabang Lomba Ini?</AlertDialogTitle>
            <AlertDialogDescription>
              Cabang lomba akan dihapus dari daftar jika belum memiliki pendaftar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingTarget}>Batal</AlertDialogCancel>
            <AlertDialogAction
              disabled={deletingTarget}
              onClick={() => {
                if (confirmDeleteCabangId !== null) void executeDeleteCabang(confirmDeleteCabangId);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deletingTarget ? "Menghapus..." : "Ya, Hapus Cabang"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
