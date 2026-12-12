-- Family Hub — Real-time Multi-Device Sync Schema (Ayah & Ibu)
-- Jalankan di Supabase SQL Editor setelah 001_initial_schema.sql

-- Tambah kolom invite_code pada families agar Ibu bisa gabung ke ruang keluarga Ayah
ALTER TABLE families ADD COLUMN IF NOT EXISTS invite_code TEXT UNIQUE;

-- Tambah kolom pelengkap pada transactions agar sinkron dengan UI
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS category_name TEXT;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS by_name TEXT;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS tracked_items JSONB;
ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_source_check;
ALTER TABLE transactions ADD CONSTRAINT transactions_source_check
  CHECK (source IN ('manual', 'ai_smart_input', 'shopping_list', 'Manual', 'Groq AI'));

-- Tambah kolom pelengkap pada calendar_events
ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS tag TEXT DEFAULT 'Belanja';
ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS color TEXT DEFAULT 'pill-indigo';
ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS auto_generated BOOLEAN DEFAULT false;

-- Tabel barang penting yang dipantau per bulan (Susu, Pampers, Aqua, Token)
CREATE TABLE IF NOT EXISTS tracked_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  item_key TEXT NOT NULL,
  name TEXT NOT NULL,
  unit TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT '🛒',
  auto_calendar BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (family_id, item_key)
);

-- Helper function: cek apakah user adalah anggota family_id tersebut
CREATE OR REPLACE FUNCTION is_family_member(target_family_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM family_members
    WHERE family_id = target_family_id AND user_id = auth.uid()
  );
$$;

-- Aktifkan RLS untuk semua tabel yang disinkronkan
ALTER TABLE families ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE tracked_configs ENABLE ROW LEVEL SECURITY;

-- Kebijakan RLS: Anggota dalam family_id yang sama dapat membaca & mengelola data keluarga
DROP POLICY IF EXISTS "profiles_self" ON profiles;
CREATE POLICY "profiles_self" ON profiles
  FOR ALL USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "families_member_access" ON families;
CREATE POLICY "families_member_access" ON families
  FOR SELECT USING (is_family_member(id) OR invite_code IS NOT NULL);

DROP POLICY IF EXISTS "families_insert_auth" ON families;
CREATE POLICY "families_insert_auth" ON families
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "family_members_access" ON family_members;
CREATE POLICY "family_members_access" ON family_members
  FOR SELECT USING (is_family_member(family_id) OR user_id = auth.uid());

DROP POLICY IF EXISTS "family_members_insert" ON family_members;
CREATE POLICY "family_members_insert" ON family_members
  FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "wallets_family_all" ON wallets;
CREATE POLICY "wallets_family_all" ON wallets
  FOR ALL USING (is_family_member(family_id)) WITH CHECK (is_family_member(family_id));

DROP POLICY IF EXISTS "categories_family_all" ON categories;
CREATE POLICY "categories_family_all" ON categories
  FOR ALL USING (is_family_member(family_id)) WITH CHECK (is_family_member(family_id));

DROP POLICY IF EXISTS "budgets_family_all" ON budgets;
CREATE POLICY "budgets_family_all" ON budgets
  FOR ALL USING (is_family_member(family_id)) WITH CHECK (is_family_member(family_id));

DROP POLICY IF EXISTS "tracked_configs_family_all" ON tracked_configs;
CREATE POLICY "tracked_configs_family_all" ON tracked_configs
  FOR ALL USING (is_family_member(family_id)) WITH CHECK (is_family_member(family_id));

DROP POLICY IF EXISTS "transactions_family_all" ON transactions;
CREATE POLICY "transactions_family_all" ON transactions
  FOR ALL USING (is_family_member(family_id)) WITH CHECK (is_family_member(family_id));

DROP POLICY IF EXISTS "calendar_events_family_all" ON calendar_events;
CREATE POLICY "calendar_events_family_all" ON calendar_events
  FOR ALL USING (is_family_member(family_id)) WITH CHECK (is_family_member(family_id));

-- Aktifkan Supabase Realtime untuk sinkronisasi otomatis antar HP Ayah & Ibu
ALTER PUBLICATION supabase_realtime ADD TABLE wallets;
ALTER PUBLICATION supabase_realtime ADD TABLE transactions;
ALTER PUBLICATION supabase_realtime ADD TABLE budgets;
ALTER PUBLICATION supabase_realtime ADD TABLE categories;
ALTER PUBLICATION supabase_realtime ADD TABLE tracked_configs;
ALTER PUBLICATION supabase_realtime ADD TABLE calendar_events;
