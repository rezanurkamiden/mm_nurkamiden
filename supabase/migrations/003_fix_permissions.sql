-- Fix permissions for authenticated users on all Family Hub tables
-- Jalankan di Supabase SQL Editor

GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  families,
  profiles,
  family_members,
  wallets,
  categories,
  budgets,
  tracked_configs,
  transactions,
  transaction_items,
  calendar_events,
  audit_logs
TO authenticated;

GRANT EXECUTE ON FUNCTION is_family_member(UUID) TO authenticated;

-- Pastikan policy families mengizinkan authenticated user membuat & membaca family
DROP POLICY IF EXISTS "families_member_access" ON families;
CREATE POLICY "families_member_access" ON families
  FOR SELECT TO authenticated
  USING (is_family_member(id) OR invite_code IS NOT NULL);

DROP POLICY IF EXISTS "families_insert_auth" ON families;
CREATE POLICY "families_insert_auth" ON families
  FOR INSERT TO authenticated
  WITH CHECK (true);
