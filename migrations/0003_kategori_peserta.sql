-- Tambah kategori peserta pada cabang_lomba: Umum, Anak-Anak, atau Dewasa
ALTER TABLE cabang_lomba
  ADD COLUMN kategori_peserta TEXT NOT NULL DEFAULT 'Umum'
  CHECK (kategori_peserta IN ('Umum', 'Anak-Anak', 'Dewasa'));
