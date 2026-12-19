-- Toggle opsional input Nama Tim / Regu per cabang lomba beregu
ALTER TABLE cabang_lomba ADD COLUMN nama_tim_aktif INTEGER NOT NULL DEFAULT 1;
