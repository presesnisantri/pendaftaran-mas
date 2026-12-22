-- Identitas peserta kini diambil dari sip3 berdasarkan NIS: foto KTS dan KK tidak lagi diminta.
-- Berkas KTS/KK pada pendaftaran lama tetap tersimpan dan tetap bisa dilihat admin.
UPDATE cabang_lomba SET wajib_kk = 0;
DELETE FROM app_settings WHERE key = 'kts_lookup_aktif';

-- Perbarui deskripsi bawaan yang masih menyebut KTS/KK (deskripsi yang sudah diubah admin tidak disentuh)
UPDATE cabang_lomba SET deskripsi = 'Lomba baca kitab kuning.'
  WHERE deskripsi = 'Lomba baca kitab kuning. Wajib Foto KTS & Foto KK.';
UPDATE cabang_lomba SET deskripsi = 'Pidato bahasa Arab. Syarat: naskah.'
  WHERE deskripsi = 'Pidato bahasa Arab. Syarat: KTS, KK, naskah.';
UPDATE cabang_lomba SET deskripsi = 'Lomba beregu 2-3 santri. Wajib naskah.'
  WHERE deskripsi = 'Lomba beregu 2-3 santri. Wajib Foto KTS tiap anggota, Foto KK, dan Naskah.';
UPDATE cabang_lomba SET deskripsi = 'Lomba beregu 3 santri.'
  WHERE deskripsi = 'Lomba beregu 3 santri. Wajib Foto KTS tiap anggota.';
