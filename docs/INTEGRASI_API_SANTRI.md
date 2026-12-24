# Integrasi Data Santri (sip3)

Identitas peserta (nama, daerah, kamar) selalu diambil dari sip3 berdasarkan NIS. Foto KTS dan KK tidak lagi diminta. Naskah tetap diunggah untuk cabang yang mewajibkannya.

## Alur

1. Pendaftar mengetik NIS atau memindai QR di KTS, lalu mengonfirmasi nama dan daerahnya.
2. Browser memanggil `GET /api/public/santri/lookup?nis=...`. API key hanya ada di Worker, tidak pernah sampai ke browser.
3. Saat submit, browser hanya mengirim NIS dan peran. Worker mengambil ulang data dari sip3, jadi nama atau daerah tidak bisa dipalsukan.

Pendaftaran ditolak bila NIS tidak ditemukan, santri belum diverifikasi di sip3, santri sudah keluar, santri putri, belum punya kamar, daerahnya tidak ada di daftar daerah aktif, atau sip3 tidak bisa dihubungi. Admin tetap bisa mengoreksi data secara manual dari dashboard.

Pencarian dan pendaftaran masing-masing dibatasi 60 kali per menit per IP (`LOOKUP_LIMITER` di `wrangler.jsonc`).

## Memasang

Kerjakan berurutan:

1. Deploy sip3 yang sudah memiliki `GET /api/v1/integration/santri`.
2. Di server sip3, buat API key (hanya ditampilkan sekali):

   ```bash
   php artisan integration:issue-token --institution=mas --lookup
   ```

3. Di proyek ini:

   ```bash
   npx wrangler secret put SANTRI_API_URL   # https://<domain-sip3>/api/v1/integration/santri
   npx wrangler secret put SANTRI_API_KEY   # token dari langkah 2
   npm run db:migrate:remote
   npm run deploy
   ```

Menjalankan ulang perintah di langkah 2 membuat key baru dan langsung mematikan key lama.

## Endpoint sip3

`GET /api/v1/integration/santri?nis=202401045` dengan header `Authorization: Bearer <API key>`

```json
{
  "code": 200,
  "success": true,
  "message": "Berhasil",
  "data": {
    "nis": "202401045",
    "nama": "Ahmad Fauzan",
    "jenis_kelamin": "L",
    "daerah": "A",
    "asrama": "A-12",
    "tempat_lahir": "Lumajang",
    "tanggal_lahir": "2010-05-17",
    "nama_ayah": "Budi Santoso",
    "alamat": "Wonorejo",
    "kecamatan": "Kedungjajang",
    "kota": "Lumajang",
    "foto": "https://<domain-sip3>/storage/..."
  }
}
```

`foto` bernilai `null` bila santri belum punya foto. Pendaftar harus memasukkan tanggal lahir yang cocok (`POST /api/public/santri/foto`, 5 percobaan per menit per NIS) sebelum foto ditampilkan. Langkah ini opsional dan foto tidak disimpan di database pendaftaran. `daerah` dan `asrama` bernilai `null` bila santri belum punya kamar. Kode lain: `401` key salah, `403` key tanpa izin `santri:lookup`, `404` santri aktif tidak ditemukan, `422` NIS kosong, `429` lebih dari 300 permintaan per menit.

Respons `404` menyertakan `reason`, yang menentukan pesan untuk pendaftar:

| `reason` | Arti | Tindakan |
|---|---|---|
| `not_found` | NIS tidak ada di sip3 | Periksa NIS, atau cari santrinya dengan nama |
| `unverified` | Santri ada, tetapi belum di-approve | Approve di menu Santri sip3 |
| `dropped_out` | Santri tercatat sudah keluar | Betulkan statusnya di sip3 bila keliru |

Key ini hanya bisa memakai endpoint tersebut. `alamat` hanya berisi nama desa. NIK, KK, jalan/RT-RW, dan data keluarga selain nama ayah tidak bisa diakses dengannya.

Tempat/tanggal lahir, nama ayah, desa, kecamatan, dan kota hanya disimpan di database dan muncul di detail serta ekspor admin. Endpoint publik `/api/public/santri/lookup` sengaja tidak mengembalikannya.

## Melengkapi peserta lama

Peserta yang mendaftar sebelum biodata tersedia dapat dilengkapi dari dialog **Ekspor Excel** di admin, tombol **Lengkapi data dari SIP**. Hanya kolom kosong yang diisi, dan hanya bila nama peserta cocok dengan nama pemilik NIS di SIP. Peserta yang tidak cocok ditampilkan di daftar "Perlu dicek": betulkan NIS atau namanya lewat Edit, lalu jalankan lagi.
