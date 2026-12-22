-- Tabel link rekap koordinator per asrama/daerah (permanen hingga dirotasi/dicabut)
-- Token mentah tidak disimpan di database; diturunkan dari HMAC-SHA256(SESSION_SECRET, daerah + token_nonce).
CREATE TABLE IF NOT EXISTS asrama_links (
  daerah TEXT PRIMARY KEY,
  token_nonce TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_asrama_links_token_hash
  ON asrama_links(token_hash);
