import { SupabaseClient } from '@supabase/supabase-js';
import {
  BudgetItem,
  CalendarEvent,
  FamilyHubState,
  TrackedItemConfig,
  Transaction,
  Wallet,
} from '../types/familyHub';
import { INITIAL_STATE } from '../data/initialData';

export interface FamilyContext {
  familyId: string;
  familyName: string;
  inviteCode: string;
  memberName: string;
  role: 'family_admin' | 'adult_member';
}

const mapWalletTypeToDb = (t: Wallet['type']): string =>
  t === 'Bank' ? 'bank' : t === 'E-Wallet' ? 'e_wallet' : t === 'Savings' ? 'savings' : 'cash';

const mapWalletTypeFromDb = (t: string): Wallet['type'] =>
  t === 'bank' ? 'Bank' : t === 'e_wallet' ? 'E-Wallet' : t === 'savings' ? 'Savings' : 'Cash';

export async function getMyFamilyContext(
  sb: SupabaseClient,
  userId: string
): Promise<FamilyContext | null> {
  const { data: memberRow, error } = await sb
    .from('family_members')
    .select('family_id, role, families(name, invite_code)')
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !memberRow) return null;

  const { data: profile } = await sb
    .from('profiles')
    .select('full_name')
    .eq('id', userId)
    .maybeSingle();

  const fam = Array.isArray(memberRow.families)
    ? memberRow.families[0]
    : (memberRow.families as { name?: string; invite_code?: string } | null);

  return {
    familyId: memberRow.family_id,
    familyName: fam?.name || 'Keluarga',
    inviteCode: fam?.invite_code || '',
    memberName: profile?.full_name || 'Anggota',
    role: memberRow.role === 'family_admin' ? 'family_admin' : 'adult_member',
  };
}

export async function createFamilySpace(
  sb: SupabaseClient,
  userId: string,
  memberName: string,
  familyName: string
): Promise<FamilyContext> {
  await sb.from('profiles').upsert({ id: userId, full_name: memberName });

  const inviteCode =
    'FAM-' + Math.random().toString(36).substring(2, 6).toUpperCase();

  const { data: fam, error: famErr } = await sb
    .from('families')
    .insert({ name: familyName, invite_code: inviteCode })
    .select('id, name, invite_code')
    .single();

  if (famErr || !fam) {
    throw new Error(famErr?.message || 'Gagal membuat ruang keluarga.');
  }

  const { error: memErr } = await sb.from('family_members').insert({
    family_id: fam.id,
    user_id: userId,
    role: 'family_admin',
  });
  if (memErr) throw new Error(memErr.message);

  // Seed default wallets, categories, budgets, and tracked items
  await sb.from('wallets').insert([
    { family_id: fam.id, name: 'BCA Ayah', type: 'bank', balance_idr: 0, is_savings: false },
    { family_id: fam.id, name: 'Mandiri Ibu', type: 'bank', balance_idr: 0, is_savings: false },
    { family_id: fam.id, name: 'Tunai Rumah', type: 'cash', balance_idr: 0, is_savings: false },
    { family_id: fam.id, name: 'Tabungan Keluarga', type: 'savings', balance_idr: 0, is_savings: true },
  ]);

  await sb.from('categories').insert(
    INITIAL_STATE.categories.map((c) => ({
      family_id: fam.id,
      name: c,
      kind: 'expense',
    }))
  );

  await sb.from('budgets').insert(
    INITIAL_STATE.budgets.map((b) => ({
      family_id: fam.id,
      category_name: b.category,
      limit_idr: b.limit,
      period_month: '2026-12',
    }))
  );

  await sb.from('tracked_configs').insert(
    INITIAL_STATE.trackedConfigs.map((t) => ({
      family_id: fam.id,
      item_key: t.key,
      name: t.name,
      unit: t.unit,
      icon: t.icon,
      auto_calendar: t.autoCalendar,
    }))
  );

  return {
    familyId: fam.id,
    familyName: fam.name,
    inviteCode: fam.invite_code,
    memberName,
    role: 'family_admin',
  };
}

export async function joinFamilySpace(
  sb: SupabaseClient,
  userId: string,
  memberName: string,
  inviteCode: string
): Promise<FamilyContext> {
  await sb.from('profiles').upsert({ id: userId, full_name: memberName });

  const { data: fam, error: famErr } = await sb
    .from('families')
    .select('id, name, invite_code')
    .eq('invite_code', inviteCode.trim().toUpperCase())
    .single();

  if (famErr || !fam) {
    throw new Error('Kode undangan keluarga tidak ditemukan.');
  }

  const { error: memErr } = await sb.from('family_members').insert({
    family_id: fam.id,
    user_id: userId,
    role: 'adult_member',
  });
  if (memErr) throw new Error(memErr.message);

  return {
    familyId: fam.id,
    familyName: fam.name,
    inviteCode: fam.invite_code,
    memberName,
    role: 'adult_member',
  };
}

export async function fetchFamilyState(
  sb: SupabaseClient,
  ctx: FamilyContext
): Promise<FamilyHubState> {
  const [walletsRes, catsRes, budgetsRes, trackedRes, txRes, calRes] =
    await Promise.all([
      sb.from('wallets').select('*').eq('family_id', ctx.familyId).order('created_at'),
      sb.from('categories').select('*').eq('family_id', ctx.familyId),
      sb.from('budgets').select('*').eq('family_id', ctx.familyId),
      sb.from('tracked_configs').select('*').eq('family_id', ctx.familyId),
      sb
        .from('transactions')
        .select('*')
        .eq('family_id', ctx.familyId)
        .is('deleted_at', null)
        .order('transaction_date', { ascending: false })
        .order('created_at', { ascending: false }),
      sb
        .from('calendar_events')
        .select('*')
        .eq('family_id', ctx.familyId)
        .order('event_date', { ascending: false }),
    ]);

  const wallets: Wallet[] = (walletsRes.data ?? []).map((w) => ({
    id: w.id,
    name: w.name,
    type: mapWalletTypeFromDb(w.type),
    balance: Number(w.balance_idr) || 0,
    isSavings: Boolean(w.is_savings),
  }));

  const categories: string[] = (catsRes.data ?? []).map((c) => c.name);

  const colors: BudgetItem['color'][] = [
    'fill-rose',
    'fill-emerald',
    'fill-amber',
    'fill-indigo',
  ];
  const budgets: BudgetItem[] = (budgetsRes.data ?? []).map((b, i) => ({
    id: b.id,
    category: b.category_name,
    limit: Number(b.limit_idr) || 0,
    color: colors[i % colors.length],
  }));

  const trackedConfigs: TrackedItemConfig[] = (trackedRes.data ?? []).map((t) => ({
    key: t.item_key,
    name: t.name,
    unit: t.unit,
    icon: t.icon,
    autoCalendar: Boolean(t.auto_calendar),
  }));

  const transactions: Transaction[] = (txRes.data ?? []).map((t) => ({
    id: t.id,
    title: t.title || t.note || t.merchant || 'Transaksi',
    category: t.category_name || 'Makan & Lainnya',
    type: t.type as Transaction['type'],
    amount: Number(t.amount_idr) || 0,
    walletId: t.wallet_id,
    toWalletId: t.to_wallet_id ?? undefined,
    date: t.transaction_date,
    by: t.by_name || 'Anggota',
    source: t.source === 'Groq AI' || t.source === 'ai_smart_input' ? 'Groq AI' : 'Manual',
    merchant: t.merchant || 'Umum',
    trackedItems: Array.isArray(t.tracked_items) ? t.tracked_items : undefined,
  }));

  const calendarEvents: CalendarEvent[] = (calRes.data ?? []).map((c) => ({
    id: c.id,
    date: c.event_date,
    title: c.title,
    tag: (c.tag as CalendarEvent['tag']) || 'Belanja',
    color: c.color || 'pill-indigo',
    autoGenerated: Boolean(c.auto_generated),
  }));

  return {
    currentUserId: ctx.role === 'family_admin' ? 'u1' : 'u2',
    members: [
      { id: 'u1', name: 'Ayah', role: 'Family Admin', initials: 'N', color: '#4f46e5' },
      { id: 'u2', name: 'Ibu', role: 'Adult Member', initials: 'A', color: '#06b6d4' },
    ],
    wallets,
    categories: categories.length ? categories : INITIAL_STATE.categories,
    budgets,
    trackedConfigs,
    transactions,
    calendarEvents,
  };
}

export async function dbAddWallet(
  sb: SupabaseClient,
  familyId: string,
  wallet: Omit<Wallet, 'id'>
) {
  await sb.from('wallets').insert({
    family_id: familyId,
    name: wallet.name,
    type: mapWalletTypeToDb(wallet.type),
    balance_idr: wallet.balance,
    is_savings: wallet.isSavings,
  });
}

export async function dbAddTransactionAndUpdateWallets(
  sb: SupabaseClient,
  familyId: string,
  userId: string,
  tx: Omit<Transaction, 'id'>,
  walletUpdates: { id: string; newBalance: number }[]
) {
  await sb.from('transactions').insert({
    family_id: familyId,
    created_by: userId,
    wallet_id: tx.walletId,
    to_wallet_id: tx.toWalletId ?? null,
    type: tx.type,
    amount_idr: tx.amount,
    merchant: tx.merchant,
    title: tx.title,
    category_name: tx.category,
    by_name: tx.by,
    source: tx.source,
    transaction_date: tx.date,
    tracked_items: tx.trackedItems ?? null,
  });

  for (const w of walletUpdates) {
    await sb.from('wallets').update({ balance_idr: w.newBalance }).eq('id', w.id);
  }
}

export async function dbAddCalendarEvent(
  sb: SupabaseClient,
  familyId: string,
  ev: Omit<CalendarEvent, 'id'>
) {
  await sb.from('calendar_events').insert({
    family_id: familyId,
    title: ev.title,
    module: ev.tag === 'Tagihan' ? 'Finance' : ev.tag === 'Belanja' ? 'Inventory' : 'Family',
    event_date: ev.date,
    tag: ev.tag,
    color: ev.color,
    auto_generated: Boolean(ev.autoGenerated),
  });
}

export async function dbUpsertBudget(
  sb: SupabaseClient,
  familyId: string,
  category: string,
  limit: number,
  existingId?: string
) {
  if (existingId) {
    await sb.from('budgets').update({ limit_idr: limit }).eq('id', existingId);
  } else {
    await sb.from('budgets').insert({
      family_id: familyId,
      category_name: category,
      limit_idr: limit,
      period_month: '2026-12',
    });
  }
}

export async function dbAddCategory(
  sb: SupabaseClient,
  familyId: string,
  name: string
) {
  await sb.from('categories').insert({ family_id: familyId, name, kind: 'expense' });
}

export async function dbDeleteCategory(
  sb: SupabaseClient,
  familyId: string,
  name: string
) {
  await sb.from('categories').delete().eq('family_id', familyId).eq('name', name);
}

export async function dbAddTrackedConfig(
  sb: SupabaseClient,
  familyId: string,
  cfg: TrackedItemConfig
) {
  await sb.from('tracked_configs').insert({
    family_id: familyId,
    item_key: cfg.key,
    name: cfg.name,
    unit: cfg.unit,
    icon: cfg.icon,
    auto_calendar: cfg.autoCalendar,
  });
}
