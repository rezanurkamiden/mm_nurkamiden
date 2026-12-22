import { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  Home,
  Moon,
  Package,
  RefreshCw,
  Settings,
  Sparkles,
  Sun,
  Wallet as WalletIcon,
} from 'lucide-react';
import {
  AIDraft,
  BudgetItem,
  CalendarEvent,
  ExpensePreset,
  FamilyHubState,
  RepeatInterval,
  TabId,
  TrackedItemConfig,
  TrackedItemPurchase,
  Transaction,
  Wallet,
} from './types/familyHub';
import { INITIAL_STATE, loadState, saveState } from './data/initialData';
import { HomeView } from './components/HomeView';
import { FinanceView } from './components/FinanceView';
import { TrackedItemsView } from './components/TrackedItemsView';
import { CalendarView } from './components/CalendarView';
import { AISmartSheet } from './components/AISmartSheet';
import { SettingsSheet } from './components/SettingsSheet';
import { AuthSheet } from './components/AuthSheet';
import { RupiahInput } from './components/RupiahInput';
import { GroqConfig } from './services/aiParser';
import { getSupabaseClient, getSupabaseConfig } from './services/supabaseClient';
import { formatRpPlain } from './utils/format';
import {
  dbAddCalendarEvent,
  dbAddCategory,
  dbAddTrackedConfig,
  dbAddTransactionAndUpdateWallets,
  dbAddWallet,
  dbDeleteBudget,
  dbDeleteCalendarEvent,
  dbDeleteCategory,
  dbDeleteTrackedConfig,
  dbDeleteTransactionAndWallets,
  dbDeleteWallet,
  dbUpdateCalendarEvent,
  dbUpdateTrackedConfig,
  dbUpdateTransactionAndWallets,
  dbUpdateWallet,
  dbUpsertBudget,
  FamilyContext,
  fetchFamilyState,
  getMyFamilyContext,
} from './services/supabaseSync';

type ModalType =
  | 'transfer'
  | 'manualTx'
  | 'budget'
  | 'addTracked'
  | 'addEvent'
  | null;

const GROQ_CFG_KEY = 'family_hub_groq_cfg_v1';
const SUPABASE_CFG_KEY = 'family_hub_supabase_cfg_v1';
const PRESETS_KEY = 'family_hub_presets_v1';

const DEFAULT_PRESETS: ExpensePreset[] = [
  {
    id: 'p1',
    label: '🍼 Susu 85rb & pampers 120rb',
    text: 'Beli susu anak 85 ribu dan pampers 120 ribu di Indomaret.',
  },
  {
    id: 'p2',
    label: '💧 Beli 2 galon Aqua 42rb',
    text: 'Beli 2 galon Aqua 42 ribu pakai tunai.',
  },
  {
    id: 'p3',
    label: '⚡ Token listrik 200rb',
    text: 'Isi token listrik 200 ribu pakai BCA.',
  },
];

export default function App() {
  const [state, setState] = useState<FamilyHubState>(() => loadState());
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [hideBalance, setHideBalance] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [modal, setModal] = useState<ModalType>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    title: string;
    detail: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  // Supabase Auth & Realtime state
  const [sbVersion, setSbVersion] = useState(0);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [familyCtx, setFamilyCtx] = useState<FamilyContext | null>(null);

  const [groqConfig, setGroqConfig] = useState<GroqConfig>(() => {
    const sbUrl = getSupabaseConfig().url;
    const defaultEndpoint = sbUrl ? `${sbUrl.replace(/\/$/, '')}/functions/v1/parse-expense` : '';
    try {
      const raw = localStorage.getItem(GROQ_CFG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as GroqConfig;
        return {
          endpointUrl: parsed.endpointUrl || defaultEndpoint,
          apiKey: parsed.apiKey || '',
        };
      }
      return { endpointUrl: defaultEndpoint, apiKey: '' };
    } catch {
      return { endpointUrl: defaultEndpoint, apiKey: '' };
    }
  });

  const [presets, setPresets] = useState<ExpensePreset[]>(() => {
    try {
      const raw = localStorage.getItem(PRESETS_KEY);
      return raw ? (JSON.parse(raw) as ExpensePreset[]) : DEFAULT_PRESETS;
    } catch {
      return DEFAULT_PRESETS;
    }
  });

  const handleSavePresets = (nextPresets: ExpensePreset[]) => {
    setPresets(nextPresets);
    localStorage.setItem(PRESETS_KEY, JSON.stringify(nextPresets));
    showToast('Contoh kalimat pengeluaran diperbarui.');
  };

  // Transfer form
  const [transferFrom, setTransferFrom] = useState('');
  const [transferTo, setTransferTo] = useState('');
  const [transferAmount, setTransferAmount] = useState('1000000');

  // Manual Transaction form (create or edit)
  const todayStr = new Date().toISOString().slice(0, 10);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [manualType, setManualType] = useState<'income' | 'expense'>('expense');
  const [manualTitle, setManualTitle] = useState('');
  const [manualAmount, setManualAmount] = useState('');
  const [manualDate, setManualDate] = useState(todayStr);
  const [manualCategory, setManualCategory] = useState('Kebutuhan Anak');
  const [manualWallet, setManualWallet] = useState('');
  const [manualTrackedKey, setManualTrackedKey] = useState('');
  const [manualTrackedQty, setManualTrackedQty] = useState('1');

  // Budget form (create or edit)
  const [editingBudgetId, setEditingBudgetId] = useState<string | undefined>(undefined);
  const [budgetCategory, setBudgetCategory] = useState('Kebutuhan Anak');
  const [budgetLimit, setBudgetLimit] = useState('2000000');

  // Tracked Item form (create or edit)
  const [editingTrackedKey, setEditingTrackedKey] = useState<string | null>(null);
  const [trackedName, setTrackedName] = useState('');
  const [trackedUnit, setTrackedUnit] = useState('pack');
  const [trackedIcon, setTrackedIcon] = useState('🛒');

  // Calendar Event form (create or edit + repeat)
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [eventDate, setEventDate] = useState(todayStr);
  const [eventTitle, setEventTitle] = useState('');
  const [eventRepeat, setEventRepeat] = useState<RepeatInterval>('none');

  const sb = getSupabaseClient();
  const isCloudSynced = Boolean(sb && userId && familyCtx);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const withSaving = async (fn: () => Promise<void>) => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await fn();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan.');
    } finally {
      setIsSaving(false);
    }
  };

  const syncFromCloud = useCallback(async () => {
    const client = getSupabaseClient();
    if (!client) return;
    const { data } = await client.auth.getSession();
    const sessionUser = data.session?.user ?? null;
    setUserId(sessionUser?.id ?? null);
    setUserEmail(sessionUser?.email ?? null);

    if (!sessionUser) {
      setFamilyCtx(null);
      return;
    }
    const ctx = await getMyFamilyContext(client, sessionUser.id);
    setFamilyCtx(ctx);
    if (ctx) {
      const cloudState = await fetchFamilyState(client, ctx);
      setState(cloudState);
    }
  }, []);

  useEffect(() => {
    syncFromCloud();
    const client = getSupabaseClient();
    if (!client) return;
    const { data: sub } = client.auth.onAuthStateChange(() => {
      syncFromCloud();
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, [sbVersion, syncFromCloud]);

  useEffect(() => {
    if (!sb || !familyCtx) return;
    const channel = sb
      .channel(`family-${familyCtx.familyId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', filter: `family_id=eq.${familyCtx.familyId}` },
        () => {
          fetchFamilyState(sb, familyCtx).then(setState);
        }
      )
      .subscribe();

    return () => {
      sb.removeChannel(channel);
    };
  }, [sb, familyCtx]);

  useEffect(() => {
    if (!isCloudSynced) {
      saveState(state);
    }
  }, [state, isCloudSynced]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const currentActorName = familyCtx
    ? familyCtx.memberName
    : state.members.find((m) => m.id === state.currentUserId)?.name ?? 'Ayah';

  const currentRoleLabel = familyCtx
    ? familyCtx.role === 'family_admin'
      ? 'Family Admin'
      : 'Adult Member'
    : state.members.find((m) => m.id === state.currentUserId)?.role ?? 'Family Admin';

  const activeWalletDefault = state.wallets[0]?.id ?? '';

  const findLinkedCalendarEvent = (events: CalendarEvent[], tx: Transaction) => {
    const byTxId = events.find((e) => e.transactionId === tx.id);
    if (byTxId) return byTxId;
    if (!tx.trackedItems || tx.trackedItems.length === 0) return undefined;
    return events.find(
      (e) =>
        e.autoGenerated &&
        e.date === tx.date &&
        tx.trackedItems!.some((ti) =>
          e.title.toLowerCase().includes(ti.label.toLowerCase())
        )
    );
  };

  // ---------- AI EXPENSE ----------
  const handleConfirmAIDraft = async (draft: AIDraft) => {
    if (!draft.walletId) return;
    await withSaving(async () => {
      const trackedItems: TrackedItemPurchase[] = [];
      draft.items.forEach((it) => {
        if (it.trackedKey) {
          const cfg = state.trackedConfigs.find((c) => c.key === it.trackedKey);
          if (cfg) {
            trackedItems.push({
              itemKey: cfg.key,
              label: cfg.name,
              qty: it.qty ?? 1,
              unit: it.unit ?? cfg.unit,
              amount: it.amount,
            });
          }
        }
      });

      const newTxTitle = draft.items.map((i) => i.name).join(', ');
      const targetWallet = state.wallets.find((w) => w.id === draft.walletId);
      const newBalance = (targetWallet?.balance ?? 0) - draft.totalAmount;

      if (isCloudSynced && sb && userId && familyCtx) {
        const createdTxId = await dbAddTransactionAndUpdateWallets(
          sb,
          familyCtx.familyId,
          userId,
          {
            title: newTxTitle,
            category: draft.category,
            type: 'expense',
            amount: draft.totalAmount,
            walletId: draft.walletId!,
            date: draft.date,
            by: currentActorName,
            source: 'Groq AI',
            merchant: draft.merchant,
            trackedItems: trackedItems.length ? trackedItems : undefined,
          },
          [{ id: draft.walletId!, newBalance }]
        );
        if (trackedItems.length > 0) {
          const summaryLabel = trackedItems
            .map((t) => `${t.label} (${t.qty} ${t.unit})`)
            .join(' & ');
          const isBill = trackedItems.some((t) => t.itemKey === 'token');
          await dbAddCalendarEvent(sb, familyCtx.familyId, {
            date: draft.date,
            title: `Beli ${summaryLabel}`,
            tag: isBill ? 'Tagihan' : 'Belanja',
            color: isBill ? 'pill-amber' : 'pill-cyan',
            autoGenerated: true,
            repeat: 'none',
            transactionId: createdTxId,
          });
        }
        await syncFromCloud();
      } else {
        const localTxId = 't_' + Date.now();
        setState((prev) => {
          const next = structuredClone(prev);
          const w = next.wallets.find((x) => x.id === draft.walletId);
          if (w) w.balance -= draft.totalAmount;
          next.transactions.unshift({
            id: localTxId,
            title: newTxTitle,
            category: draft.category,
            type: 'expense',
            amount: draft.totalAmount,
            walletId: draft.walletId!,
            date: draft.date,
            by: currentActorName,
            source: 'Groq AI',
            merchant: draft.merchant,
            trackedItems: trackedItems.length ? trackedItems : undefined,
          });
          if (trackedItems.length > 0) {
            const summaryLabel = trackedItems
              .map((t) => `${t.label} (${t.qty} ${t.unit})`)
              .join(' & ');
            const isBill = trackedItems.some((t) => t.itemKey === 'token');
            next.calendarEvents.unshift({
              id: 'c_' + Date.now(),
              date: draft.date,
              title: `Beli ${summaryLabel}`,
              tag: isBill ? 'Tagihan' : 'Belanja',
              color: isBill ? 'pill-amber' : 'pill-cyan',
              autoGenerated: true,
              repeat: 'none',
              transactionId: localTxId,
            });
          }
          return next;
        });
      }

      setAiOpen(false);
      showToast('Pengeluaran tersimpan & Kalender otomatis diperbarui!');
    });
  };

  // ---------- TRANSACTIONS (CREATE, UPDATE, DELETE) ----------
  const openCreateManualTx = () => {
    setEditingTx(null);
    setManualType('expense');
    setManualTitle('');
    setManualAmount('');
    setManualDate(todayStr);
    setManualCategory(state.categories[0] ?? 'Kebutuhan Anak');
    setManualWallet(activeWalletDefault);
    setManualTrackedKey('');
    setManualTrackedQty('1');
    setModal('manualTx');
  };

  const openEditTransaction = (tx: Transaction) => {
    setEditingTx(tx);
    setManualType(tx.type === 'income' ? 'income' : 'expense');
    setManualTitle(tx.title);
    setManualAmount(String(tx.amount));
    setManualDate(tx.date);
    setManualCategory(tx.category);
    setManualWallet(tx.walletId);
    const firstTracked = tx.trackedItems?.[0];
    setManualTrackedKey(firstTracked?.itemKey ?? '');
    setManualTrackedQty(String(firstTracked?.qty ?? 1));
    setModal('manualTx');
  };

  const handleSaveManualTx = async () => {
    const amt = parseInt(manualAmount.replace(/\D/g, ''), 10);
    const walletId = manualWallet || activeWalletDefault;
    if (!manualTitle.trim() || !amt || amt <= 0 || !walletId) {
      showToast('Isi keterangan, nominal, dan wallet yang valid.');
      return;
    }

    await withSaving(async () => {
      let trackedItems: TrackedItemPurchase[] | undefined;
      let autoCalEvent: { title: string; tag: 'Tagihan' | 'Belanja'; color: string } | null = null;
      if (manualType === 'expense' && manualTrackedKey) {
        const cfg = state.trackedConfigs.find((c) => c.key === manualTrackedKey);
        const qty = Math.max(1, parseInt(manualTrackedQty, 10) || 1);
        if (cfg) {
          trackedItems = [{ itemKey: cfg.key, label: cfg.name, qty, unit: cfg.unit, amount: amt }];
          if (cfg.autoCalendar) {
            autoCalEvent = {
              title: `Beli ${cfg.name} (${qty} ${cfg.unit})`,
              tag: cfg.key === 'token' ? 'Tagihan' : 'Belanja',
              color: cfg.key === 'token' ? 'pill-amber' : 'pill-cyan',
            };
          }
        }
      }

      // Hitung perubahan saldo wallet (kembalikan saldo lama jika sedang edit)
      const balanceMap = new Map<string, number>();
      state.wallets.forEach((w) => balanceMap.set(w.id, w.balance));

      if (editingTx) {
        const oldBal = balanceMap.get(editingTx.walletId) ?? 0;
        balanceMap.set(
          editingTx.walletId,
          oldBal + (editingTx.type === 'income' ? -editingTx.amount : editingTx.amount)
        );
      }

      const targetBal = balanceMap.get(walletId) ?? 0;
      balanceMap.set(walletId, targetBal + (manualType === 'income' ? amt : -amt));

      const walletUpdates: { id: string; newBalance: number }[] = [];
      if (editingTx && editingTx.walletId !== walletId) {
        walletUpdates.push({
          id: editingTx.walletId,
          newBalance: balanceMap.get(editingTx.walletId) ?? 0,
        });
      }
      walletUpdates.push({ id: walletId, newBalance: balanceMap.get(walletId) ?? 0 });

      const txDate = manualDate || todayStr;
      const txPayload: Omit<Transaction, 'id'> = {
        title: manualTitle.trim(),
        category: manualType === 'income' ? 'Income' : manualCategory,
        type: manualType,
        amount: amt,
        walletId,
        date: txDate,
        by: editingTx?.by ?? currentActorName,
        source: editingTx?.source ?? 'Manual',
        merchant: editingTx?.merchant ?? 'Manual Entry',
        trackedItems,
      };

      const linkedEvent = editingTx
        ? findLinkedCalendarEvent(state.calendarEvents, editingTx)
        : undefined;

      if (isCloudSynced && sb && userId && familyCtx) {
        if (editingTx) {
          await dbUpdateTransactionAndWallets(sb, editingTx.id, txPayload, walletUpdates);
          if (autoCalEvent) {
            const calPayload: Omit<CalendarEvent, 'id'> = {
              date: txDate,
              title: autoCalEvent.title,
              tag: autoCalEvent.tag,
              color: autoCalEvent.color,
              autoGenerated: true,
              repeat: linkedEvent?.repeat ?? 'none',
              transactionId: editingTx.id,
            };
            if (linkedEvent) {
              await dbUpdateCalendarEvent(sb, linkedEvent.id, calPayload);
            } else {
              await dbAddCalendarEvent(sb, familyCtx.familyId, calPayload);
            }
          } else if (linkedEvent) {
            await dbDeleteCalendarEvent(sb, linkedEvent.id);
          }
        } else {
          const createdTxId = await dbAddTransactionAndUpdateWallets(
            sb,
            familyCtx.familyId,
            userId,
            txPayload,
            walletUpdates
          );
          if (autoCalEvent) {
            await dbAddCalendarEvent(sb, familyCtx.familyId, {
              date: txDate,
              title: autoCalEvent.title,
              tag: autoCalEvent.tag,
              color: autoCalEvent.color,
              autoGenerated: true,
              repeat: 'none',
              transactionId: createdTxId,
            });
          }
        }
        await syncFromCloud();
      } else {
        setState((prev) => {
          const next = structuredClone(prev);
          walletUpdates.forEach((u) => {
            const w = next.wallets.find((x) => x.id === u.id);
            if (w) w.balance = u.newBalance;
          });
          if (editingTx) {
            const idx = next.transactions.findIndex((t) => t.id === editingTx.id);
            if (idx >= 0) next.transactions[idx] = { id: editingTx.id, ...txPayload };
            if (autoCalEvent) {
              if (linkedEvent) {
                const cIdx = next.calendarEvents.findIndex((e) => e.id === linkedEvent.id);
                if (cIdx >= 0) {
                  next.calendarEvents[cIdx] = {
                    ...next.calendarEvents[cIdx],
                    date: txDate,
                    title: autoCalEvent.title,
                    tag: autoCalEvent.tag,
                    color: autoCalEvent.color,
                    transactionId: editingTx.id,
                  };
                }
              } else {
                next.calendarEvents.unshift({
                  id: 'c_' + Date.now(),
                  date: txDate,
                  title: autoCalEvent.title,
                  tag: autoCalEvent.tag,
                  color: autoCalEvent.color,
                  autoGenerated: true,
                  repeat: 'none',
                  transactionId: editingTx.id,
                });
              }
            } else if (linkedEvent) {
              next.calendarEvents = next.calendarEvents.filter(
                (e) => e.id !== linkedEvent.id
              );
            }
          } else {
            const localTxId = 't_' + Date.now();
            if (autoCalEvent) {
              next.calendarEvents.unshift({
                id: 'c_' + Date.now(),
                date: txDate,
                title: autoCalEvent.title,
                tag: autoCalEvent.tag,
                color: autoCalEvent.color,
                autoGenerated: true,
                repeat: 'none',
                transactionId: localTxId,
              });
            }
            next.transactions.unshift({ id: localTxId, ...txPayload });
          }
          return next;
        });
      }

      setEditingTx(null);
      setManualTitle('');
      setManualAmount('');
      setManualTrackedKey('');
      setModal(null);
      showToast(
        editingTx
          ? 'Transaksi, saldo & kalender berhasil diperbarui!'
          : 'Transaksi manual berhasil disimpan.'
      );
    });
  };

  const handleDeleteTransaction = (tx: Transaction) => {
    const linkedEvent = findLinkedCalendarEvent(state.calendarEvents, tx);
    setPendingDelete({
      title: `Hapus transaksi "${tx.title}"?`,
      detail: `Nominal ${formatRpPlain(tx.amount)} (${tx.date}). Saldo wallet${
        linkedEvent ? ' & catatan kalender terkait' : ''
      } akan disesuaikan kembali.`,
      onConfirm: async () => {
        await withSaving(async () => {
          const walletUpdates: { id: string; newBalance: number }[] = [];
          if (tx.type === 'transfer' && tx.toWalletId) {
            const fromW = state.wallets.find((w) => w.id === tx.walletId);
            const toW = state.wallets.find((w) => w.id === tx.toWalletId);
            if (fromW) walletUpdates.push({ id: fromW.id, newBalance: fromW.balance + tx.amount });
            if (toW) walletUpdates.push({ id: toW.id, newBalance: toW.balance - tx.amount });
          } else {
            const w = state.wallets.find((x) => x.id === tx.walletId);
            if (w) {
              walletUpdates.push({
                id: w.id,
                newBalance: w.balance + (tx.type === 'income' ? -tx.amount : tx.amount),
              });
            }
          }

          if (isCloudSynced && sb) {
            if (linkedEvent) {
              await dbDeleteCalendarEvent(sb, linkedEvent.id);
            }
            await dbDeleteTransactionAndWallets(sb, tx.id, walletUpdates);
            await syncFromCloud();
          } else {
            setState((prev) => {
              const next = structuredClone(prev);
              walletUpdates.forEach((u) => {
                const w = next.wallets.find((x) => x.id === u.id);
                if (w) w.balance = u.newBalance;
              });
              next.transactions = next.transactions.filter((t) => t.id !== tx.id);
              if (linkedEvent) {
                next.calendarEvents = next.calendarEvents.filter(
                  (e) => e.id !== linkedEvent.id
                );
              }
              return next;
            });
          }
          showToast('Transaksi & data terkait berhasil dihapus.');
        });
      },
    });
  };

  // ---------- BUDGETS (CREATE, UPDATE, DELETE) ----------
  const openCreateBudget = () => {
    setEditingBudgetId(undefined);
    setBudgetCategory(state.categories[0] ?? 'Kebutuhan Anak');
    setBudgetLimit('2000000');
    setModal('budget');
  };

  const openEditBudget = (b: BudgetItem) => {
    setEditingBudgetId(b.id);
    setBudgetCategory(b.category);
    setBudgetLimit(String(b.limit));
    setModal('budget');
  };

  const handleSaveBudget = async () => {
    const lim = parseInt(budgetLimit.replace(/\D/g, ''), 10);
    if (!lim || lim <= 0) {
      showToast('Masukkan nominal batas budget yang valid.');
      return;
    }
    await withSaving(async () => {
      const existing = editingBudgetId
        ? state.budgets.find((b) => b.id === editingBudgetId)
        : state.budgets.find((b) => b.category === budgetCategory);

      if (isCloudSynced && sb && familyCtx) {
        await dbUpsertBudget(sb, familyCtx.familyId, budgetCategory, lim, existing?.id);
        await syncFromCloud();
      } else {
        setState((prev) => {
          const next = structuredClone(prev);
          const idx = existing ? next.budgets.findIndex((b) => b.id === existing.id) : -1;
          if (idx >= 0) {
            next.budgets[idx].category = budgetCategory;
            next.budgets[idx].limit = lim;
          } else {
            next.budgets.push({
              id: 'b_' + Date.now(),
              category: budgetCategory,
              limit: lim,
              color: 'fill-indigo',
            });
          }
          return next;
        });
      }
      setEditingBudgetId(undefined);
      setModal(null);
      showToast(`Budget ${budgetCategory} disimpan.`);
    });
  };

  const handleDeleteBudget = (b: BudgetItem) => {
    setPendingDelete({
      title: `Hapus budget "${b.category}"?`,
      detail: `Batas bulanan ${formatRpPlain(b.limit)} akan dihapus dari daftar budget.`,
      onConfirm: async () => {
        await withSaving(async () => {
          if (isCloudSynced && sb) {
            await dbDeleteBudget(sb, b.id);
            await syncFromCloud();
          } else {
            setState((prev) => {
              const next = structuredClone(prev);
              next.budgets = next.budgets.filter((x) => x.id !== b.id);
              return next;
            });
          }
          showToast(`Budget ${b.category} dihapus.`);
        });
      },
    });
  };

  // ---------- TRACKED ITEMS (CREATE, UPDATE, DELETE) ----------
  const openCreateTracked = () => {
    setEditingTrackedKey(null);
    setTrackedName('');
    setTrackedUnit('pack');
    setTrackedIcon('🛒');
    setModal('addTracked');
  };

  const openEditTracked = (cfg: TrackedItemConfig) => {
    setEditingTrackedKey(cfg.key);
    setTrackedName(cfg.name);
    setTrackedUnit(cfg.unit);
    setTrackedIcon(cfg.icon);
    setModal('addTracked');
  };

  const handleSaveTrackedItem = async () => {
    if (!trackedName.trim()) {
      showToast('Masukkan nama barang yang ingin dipantau.');
      return;
    }
    await withSaving(async () => {
      const key =
        editingTrackedKey ??
        trackedName.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
      const cfg: TrackedItemConfig = {
        key,
        name: trackedName.trim(),
        unit: trackedUnit.trim() || 'pcs',
        icon: trackedIcon || '🛒',
        autoCalendar: true,
      };
      if (isCloudSynced && sb && familyCtx) {
        if (editingTrackedKey) {
          const oldCfg = state.trackedConfigs.find((c) => c.key === editingTrackedKey);
          await dbUpdateTrackedConfig(sb, familyCtx.familyId, cfg);
          if (oldCfg && (oldCfg.name !== cfg.name || oldCfg.unit !== cfg.unit)) {
            const matchingTxs = state.transactions.filter((tx) =>
              tx.trackedItems?.some((ti) => ti.itemKey === cfg.key)
            );
            for (const tx of matchingTxs) {
              const updatedItems = tx.trackedItems!.map((ti) =>
                ti.itemKey === cfg.key ? { ...ti, label: cfg.name, unit: cfg.unit } : ti
              );
              await sb
                .from('transactions')
                .update({ tracked_items: updatedItems })
                .eq('id', tx.id);

              const linkedEv = findLinkedCalendarEvent(state.calendarEvents, tx);
              if (linkedEv) {
                const summary = updatedItems
                  .map((t) => `${t.label} (${t.qty} ${t.unit})`)
                  .join(' & ');
                await dbUpdateCalendarEvent(sb, linkedEv.id, {
                  ...linkedEv,
                  title: `Beli ${summary}`,
                });
              }
            }
          }
        } else {
          await dbAddTrackedConfig(sb, familyCtx.familyId, cfg);
        }
        await syncFromCloud();
      } else {
        setState((prev) => {
          const next = structuredClone(prev);
          const idx = next.trackedConfigs.findIndex((c) => c.key === key);
          if (idx >= 0) {
            next.trackedConfigs[idx] = cfg;
            next.transactions.forEach((tx) => {
              if (tx.trackedItems?.some((ti) => ti.itemKey === cfg.key)) {
                tx.trackedItems = tx.trackedItems.map((ti) =>
                  ti.itemKey === cfg.key ? { ...ti, label: cfg.name, unit: cfg.unit } : ti
                );
                const linkedEv = findLinkedCalendarEvent(next.calendarEvents, tx);
                if (linkedEv) {
                  const summary = tx.trackedItems
                    .map((t) => `${t.label} (${t.qty} ${t.unit})`)
                    .join(' & ');
                  linkedEv.title = `Beli ${summary}`;
                }
              }
            });
          } else {
            next.trackedConfigs.push(cfg);
          }
          return next;
        });
      }
      setEditingTrackedKey(null);
      setTrackedName('');
      setModal(null);
      showToast(editingTrackedKey ? 'Barang diperbarui.' : 'Barang ditambahkan ke pelacak.');
    });
  };

  const handleDeleteTracked = (cfg: TrackedItemConfig) => {
    setPendingDelete({
      title: `Hapus barang "${cfg.name}"?`,
      detail: `Barang "${cfg.name}" (${cfg.unit}) akan dihapus dari pelacak bulanan.`,
      onConfirm: async () => {
        await withSaving(async () => {
          if (isCloudSynced && sb && familyCtx) {
            await dbDeleteTrackedConfig(sb, familyCtx.familyId, cfg.key);
            await syncFromCloud();
          } else {
            setState((prev) => {
              const next = structuredClone(prev);
              next.trackedConfigs = next.trackedConfigs.filter((c) => c.key !== cfg.key);
              return next;
            });
          }
          showToast(`${cfg.name} dihapus dari pelacak.`);
        });
      },
    });
  };

  // ---------- CALENDAR EVENTS (CREATE, UPDATE, DELETE + REPEAT) ----------
  const openCreateEvent = () => {
    setEditingEventId(null);
    setEventDate(todayStr);
    setEventTitle('');
    setEventRepeat('none');
    setModal('addEvent');
  };

  const openEditEvent = (ev: CalendarEvent) => {
    setEditingEventId(ev.id);
    setEventDate(ev.date);
    setEventTitle(ev.title);
    setEventRepeat(ev.repeat || 'none');
    setModal('addEvent');
  };

  const handleSaveEvent = async () => {
    if (!eventTitle.trim()) {
      showToast('Masukkan judul agenda keluarga.');
      return;
    }
    await withSaving(async () => {
      const payload: Omit<CalendarEvent, 'id'> = {
        date: eventDate,
        title: eventTitle.trim(),
        tag: 'Keluarga',
        color: 'pill-indigo',
        autoGenerated: false,
        repeat: eventRepeat,
      };
      if (isCloudSynced && sb && familyCtx) {
        if (editingEventId) await dbUpdateCalendarEvent(sb, editingEventId, payload);
        else await dbAddCalendarEvent(sb, familyCtx.familyId, payload);
        await syncFromCloud();
      } else {
        setState((prev) => {
          const next = structuredClone(prev);
          if (editingEventId) {
            const idx = next.calendarEvents.findIndex((e) => e.id === editingEventId);
            if (idx >= 0) next.calendarEvents[idx] = { ...next.calendarEvents[idx], ...payload };
          } else {
            next.calendarEvents.unshift({ id: 'c_' + Date.now(), ...payload });
          }
          return next;
        });
      }
      setEditingEventId(null);
      setEventTitle('');
      setEventRepeat('none');
      setModal(null);
      showToast(editingEventId ? 'Agenda diperbarui.' : 'Agenda disimpan ke Kalender.');
    });
  };

  const handleDeleteEvent = (ev: CalendarEvent) => {
    setPendingDelete({
      title: `Hapus agenda "${ev.title}"?`,
      detail: `Tanggal ${ev.date} akan dihapus dari Kalender Keluarga.`,
      onConfirm: async () => {
        await withSaving(async () => {
          if (isCloudSynced && sb) {
            await dbDeleteCalendarEvent(sb, ev.id);
            await syncFromCloud();
          } else {
            setState((prev) => {
              const next = structuredClone(prev);
              next.calendarEvents = next.calendarEvents.filter((e) => e.id !== ev.id);
              return next;
            });
          }
          showToast('Agenda dihapus dari Kalender.');
        });
      },
    });
  };

  // ---------- TRANSFER ----------
  const handleExecuteTransfer = async () => {
    const amt = parseInt(transferAmount.replace(/\D/g, ''), 10);
    const fromId = transferFrom || state.wallets[0]?.id;
    const toId = transferTo || state.wallets[1]?.id;
    if (!amt || amt <= 0 || !fromId || !toId || fromId === toId) {
      showToast('Pilih wallet asal, tujuan, dan nominal yang valid.');
      return;
    }
    const fromW = state.wallets.find((w) => w.id === fromId);
    const toW = state.wallets.find((w) => w.id === toId);
    if (!fromW || !toW || fromW.balance < amt) {
      showToast('Saldo wallet asal tidak mencukupi.');
      return;
    }

    await withSaving(async () => {
      if (isCloudSynced && sb && userId && familyCtx) {
        await dbAddTransactionAndUpdateWallets(
          sb,
          familyCtx.familyId,
          userId,
          {
            title: `Transfer ke ${toW.name}`,
            category: 'Transfer',
            type: 'transfer',
            amount: amt,
            walletId: fromW.id,
            toWalletId: toW.id,
            date: todayStr,
            by: currentActorName,
            source: 'Manual',
            merchant: 'Internal',
          },
          [
            { id: fromW.id, newBalance: fromW.balance - amt },
            { id: toW.id, newBalance: toW.balance + amt },
          ]
        );
        await syncFromCloud();
      } else {
        setState((prev) => {
          const next = structuredClone(prev);
          const f = next.wallets.find((w) => w.id === fromId);
          const t = next.wallets.find((w) => w.id === toId);
          if (f && t) {
            f.balance -= amt;
            t.balance += amt;
          }
          next.transactions.unshift({
            id: 't_' + Date.now(),
            title: `Transfer ke ${toW.name}`,
            category: 'Transfer',
            type: 'transfer',
            amount: amt,
            walletId: fromW.id,
            toWalletId: toW.id,
            date: todayStr,
            by: currentActorName,
            source: 'Manual',
            merchant: 'Internal',
          });
          return next;
        });
      }
      setModal(null);
      showToast('Transfer berhasil (tidak menambah total pengeluaran).');
    });
  };

  // ---------- WALLETS & CATEGORIES (CREATE, UPDATE, DELETE) ----------
  const handleAddWallet = async (wallet: Omit<Wallet, 'id'>) => {
    await withSaving(async () => {
      if (isCloudSynced && sb && familyCtx) {
        await dbAddWallet(sb, familyCtx.familyId, wallet);
        await syncFromCloud();
      } else {
        setState((prev) => {
          const next = structuredClone(prev);
          next.wallets.push({ id: 'w_' + Date.now(), ...wallet });
          return next;
        });
      }
      showToast(`Rekening ${wallet.name} berhasil ditambahkan.`);
    });
  };

  const handleUpdateWallet = async (walletId: string, wallet: Omit<Wallet, 'id'>) => {
    await withSaving(async () => {
      if (isCloudSynced && sb) {
        await dbUpdateWallet(sb, walletId, wallet);
        await syncFromCloud();
      } else {
        setState((prev) => {
          const next = structuredClone(prev);
          const idx = next.wallets.findIndex((w) => w.id === walletId);
          if (idx >= 0) next.wallets[idx] = { id: walletId, ...wallet };
          return next;
        });
      }
      showToast(`Rekening ${wallet.name} diperbarui.`);
    });
  };

  const handleDeleteWallet = (wallet: Wallet) => {
    const usedCount = state.transactions.filter(
      (t) => t.walletId === wallet.id || t.toWalletId === wallet.id
    ).length;
    if (usedCount > 0) {
      showToast(
        `Rekening "${wallet.name}" masih dipakai ${usedCount} transaksi. Hapus/ubah transaksinya dulu.`
      );
      return;
    }
    setPendingDelete({
      title: `Hapus rekening "${wallet.name}"?`,
      detail: `Saldo saat ini ${formatRpPlain(wallet.balance)} (${wallet.type}). Pastikan tidak ada transaksi penting yang masih memakai rekening ini.`,
      onConfirm: async () => {
        await withSaving(async () => {
          if (isCloudSynced && sb) {
            await dbDeleteWallet(sb, wallet.id);
            await syncFromCloud();
          } else {
            setState((prev) => {
              const next = structuredClone(prev);
              next.wallets = next.wallets.filter((w) => w.id !== wallet.id);
              return next;
            });
          }
          showToast(`Rekening ${wallet.name} dihapus.`);
        });
      },
    });
  };

  const handleAddCategory = async (category: string) => {
    await withSaving(async () => {
      if (isCloudSynced && sb && familyCtx) {
        await dbAddCategory(sb, familyCtx.familyId, category);
        await syncFromCloud();
      } else {
        setState((prev) => {
          const next = structuredClone(prev);
          next.categories.push(category);
          return next;
        });
      }
      showToast(`Kategori "${category}" ditambahkan.`);
    });
  };

  const handleRemoveCategory = (category: string) => {
    setPendingDelete({
      title: `Hapus kategori "${category}"?`,
      detail: 'Kategori ini akan dihapus dari daftar pilihan.',
      onConfirm: async () => {
        await withSaving(async () => {
          if (isCloudSynced && sb && familyCtx) {
            await dbDeleteCategory(sb, familyCtx.familyId, category);
            await syncFromCloud();
          } else {
            setState((prev) => {
              const next = structuredClone(prev);
              next.categories = next.categories.filter((c) => c !== category);
              return next;
            });
          }
          showToast(`Kategori "${category}" dihapus.`);
        });
      },
    });
  };

  const handleDeletePreset = (preset: ExpensePreset) => {
    setPendingDelete({
      title: `Hapus contoh "${preset.label}"?`,
      detail: `Kalimat "${preset.text}" akan dihapus.`,
      onConfirm: async () => {
        handleSavePresets(presets.filter((p) => p.id !== preset.id));
      },
    });
  };

  const handleSaveGroqConfig = (cfg: GroqConfig) => {
    localStorage.setItem(GROQ_CFG_KEY, JSON.stringify(cfg));
    setGroqConfig(cfg);
    showToast(
      cfg.endpointUrl || cfg.apiKey ? 'Konfigurasi Groq AI disimpan.' : 'Kembali ke Parser Lokal.'
    );
  };

  const handleSaveSupabaseConfig = (url: string, anonKey: string) => {
    localStorage.setItem(SUPABASE_CFG_KEY, JSON.stringify({ url, anonKey }));
    setSbVersion((v) => v + 1);
    showToast('Koneksi Supabase disimpan. Silakan login lewat nama keluarga di kiri atas.');
  };

  const handleLogout = async () => {
    if (sb) await sb.auth.signOut();
    setUserId(null);
    setUserEmail(null);
    setFamilyCtx(null);
    setAuthOpen(false);
    showToast('Anda telah keluar.');
  };

  const handleResetDemo = () => {
    localStorage.removeItem(GROQ_CFG_KEY);
    setGroqConfig({ endpointUrl: '', apiKey: '' });
    setState(INITIAL_STATE);
    setModal(null);
    setSettingsOpen(false);
    showToast('Data lokal dikembalikan ke awal.');
  };

  const handleManualRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      if (sb && userId) {
        await syncFromCloud();
        showToast('Data berhasil disinkronkan dari Cloud.');
      } else {
        setState(loadState());
        showToast('Tampilan data diperbarui.');
      }
    } catch {
      showToast('Gagal memuat ulang data.');
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div className="desktop-stage">
      <div className="phone-shell">
        <header className="status-bar">
          <span className="status-time">16:47</span>
          <div className="dynamic-island">
            <span
              className="island-dot"
              style={{
                background: isCloudSynced ? '#10b981' : '#f59e0b',
                boxShadow: isCloudSynced ? '0 0 8px #10b981' : '0 0 8px #f59e0b',
              }}
            />
            <span className="island-text">
              {isSaving ? 'Menyimpan...' : isCloudSynced ? 'Cloud Sync' : 'Mode Lokal'}
            </span>
          </div>
          <div className="status-icons">
            <div className="battery-pill">
              <span>88</span>
            </div>
          </div>
        </header>

        <div className="app-topbar">
          <div
            className="family-brand"
            style={{ minWidth: 0, flex: 1 }}
            onClick={() => setAuthOpen(true)}
          >
            <div className="family-avatar-stack">
              <span className="av av-1" style={{ background: '#4f46e5' }}>
                {currentActorName.charAt(0).toUpperCase()}
              </span>
              <span className="av av-2">A</span>
            </div>
            <div className="family-meta" style={{ minWidth: 0 }}>
              <span className="family-label">
                {currentActorName} • {currentRoleLabel}
              </span>
              <h1
                className="family-name"
                style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
              >
                {familyCtx?.familyName ?? 'Nurkamiden'} <ChevronDown size={14} />
              </h1>
            </div>
          </div>
          <div className="topbar-actions" style={{ alignItems: 'center', flexShrink: 0 }}>
            <span className="mobile-sync-pill" onClick={() => setAuthOpen(true)}>
              <span
                className="island-dot"
                style={{
                  background: isSaving ? '#6366f1' : isCloudSynced ? '#10b981' : '#f59e0b',
                  boxShadow: 'none',
                }}
              />
              {isSaving ? 'Proses...' : isCloudSynced ? 'Sync' : sb ? 'Login' : 'Lokal'}
            </span>
            <button
              className="icon-pill"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              title="Refresh Data"
              aria-label="Refresh Data"
            >
              <RefreshCw size={17} className={isRefreshing ? 'spin-icon' : ''} />
            </button>
            <button
              className="icon-pill"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              title="Ganti Tema"
              aria-label="Ganti Tema"
            >
              {theme === 'light' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button
              className="icon-pill"
              onClick={() => setSettingsOpen(true)}
              title="Pengaturan & Rekening"
              aria-label="Pengaturan & Rekening"
            >
              <Settings size={18} />
            </button>
          </div>
        </div>

        <main className="app-viewport">
          {activeTab === 'home' && (
            <HomeView
              state={state}
              hideBalance={hideBalance}
              onToggleBalance={() => setHideBalance((v) => !v)}
              onSwitchTab={setActiveTab}
            />
          )}
          {activeTab === 'finance' && (
            <FinanceView
              state={state}
              hideBalance={hideBalance}
              canEdit={true}
              onOpenTransfer={() => {
                setTransferFrom(state.wallets[0]?.id ?? '');
                setTransferTo(state.wallets[1]?.id ?? '');
                setModal('transfer');
              }}
              onOpenManualTx={openCreateManualTx}
              onEditTransaction={openEditTransaction}
              onDeleteTransaction={handleDeleteTransaction}
              onOpenBudgetModal={openCreateBudget}
              onEditBudget={openEditBudget}
              onDeleteBudget={handleDeleteBudget}
              onOpenAI={() => setAiOpen(true)}
            />
          )}
          {activeTab === 'items' && (
            <TrackedItemsView
              state={state}
              canEdit={true}
              onOpenAddTracked={openCreateTracked}
              onEditTracked={openEditTracked}
              onDeleteTracked={handleDeleteTracked}
            />
          )}
          {activeTab === 'calendar' && (
            <CalendarView
              state={state}
              canEdit={true}
              onOpenAddEvent={openCreateEvent}
              onEditEvent={openEditEvent}
              onDeleteEvent={handleDeleteEvent}
            />
          )}
        </main>

        <nav className="bottom-dock" aria-label="Navigasi Utama">
          <button
            className={`dock-item ${activeTab === 'home' ? 'active' : ''}`}
            onClick={() => setActiveTab('home')}
          >
            <Home size={20} />
            <span>Home</span>
          </button>
          <button
            className={`dock-item ${activeTab === 'finance' ? 'active' : ''}`}
            onClick={() => setActiveTab('finance')}
          >
            <WalletIcon size={20} />
            <span>Keuangan</span>
          </button>

          <button
            className="dock-ai-fab"
            onClick={() => setAiOpen(true)}
            aria-label="AI Catat Pengeluaran"
          >
            <div className="ai-orb">
              <Sparkles size={22} color="#fff" />
            </div>
            <span>Groq AI</span>
          </button>

          <button
            className={`dock-item ${activeTab === 'items' ? 'active' : ''}`}
            onClick={() => setActiveTab('items')}
          >
            <Package size={20} />
            <span>Barang</span>
          </button>
          <button
            className={`dock-item ${activeTab === 'calendar' ? 'active' : ''}`}
            onClick={() => setActiveTab('calendar')}
          >
            <Calendar size={20} />
            <span>Kalender</span>
          </button>
        </nav>

        <AISmartSheet
          isOpen={aiOpen}
          isSaving={isSaving}
          wallets={state.wallets}
          categories={state.categories}
          trackedConfigs={state.trackedConfigs}
          presets={presets}
          groqConfig={groqConfig}
          onClose={() => setAiOpen(false)}
          onConfirm={handleConfirmAIDraft}
          onToast={showToast}
        />

        <SettingsSheet
          isOpen={settingsOpen}
          wallets={state.wallets}
          categories={state.categories}
          presets={presets}
          canAdmin={true}
          isSaving={isSaving}
          groqConfig={groqConfig}
          isCloudSynced={isCloudSynced}
          onClose={() => setSettingsOpen(false)}
          onAddWallet={handleAddWallet}
          onUpdateWallet={handleUpdateWallet}
          onDeleteWallet={handleDeleteWallet}
          onAddCategory={handleAddCategory}
          onRemoveCategory={handleRemoveCategory}
          onDeletePreset={handleDeletePreset}
          onSavePresets={handleSavePresets}
          onSaveGroqConfig={handleSaveGroqConfig}
          onSaveSupabaseConfig={handleSaveSupabaseConfig}
          onResetDemo={handleResetDemo}
          onToast={showToast}
        />

        <AuthSheet
          isOpen={authOpen}
          sb={sb}
          userId={userId}
          userEmail={userEmail}
          familyCtx={familyCtx}
          onClose={() => setAuthOpen(false)}
          onAuthSuccess={syncFromCloud}
          onLogout={handleLogout}
          onToast={showToast}
        />

        {modal && (
          <>
            <div className="sheet-backdrop" onClick={() => setModal(null)} />
            <section className="bottom-sheet">
              <div className="sheet-handle" />
              {modal === 'manualTx' && (
                <>
                  <div className="sheet-header">
                    <div className="sheet-title-wrap">
                      <span className="ai-badge-pill">Form Manual</span>
                      <h2>
                        {editingTx ? 'Edit Transaksi' : 'Catat Pemasukan / Pengeluaran'}
                      </h2>
                    </div>
                    <button className="close-btn" onClick={() => setModal(null)}>
                      ✕
                    </button>
                  </div>
                  <div className="chip-row">
                    <button
                      className={`filter-chip ${manualType === 'expense' ? 'active' : ''}`}
                      onClick={() => setManualType('expense')}
                    >
                      Pengeluaran
                    </button>
                    <button
                      className={`filter-chip ${manualType === 'income' ? 'active' : ''}`}
                      onClick={() => setManualType('income')}
                    >
                      Pemasukan
                    </button>
                  </div>
                  <div className="draft-card">
                    <div className="form-stack">
                      <div className="form-field">
                        <label className="form-label">Keterangan</label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="Misal: Gaji / Beli Susu"
                          value={manualTitle}
                          onChange={(e) => setManualTitle(e.target.value)}
                        />
                      </div>
                      <div className="form-row-2">
                        <div className="form-field">
                          <label className="form-label">Nominal (Rp)</label>
                          <RupiahInput
                            placeholder="100.000"
                            value={manualAmount}
                            onChangeValue={setManualAmount}
                          />
                        </div>
                        <div className="form-field">
                          <label className="form-label">Wallet</label>
                          <select
                            className="form-select"
                            value={manualWallet || activeWalletDefault}
                            onChange={(e) => setManualWallet(e.target.value)}
                          >
                            {state.wallets.map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      {manualType === 'income' ? (
                        <div className="form-field">
                          <label className="form-label">Tanggal</label>
                          <input
                            type="date"
                            className="form-input"
                            value={manualDate}
                            onChange={(e) => setManualDate(e.target.value)}
                          />
                        </div>
                      ) : (
                        <>
                          <div className="form-row-2">
                            <div className="form-field">
                              <label className="form-label">Tanggal</label>
                              <input
                                type="date"
                                className="form-input"
                                value={manualDate}
                                onChange={(e) => setManualDate(e.target.value)}
                              />
                            </div>
                            <div className="form-field">
                              <label className="form-label">Kategori Budget</label>
                              <select
                                className="form-select"
                                value={manualCategory}
                                onChange={(e) => setManualCategory(e.target.value)}
                              >
                                {state.categories.map((cat) => (
                                  <option key={cat} value={cat}>
                                    {cat}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                          <div className={manualTrackedKey ? 'form-row-2' : 'form-field'}>
                            <div className="form-field">
                              <label className="form-label">Barang Dipantau</label>
                              <select
                                className="form-select"
                                value={manualTrackedKey}
                                onChange={(e) => setManualTrackedKey(e.target.value)}
                              >
                                <option value="">Tidak ada</option>
                                {state.trackedConfigs.map((t) => (
                                  <option key={t.key} value={t.key}>
                                    {t.name} ({t.unit})
                                  </option>
                                ))}
                              </select>
                            </div>
                            {manualTrackedKey && (
                              <div className="form-field">
                                <label className="form-label">Jumlah</label>
                                <input
                                  type="number"
                                  className="form-input"
                                  value={manualTrackedQty}
                                  onChange={(e) => setManualTrackedQty(e.target.value)}
                                />
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    className="btn-primary-gradient"
                    style={{ width: '100%', justifyContent: 'center' }}
                    onClick={handleSaveManualTx}
                    disabled={isSaving}
                  >
                    {isSaving
                      ? 'Menyimpan...'
                      : editingTx
                      ? 'Simpan Perubahan'
                      : 'Simpan Transaksi'}
                  </button>
                </>
              )}

              {modal === 'budget' && (
                <>
                  <div className="sheet-header">
                    <div className="sheet-title-wrap">
                      <span className="ai-badge-pill">Perencanaan</span>
                      <h2>{editingBudgetId ? 'Edit Budget' : 'Atur Batas Budget Bulanan'}</h2>
                    </div>
                    <button className="close-btn" onClick={() => setModal(null)}>
                      ✕
                    </button>
                  </div>
                  <div className="draft-card">
                    <div className="form-stack">
                      <div className="form-field">
                        <label className="form-label">Kategori</label>
                        <select
                          className="form-select"
                          value={budgetCategory}
                          onChange={(e) => setBudgetCategory(e.target.value)}
                        >
                          {state.categories.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="form-field">
                        <label className="form-label">Batas Bulanan (Rp)</label>
                        <RupiahInput
                          placeholder="2.000.000"
                          value={budgetLimit}
                          onChangeValue={setBudgetLimit}
                        />
                      </div>
                    </div>
                  </div>
                  <button
                    className="btn-primary-gradient"
                    style={{ width: '100%', justifyContent: 'center' }}
                    onClick={handleSaveBudget}
                    disabled={isSaving}
                  >
                    {isSaving ? 'Menyimpan...' : 'Simpan Budget'}
                  </button>
                </>
              )}

              {modal === 'addTracked' && (
                <>
                  <div className="sheet-header">
                    <div className="sheet-title-wrap">
                      <span className="ai-badge-pill">Pelacak Bulanan</span>
                      <h2>
                        {editingTrackedKey ? 'Edit Barang Penting' : 'Tambah Barang Penting'}
                      </h2>
                    </div>
                    <button className="close-btn" onClick={() => setModal(null)}>
                      ✕
                    </button>
                  </div>
                  <div className="draft-card">
                    <div className="form-stack">
                      <div className="form-field">
                        <label className="form-label">Nama Barang</label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="Misal: Beras / Gas LPG"
                          value={trackedName}
                          onChange={(e) => setTrackedName(e.target.value)}
                        />
                      </div>
                      <div className="form-row-2">
                        <div className="form-field">
                          <label className="form-label">Satuan</label>
                          <input
                            type="text"
                            className="form-input"
                            placeholder="kg / tabung / pack"
                            value={trackedUnit}
                            onChange={(e) => setTrackedUnit(e.target.value)}
                          />
                        </div>
                        <div className="form-field">
                          <label className="form-label">Ikon Emoji</label>
                          <input
                            type="text"
                            className="form-input"
                            style={{ textAlign: 'center' }}
                            value={trackedIcon}
                            onChange={(e) => setTrackedIcon(e.target.value)}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                  <button
                    className="btn-primary-gradient"
                    style={{ width: '100%', justifyContent: 'center' }}
                    onClick={handleSaveTrackedItem}
                    disabled={isSaving}
                  >
                    {isSaving
                      ? 'Menyimpan...'
                      : editingTrackedKey
                      ? 'Simpan Perubahan'
                      : '+ Tambahkan ke Pelacak'}
                  </button>
                </>
              )}

              {modal === 'addEvent' && (
                <>
                  <div className="sheet-header">
                    <div className="sheet-title-wrap">
                      <span className="ai-badge-pill">Kalender Keluarga</span>
                      <h2>{editingEventId ? 'Edit Agenda' : 'Tambah Agenda Manual'}</h2>
                    </div>
                    <button className="close-btn" onClick={() => setModal(null)}>
                      ✕
                    </button>
                  </div>
                  <div className="draft-card">
                    <div className="form-stack">
                      <div className="form-row-2">
                        <div className="form-field">
                          <label className="form-label">Tanggal</label>
                          <input
                            type="date"
                            className="form-input"
                            value={eventDate}
                            onChange={(e) => setEventDate(e.target.value)}
                          />
                        </div>
                        <div className="form-field">
                          <label className="form-label">Diulang Setiap</label>
                          <select
                            className="form-select"
                            value={eventRepeat}
                            onChange={(e) => setEventRepeat(e.target.value as RepeatInterval)}
                          >
                            <option value="none">Sekali saja</option>
                            <option value="monthly">1 Bulan</option>
                            <option value="quarterly">3 Bulan</option>
                            <option value="yearly">1 Tahun</option>
                          </select>
                        </div>
                      </div>
                      <div className="form-field">
                        <label className="form-label">Agenda</label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="Misal: Imunisasi / Bayar Wifi / Pajak"
                          value={eventTitle}
                          onChange={(e) => setEventTitle(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                  <button
                    className="btn-primary-gradient"
                    style={{ width: '100%', justifyContent: 'center' }}
                    onClick={handleSaveEvent}
                    disabled={isSaving}
                  >
                    {isSaving
                      ? 'Menyimpan...'
                      : editingEventId
                      ? 'Simpan Perubahan'
                      : 'Simpan ke Kalender'}
                  </button>
                </>
              )}

              {modal === 'transfer' && (
                <>
                  <div className="sheet-header">
                    <div className="sheet-title-wrap">
                      <span className="ai-badge-pill">Non-Expense</span>
                      <h2>Transfer Antar-Wallet</h2>
                    </div>
                    <button className="close-btn" onClick={() => setModal(null)}>
                      ✕
                    </button>
                  </div>
                  <p className="sheet-hint">
                    Transfer antar-wallet tidak dihitung sebagai pemasukan atau pengeluaran.
                  </p>
                  <div className="draft-card">
                    <div className="form-stack">
                      <div className="form-row-2">
                        <div className="form-field">
                          <label className="form-label">Dari Wallet</label>
                          <select
                            className="form-select"
                            value={transferFrom || state.wallets[0]?.id || ''}
                            onChange={(e) => setTransferFrom(e.target.value)}
                          >
                            {state.wallets.map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="form-field">
                          <label className="form-label">Ke Wallet</label>
                          <select
                            className="form-select"
                            value={transferTo || state.wallets[1]?.id || ''}
                            onChange={(e) => setTransferTo(e.target.value)}
                          >
                            {state.wallets.map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div className="form-field">
                        <label className="form-label">Nominal Transfer (Rp)</label>
                        <RupiahInput
                          placeholder="1.000.000"
                          value={transferAmount}
                          onChangeValue={setTransferAmount}
                        />
                      </div>
                    </div>
                  </div>
                  <button
                    className="btn-primary-gradient"
                    style={{ width: '100%', justifyContent: 'center' }}
                    onClick={handleExecuteTransfer}
                    disabled={isSaving}
                  >
                    {isSaving ? 'Memproses...' : 'Konfirmasi Transfer'}
                  </button>
                </>
              )}
            </section>
          </>
        )}

        {pendingDelete && (
          <>
            <div
              className="sheet-backdrop"
              style={{ zIndex: 65 }}
              onClick={() => !isSaving && setPendingDelete(null)}
            />
            <section
              className="bottom-sheet"
              style={{ zIndex: 70 }}
              aria-label="Konfirmasi Hapus"
            >
              <div className="sheet-handle" />
              <div className="sheet-header">
                <div className="sheet-title-wrap">
                  <span
                    className="ai-badge-pill"
                    style={{ background: 'var(--accent-rose)' }}
                  >
                    Konfirmasi Hapus
                  </span>
                  <h2>{pendingDelete.title}</h2>
                </div>
                <button
                  className="close-btn"
                  disabled={isSaving}
                  onClick={() => setPendingDelete(null)}
                >
                  ✕
                </button>
              </div>
              <p className="sheet-hint">{pendingDelete.detail}</p>
              <div className="confirm-actions">
                <button
                  className="btn-secondary"
                  disabled={isSaving}
                  onClick={() => setPendingDelete(null)}
                >
                  Batal
                </button>
                <button
                  className="btn-primary-gradient"
                  style={{
                    justifyContent: 'center',
                    background: 'var(--accent-rose)',
                    boxShadow: '0 6px 16px -4px rgba(244, 63, 94, 0.45)',
                  }}
                  disabled={isSaving}
                  onClick={async () => {
                    await pendingDelete.onConfirm();
                    setPendingDelete(null);
                  }}
                >
                  {isSaving ? 'Menghapus...' : 'Ya, Hapus'}
                </button>
              </div>
            </section>
          </>
        )}

        {toast && <div className="toast">{toast}</div>}
      </div>
    </div>
  );
}
