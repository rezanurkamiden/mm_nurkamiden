import { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  Home,
  Moon,
  Package,
  Settings,
  Sparkles,
  Sun,
  Wallet as WalletIcon,
} from 'lucide-react';
import {
  AIDraft,
  FamilyHubState,
  TabId,
  TrackedItemPurchase,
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
import { GroqConfig } from './services/aiParser';
import { getSupabaseClient } from './services/supabaseClient';
import {
  dbAddCalendarEvent,
  dbAddCategory,
  dbAddTrackedConfig,
  dbAddTransactionAndUpdateWallets,
  dbAddWallet,
  dbDeleteCategory,
  dbUpsertBudget,
  FamilyContext,
  fetchFamilyState,
  getMyFamilyContext,
} from './services/supabaseSync';
import { formatRpPlain } from './utils/format';

type ModalType =
  | 'transfer'
  | 'manualTx'
  | 'budget'
  | 'addTracked'
  | 'addEvent'
  | null;

const GROQ_CFG_KEY = 'family_hub_groq_cfg_v1';
const SUPABASE_CFG_KEY = 'family_hub_supabase_cfg_v1';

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

  // Supabase Auth & Realtime state
  const [sbVersion, setSbVersion] = useState(0);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [familyCtx, setFamilyCtx] = useState<FamilyContext | null>(null);

  const [groqConfig, setGroqConfig] = useState<GroqConfig>(() => {
    try {
      const raw = localStorage.getItem(GROQ_CFG_KEY);
      return raw ? (JSON.parse(raw) as GroqConfig) : { endpointUrl: '', apiKey: '' };
    } catch {
      return { endpointUrl: '', apiKey: '' };
    }
  });

  // Transfer form
  const [transferFrom, setTransferFrom] = useState('');
  const [transferTo, setTransferTo] = useState('');
  const [transferAmount, setTransferAmount] = useState('1000000');

  // Manual Transaction form
  const [manualType, setManualType] = useState<'income' | 'expense'>('expense');
  const [manualTitle, setManualTitle] = useState('');
  const [manualAmount, setManualAmount] = useState('');
  const [manualCategory, setManualCategory] = useState('Kebutuhan Anak');
  const [manualWallet, setManualWallet] = useState('');
  const [manualTrackedKey, setManualTrackedKey] = useState('');
  const [manualTrackedQty, setManualTrackedQty] = useState('1');

  // Budget form
  const [budgetCategory, setBudgetCategory] = useState('Kebutuhan Anak');
  const [budgetLimit, setBudgetLimit] = useState('2000000');

  // Add Tracked Item form
  const [trackedName, setTrackedName] = useState('');
  const [trackedUnit, setTrackedUnit] = useState('pack');
  const [trackedIcon, setTrackedIcon] = useState('🛒');

  const todayStr = new Date().toISOString().slice(0, 10);
  // Add Calendar Event form
  const [eventDate, setEventDate] = useState(todayStr);
  const [eventTitle, setEventTitle] = useState('');

  const sb = getSupabaseClient();
  const isCloudSynced = Boolean(sb && userId && familyCtx);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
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

  // Supabase Realtime listener for instant sync between Ayah & Ibu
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

  // Persist local state only when in local mode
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

  const handleConfirmAIDraft = async (draft: AIDraft) => {
    if (!draft.walletId) return;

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
      await dbAddTransactionAndUpdateWallets(
        sb,
        familyCtx.familyId,
        userId,
        {
          title: newTxTitle,
          category: draft.category,
          type: 'expense',
          amount: draft.totalAmount,
          walletId: draft.walletId,
          date: draft.date,
          by: currentActorName,
          source: 'Groq AI',
          merchant: draft.merchant,
          trackedItems: trackedItems.length ? trackedItems : undefined,
        },
        [{ id: draft.walletId, newBalance }]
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
        });
      }
      await syncFromCloud();
    } else {
      setState((prev) => {
        const next = structuredClone(prev);
        const w = next.wallets.find((x) => x.id === draft.walletId);
        if (w) w.balance -= draft.totalAmount;
        next.transactions.unshift({
          id: 't_' + Date.now(),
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
          });
        }
        return next;
      });
    }

    setAiOpen(false);
    showToast('Pengeluaran tersimpan & Kalender otomatis diperbarui!');
  };

  const handleSaveManualTx = async () => {
    const amt = parseInt(manualAmount.replace(/\D/g, ''), 10);
    const walletId = manualWallet || activeWalletDefault;
    if (!manualTitle.trim() || !amt || amt <= 0 || !walletId) {
      showToast('Isi keterangan, nominal, dan wallet yang valid.');
      return;
    }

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

    const w = state.wallets.find((x) => x.id === walletId);
    const newBalance = (w?.balance ?? 0) + (manualType === 'income' ? amt : -amt);

    if (isCloudSynced && sb && userId && familyCtx) {
      await dbAddTransactionAndUpdateWallets(
        sb,
        familyCtx.familyId,
        userId,
        {
          title: manualTitle.trim(),
          category: manualType === 'income' ? 'Income' : manualCategory,
          type: manualType,
          amount: amt,
          walletId,
          date: todayStr,
          by: currentActorName,
          source: 'Manual',
          merchant: 'Manual Entry',
          trackedItems,
        },
        [{ id: walletId, newBalance }]
      );
      if (autoCalEvent) {
        await dbAddCalendarEvent(sb, familyCtx.familyId, {
          date: todayStr,
          title: autoCalEvent.title,
          tag: autoCalEvent.tag,
          color: autoCalEvent.color,
          autoGenerated: true,
        });
      }
      await syncFromCloud();
    } else {
      setState((prev) => {
        const next = structuredClone(prev);
        const targetW = next.wallets.find((x) => x.id === walletId);
        if (targetW) targetW.balance = newBalance;
        if (autoCalEvent) {
          next.calendarEvents.unshift({
            id: 'c_' + Date.now(),
            date: todayStr,
            title: autoCalEvent.title,
            tag: autoCalEvent.tag,
            color: autoCalEvent.color,
            autoGenerated: true,
          });
        }
        next.transactions.unshift({
          id: 't_' + Date.now(),
          title: manualTitle.trim(),
          category: manualType === 'income' ? 'Income' : manualCategory,
          type: manualType,
          amount: amt,
          walletId,
          date: todayStr,
          by: currentActorName,
          source: 'Manual',
          merchant: 'Manual Entry',
          trackedItems,
        });
        return next;
      });
    }

    setManualTitle('');
    setManualAmount('');
    setManualTrackedKey('');
    setModal(null);
    showToast('Transaksi manual berhasil disimpan.');
  };

  const handleSaveBudget = async () => {
    const lim = parseInt(budgetLimit.replace(/\D/g, ''), 10);
    if (!lim || lim <= 0) {
      showToast('Masukkan nominal batas budget yang valid.');
      return;
    }
    const existing = state.budgets.find((b) => b.category === budgetCategory);
    if (isCloudSynced && sb && familyCtx) {
      await dbUpsertBudget(sb, familyCtx.familyId, budgetCategory, lim, existing?.id);
      await syncFromCloud();
    } else {
      setState((prev) => {
        const next = structuredClone(prev);
        const ex = next.budgets.find((b) => b.category === budgetCategory);
        if (ex) ex.limit = lim;
        else next.budgets.push({ id: 'b_' + Date.now(), category: budgetCategory, limit: lim, color: 'fill-indigo' });
        return next;
      });
    }
    setModal(null);
    showToast(`Budget ${budgetCategory} diperbarui ke ${formatRpPlain(lim)}.`);
  };

  const handleAddTrackedItem = async () => {
    if (!trackedName.trim()) {
      showToast('Masukkan nama barang yang ingin dipantau.');
      return;
    }
    const key = trackedName.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
    const newCfg = {
      key,
      name: trackedName.trim(),
      unit: trackedUnit.trim() || 'pcs',
      icon: trackedIcon || '🛒',
      autoCalendar: true,
    };
    if (isCloudSynced && sb && familyCtx) {
      await dbAddTrackedConfig(sb, familyCtx.familyId, newCfg);
      await syncFromCloud();
    } else {
      setState((prev) => {
        const next = structuredClone(prev);
        next.trackedConfigs.push(newCfg);
        return next;
      });
    }
    setTrackedName('');
    setModal(null);
    showToast('Barang baru ditambahkan ke pelacak bulanan.');
  };

  const handleAddEvent = async () => {
    if (!eventTitle.trim()) {
      showToast('Masukkan judul agenda keluarga.');
      return;
    }
    if (isCloudSynced && sb && familyCtx) {
      await dbAddCalendarEvent(sb, familyCtx.familyId, {
        date: eventDate,
        title: eventTitle.trim(),
        tag: 'Keluarga',
        color: 'pill-indigo',
        autoGenerated: false,
      });
      await syncFromCloud();
    } else {
      setState((prev) => {
        const next = structuredClone(prev);
        next.calendarEvents.unshift({
          id: 'c_' + Date.now(),
          date: eventDate,
          title: eventTitle.trim(),
          tag: 'Keluarga',
          color: 'pill-indigo',
          autoGenerated: false,
        });
        return next;
      });
    }
    setEventTitle('');
    setModal(null);
    showToast('Agenda ditambahkan ke Kalender Keluarga.');
  };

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
  };

  const handleAddWallet = async (wallet: Omit<Wallet, 'id'>) => {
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
  };

  const handleAddCategory = async (category: string) => {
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
    showToast(`Kategori "${category}" ditambahkan & siap dipakai AI.`);
  };

  const handleRemoveCategory = async (category: string) => {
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
    showToast('Data demo lokal dikembalikan ke awal.');
  };

  return (
    <div className="desktop-stage">
      <div className="phone-shell">
        <header className="status-bar">
          <span className="status-time">13:35</span>
          <div className="dynamic-island">
            <span
              className="island-dot"
              style={{
                background: isCloudSynced ? '#10b981' : '#f59e0b',
                boxShadow: isCloudSynced ? '0 0 8px #10b981' : '0 0 8px #f59e0b',
              }}
            />
            <span className="island-text">
              {isCloudSynced ? 'Cloud Sync' : 'Mode Lokal'}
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
              <h1 className="family-name" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {familyCtx?.familyName ?? 'Nurkamiden'} <ChevronDown size={14} />
              </h1>
            </div>
          </div>
          <div className="topbar-actions" style={{ alignItems: 'center', flexShrink: 0 }}>
            <span className="mobile-sync-pill" onClick={() => setAuthOpen(true)}>
              <span
                className="island-dot"
                style={{
                  background: isCloudSynced ? '#10b981' : '#f59e0b',
                  boxShadow: 'none',
                }}
              />
              {isCloudSynced ? 'Sync' : sb ? 'Login' : 'Lokal'}
            </span>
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
              onOpenAI={() => setAiOpen(true)}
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
              onOpenManualTx={() => {
                setManualWallet(state.wallets[0]?.id ?? '');
                setModal('manualTx');
              }}
              onOpenBudgetModal={() => setModal('budget')}
              onOpenAI={() => setAiOpen(true)}
            />
          )}
          {activeTab === 'items' && (
            <TrackedItemsView
              state={state}
              canEdit={true}
              onOpenAddTracked={() => setModal('addTracked')}
            />
          )}
          {activeTab === 'calendar' && (
            <CalendarView
              state={state}
              canEdit={true}
              onOpenAddEvent={() => setModal('addEvent')}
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
          wallets={state.wallets}
          categories={state.categories}
          trackedConfigs={state.trackedConfigs}
          groqConfig={groqConfig}
          onClose={() => setAiOpen(false)}
          onConfirm={handleConfirmAIDraft}
          onToast={showToast}
        />

        <SettingsSheet
          isOpen={settingsOpen}
          wallets={state.wallets}
          categories={state.categories}
          canAdmin={true}
          groqConfig={groqConfig}
          isCloudSynced={isCloudSynced}
          onClose={() => setSettingsOpen(false)}
          onAddWallet={handleAddWallet}
          onAddCategory={handleAddCategory}
          onRemoveCategory={handleRemoveCategory}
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
                      <h2>Catat Pemasukan / Pengeluaran</h2>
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
                          <input
                            type="number"
                            className="form-input"
                            placeholder="100000"
                            value={manualAmount}
                            onChange={(e) => setManualAmount(e.target.value)}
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
                      {manualType === 'expense' && (
                        <>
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
                  >
                    Simpan Transaksi
                  </button>
                </>
              )}

              {modal === 'budget' && (
                <>
                  <div className="sheet-header">
                    <div className="sheet-title-wrap">
                      <span className="ai-badge-pill">Perencanaan</span>
                      <h2>Atur Batas Budget Bulanan</h2>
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
                        <input
                          type="number"
                          className="form-input"
                          value={budgetLimit}
                          onChange={(e) => setBudgetLimit(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                  <button
                    className="btn-primary-gradient"
                    style={{ width: '100%', justifyContent: 'center' }}
                    onClick={handleSaveBudget}
                  >
                    Simpan Budget
                  </button>
                </>
              )}

              {modal === 'addTracked' && (
                <>
                  <div className="sheet-header">
                    <div className="sheet-title-wrap">
                      <span className="ai-badge-pill">Pelacak Bulanan</span>
                      <h2>Tambah Barang Penting</h2>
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
                    onClick={handleAddTrackedItem}
                  >
                    + Tambahkan ke Pelacak
                  </button>
                </>
              )}

              {modal === 'addEvent' && (
                <>
                  <div className="sheet-header">
                    <div className="sheet-title-wrap">
                      <span className="ai-badge-pill">Kalender Keluarga</span>
                      <h2>Tambah Agenda Manual</h2>
                    </div>
                    <button className="close-btn" onClick={() => setModal(null)}>
                      ✕
                    </button>
                  </div>
                  <div className="draft-card">
                    <div className="form-stack">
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
                        <label className="form-label">Agenda</label>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="Misal: Imunisasi / Bayar Wifi"
                          value={eventTitle}
                          onChange={(e) => setEventTitle(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                  <button
                    className="btn-primary-gradient"
                    style={{ width: '100%', justifyContent: 'center' }}
                    onClick={handleAddEvent}
                  >
                    Simpan ke Kalender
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
                        <input
                          type="number"
                          className="form-input"
                          value={transferAmount}
                          onChange={(e) => setTransferAmount(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                  <button
                    className="btn-primary-gradient"
                    style={{ width: '100%', justifyContent: 'center' }}
                    onClick={handleExecuteTransfer}
                  >
                    Konfirmasi Transfer
                  </button>
                </>
              )}
            </section>
          </>
        )}

        {toast && <div className="toast">{toast}</div>}
      </div>
    </div>
  );
}
