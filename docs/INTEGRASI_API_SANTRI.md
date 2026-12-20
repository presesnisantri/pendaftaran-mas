# Integrasi API Data Santri (Web Pesantren)

Dokumen ini ditujukan bagi developer web pesantren untuk menghubungkan fitur opsional **Scan QR KTS** dan **Input NIS** pada aplikasi pendaftaran MAS Ke XIII.

## 1. Alur Kerja

1. Peserta memindai QR Code pada KTS (berisi **NIS saja**) atau mengetik **NIS** secara manual.
2. Frontend memanggil backend pendaftaran: `GET /api/public/santri/lookup?nis=<NIS>`.
3. Backend pendaftaran mem-proxy permintaan tersebut ke endpoint API web pesantren yang dikonfigurasi melalui `SANTRI_API_URL` (beserta header opsional `Authorization: Bearer <SANTRI_API_KEY>`).
4. Jika ditemukan, form pendaftaran otomatis mengisi **Daerah**, **Nama Lengkap**, **Asrama / Kamar**, dan **NIS**, lalu langsung membuka pilihan **Cabang Lomba** dan **Kategori Lomba**.
5. Untuk peserta yang berhasil terverifikasi lewat lookup ini, upload **Foto KTS** bersifat **opsional**.

## 2. Konfigurasi di Cloudflare Workers

Set variabel berikut (lokal di `.dev.vars`, produksi via Wrangler secrets/vars):

```bash
# URL endpoint pencarian santri (wajib untuk mengaktifkan fitur)
npx wrangler secret put SANTRI_API_URL

# Token autentikasi Bearer (opsional, jika endpoint pesantren membutuhkannya)
npx wrangler secret put SANTRI_API_KEY
```

Selama `SANTRI_API_URL` belum diisi, tombol **Scan QR** dan **Input NIS** akan tetap aman dan hanya menampilkan pesan:
*"Layanan verifikasi KTS belum terhubung. Silakan pilih daerah secara manual."*

## 3. Spesifikasi Endpoint Web Pesantren

- **Method:** `GET`
- **Query parameter:** `nis` (string, contoh: `?nis=202401045`)
- **Header:**
  - `Accept: application/json`
  - `Authorization: Bearer <SANTRI_API_KEY>` *(dikirim jika `SANTRI_API_KEY` dikonfigurasi)*
- **Timeout:** `5 detik`

### Response Sukses (`200 OK`)

```json
{
  "ok": true,
  "santri": {
    "nis": "202401045",
    "nama": "Ahmad Fauzan",
    "daerah": "A",
    "asrama": "A-12"
  }
}
```

> Adapter di `worker/lib/santri.ts` juga fleksibel menerima payload `{ "data": { ... } }` atau object langsung `{ "nis": "...", "nama": "...", "daerah": "...", "asrama": "..." }`.

### Keterangan Field

| Field | Wajib | Keterangan |
| :--- | :--- | :--- |
| `nis` | Ya | Nomor Induk Santri sesuai KTS (`4–25` karakter). |
| `nama` | Ya | Nama lengkap santri. |
| `daerah` | Disarankan | Kode daerah/asrama yang cocok dengan daftar daerah di pengaturan admin (mis. `A`, `B`, `C`, `LPBA`). |
| `asrama` | Disarankan | Nama asrama/kamar lengkap diawali kode daerah (mis. `A-12`). |

### Response Tidak Ditemukan (`404 Not Found`)

```json
{
  "ok": false,
  "error": "Data santri tidak ditemukan."
}
```
