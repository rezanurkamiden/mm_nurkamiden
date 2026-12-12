-- Tambah kolom pengulangan (repeat_interval) pada calendar_events
ALTER TABLE calendar_events
  ADD COLUMN IF NOT EXISTS repeat_interval TEXT DEFAULT 'none';
