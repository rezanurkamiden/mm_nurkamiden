-- Tambah kolom pemilik rekening (owner) pada wallets: Ayah, Ibu, atau Bersama
ALTER TABLE wallets
  ADD COLUMN IF NOT EXISTS owner TEXT DEFAULT 'Bersama';
