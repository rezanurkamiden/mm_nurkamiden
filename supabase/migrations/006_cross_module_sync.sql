-- Hubungkan calendar_events dengan transactions agar edit/hapus transaksi otomatis menyinkronkan kalender
ALTER TABLE calendar_events
  ADD COLUMN IF NOT EXISTS source_transaction_id UUID REFERENCES transactions(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_cal_source_tx ON calendar_events(source_transaction_id);
