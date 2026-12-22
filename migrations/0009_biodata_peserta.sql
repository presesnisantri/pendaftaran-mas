-- Simpan biodata tambahan santri dari API sip3 (opsional, default string kosong jika API belum mengirimnya).
ALTER TABLE peserta_anggota ADD COLUMN tempat_lahir TEXT NOT NULL DEFAULT '';
ALTER TABLE peserta_anggota ADD COLUMN tanggal_lahir TEXT NOT NULL DEFAULT '';
ALTER TABLE peserta_anggota ADD COLUMN nama_ayah TEXT NOT NULL DEFAULT '';
ALTER TABLE peserta_anggota ADD COLUMN alamat TEXT NOT NULL DEFAULT '';
