-- Kecamatan dan kota/kabupaten asal santri dari API sip3 (kosong jika belum dikirim).
ALTER TABLE peserta_anggota ADD COLUMN kecamatan TEXT NOT NULL DEFAULT '';
ALTER TABLE peserta_anggota ADD COLUMN kota TEXT NOT NULL DEFAULT '';
