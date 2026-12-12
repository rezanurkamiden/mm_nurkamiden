-- Family Hub — Initial PostgreSQL / Supabase Schema
-- Follows Product Spec v1.0: UUID PKs, integer Rupiah amounts, family_id isolation & RLS

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Keluarga & Akses
CREATE TABLE families (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE profiles (
  id UUID PRIMARY KEY,
  full_name TEXT NOT NULL,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE family_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('family_admin', 'adult_member', 'child_readonly', 'viewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (family_id, user_id)
);

-- 2. Keuangan
CREATE TABLE wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('bank', 'cash', 'e_wallet', 'savings')),
  balance_idr BIGINT NOT NULL DEFAULT 0,
  is_savings BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('income', 'expense'))
);

CREATE TABLE transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES profiles(id),
  wallet_id UUID NOT NULL REFERENCES wallets(id),
  to_wallet_id UUID REFERENCES wallets(id),
  category_id UUID REFERENCES categories(id),
  type TEXT NOT NULL CHECK (type IN ('income', 'expense', 'transfer', 'refund')),
  amount_idr BIGINT NOT NULL CHECK (amount_idr > 0),
  merchant TEXT,
  note TEXT,
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'ai_smart_input', 'shopping_list')),
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE transaction_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  amount_idr BIGINT NOT NULL CHECK (amount_idr > 0),
  category_name TEXT
);

-- 3. Perencanaan
CREATE TABLE budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  category_name TEXT NOT NULL,
  limit_idr BIGINT NOT NULL CHECK (limit_idr > 0),
  period_month TEXT NOT NULL -- YYYY-MM
);

CREATE TABLE savings_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  wallet_id UUID REFERENCES wallets(id),
  title TEXT NOT NULL,
  target_idr BIGINT NOT NULL CHECK (target_idr > 0),
  current_idr BIGINT NOT NULL DEFAULT 0,
  target_date DATE
);

-- 4. Rumah Tangga & Kendaraan
CREATE TABLE vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  plate_number TEXT,
  last_odometer INT NOT NULL DEFAULT 0,
  next_service_odometer INT
);

CREATE TABLE vehicle_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  service_type TEXT NOT NULL,
  odometer INT NOT NULL,
  cost_idr BIGINT NOT NULL DEFAULT 0,
  service_date DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE maintenance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  object_name TEXT NOT NULL,
  last_done_date DATE NOT NULL,
  interval_months INT NOT NULL DEFAULT 3,
  next_due_date DATE NOT NULL,
  cost_idr BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE utility_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  utility_name TEXT NOT NULL,
  amount_idr BIGINT NOT NULL,
  kwh NUMERIC(10, 2),
  recorded_date DATE NOT NULL DEFAULT CURRENT_DATE
);

-- 5. Persediaan & Belanja
CREATE TABLE inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  quantity NUMERIC(10, 2) NOT NULL DEFAULT 0,
  unit TEXT NOT NULL,
  min_stock NUMERIC(10, 2) NOT NULL DEFAULT 1,
  location TEXT,
  expiry_date DATE
);

CREATE TABLE inventory_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('add', 'use', 'adjust')),
  delta NUMERIC(10, 2) NOT NULL,
  transaction_id UUID REFERENCES transactions(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE shopping_list_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  inventory_item_id UUID REFERENCES inventory_items(id),
  name TEXT NOT NULL,
  quantity NUMERIC(10, 2) NOT NULL DEFAULT 1,
  unit TEXT NOT NULL,
  estimated_idr BIGINT NOT NULL DEFAULT 0,
  is_done BOOLEAN NOT NULL DEFAULT false
);

-- 6. Kalender Terpadu & Audit
CREATE TABLE calendar_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  module TEXT NOT NULL CHECK (module IN ('Finance', 'Household', 'Vehicle', 'Inventory', 'Family', 'Task')),
  event_date DATE NOT NULL,
  event_time TEXT,
  is_done BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES profiles(id),
  source TEXT NOT NULL,
  action_summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_tx_family_date ON transactions(family_id, transaction_date DESC);
CREATE INDEX idx_inv_family ON inventory_items(family_id);
CREATE INDEX idx_cal_family_date ON calendar_events(family_id, event_date);
CREATE INDEX idx_audit_family ON audit_logs(family_id, created_at DESC);

-- Enable Row Level Security
ALTER TABLE wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendar_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
