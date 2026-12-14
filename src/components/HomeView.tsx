import React from 'react';
import { Calendar, Eye, EyeOff } from 'lucide-react';
import { FamilyHubState, TabId } from '../types/familyHub';
import { formatRp, formatRpPlain } from '../utils/format';

interface HomeViewProps {
  state: FamilyHubState;
  hideBalance: boolean;
  onToggleBalance: () => void;
  onSwitchTab: (tab: TabId) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  state,
  hideBalance,
  onToggleBalance,
  onSwitchTab,
}) => {
  const liquidBalance = state.wallets
    .filter((w) => !w.isSavings)
    .reduce((acc, w) => acc + w.balance, 0);

  const currentMonth = new Date().toISOString().slice(0, 7);

  const monthlyIncome = state.transactions
    .filter((t) => t.type === 'income' && t.date.startsWith(currentMonth))
    .reduce((acc, t) => acc + t.amount, 0);

  const monthlyExpense = state.transactions
    .filter((t) => t.type === 'expense' && t.date.startsWith(currentMonth))
    .reduce((acc, t) => acc + t.amount, 0);

  const totalBudget = state.budgets.reduce((acc, b) => acc + b.limit, 0);
  const budgetPct = totalBudget
    ? Math.min(100, Math.round((monthlyExpense / totalBudget) * 100))
    : 0;

  // Hitung total pembelian barang penting bulan ini
  const trackedSummary = (state.trackedConfigs ?? []).map((cfg) => {
    let totalQty = 0;
    let totalAmount = 0;
    state.transactions.forEach((tx) => {
      if (tx.date.startsWith(currentMonth) && tx.trackedItems) {
        tx.trackedItems.forEach((ti) => {
          if (ti.itemKey === cfg.key) {
            totalQty += ti.qty;
            totalAmount += tx.trackedItems!.length === 1 ? tx.amount : ti.amount;
          }
        });
      }
    });
    return { ...cfg, totalQty, totalAmount };
  });

  const getWalletName = (id: string) =>
    state.wallets.find((w) => w.id === id)?.name ?? 'Wallet';

  const todayLabel = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <>
      <div
        className="quick-ai-bar"
        onClick={() => onSwitchTab('calendar')}
        role="button"
        tabIndex={0}
        style={{ justifyContent: 'space-between', padding: '10px 14px' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <div className="quick-ai-spark" style={{ background: 'rgba(79, 70, 229, 0.12)', color: 'var(--accent-indigo)' }}>
            <Calendar size={16} />
          </div>
          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
            {todayLabel}
          </span>
        </div>
        <span className="quick-ai-tag">Hari Ini</span>
      </div>

      <section className="hero-card">
        <div className="hero-top">
          <span className="hero-label">Saldo Wallet Aktif (Non-Tabungan)</span>
          <button
            className="eye-btn"
            onClick={onToggleBalance}
            aria-label="Sembunyikan atau tampilkan saldo"
          >
            {hideBalance ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>
        <div className="hero-balance">{formatRp(liquidBalance, hideBalance)}</div>
        <div className="hero-stats">
          <div className="hero-stat-item">
            <span>Pemasukan Bulan Ini</span>
            <strong className="stat-up">+{formatRp(monthlyIncome, hideBalance)}</strong>
          </div>
          <div className="hero-stat-item">
            <span>Pengeluaran Bulan Ini</span>
            <strong className="stat-down">-{formatRp(monthlyExpense, hideBalance)}</strong>
          </div>
        </div>
      </section>

      {/* Budget Overview */}
      <div className="bento-card" onClick={() => onSwitchTab('finance')} style={{ cursor: 'pointer' }}>
        <div className="card-kicker">
          <span>Sisa Budget Bulan Ini</span>
          <span className={`pill ${budgetPct > 85 ? 'pill-rose' : 'pill-indigo'}`}>
            Terpakai {budgetPct}%
          </span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <div className="big-metric">
            {formatRp(Math.max(0, totalBudget - monthlyExpense), hideBalance)}
          </div>
          <span className="sub-metric">dari {formatRpPlain(totalBudget)}</span>
        </div>
        <div className="progress-track">
          <div
            className={`progress-fill ${budgetPct > 85 ? 'fill-rose' : 'fill-emerald'}`}
            style={{ width: `${budgetPct}%` }}
          />
        </div>
      </div>

      {/* Ringkasan Barang Penting / Bulan */}
      <div className="section-header">
        <h2 className="section-title">Pembelian Penting Bulan Ini</h2>
        <button className="section-link" onClick={() => onSwitchTab('items')}>
          Detail
        </button>
      </div>
      {trackedSummary.length > 0 ? (
        <div className="bento-grid-2">
          {trackedSummary.slice(0, 4).map((item) => (
            <div
              className="bento-card"
              key={item.key}
              onClick={() => onSwitchTab('items')}
              style={{ cursor: 'pointer' }}
            >
              <div className="card-kicker">
                <span>
                  {item.icon} {item.name}
                </span>
              </div>
              <div className="big-metric">
                {item.totalQty} {item.unit}
              </div>
              <div className="sub-metric">{formatRpPlain(item.totalAmount)}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bento-card" onClick={() => onSwitchTab('items')} style={{ cursor: 'pointer' }}>
          <p className="sub-metric">
            Belum ada barang dipantau (misal Susu, Pampers, Aqua, Token). Ketuk untuk menambah.
          </p>
        </div>
      )}

      {/* Kalender Otomatis Preview */}
      <div className="section-header">
        <h2 className="section-title">Kalender Keluarga (Otomatis)</h2>
        <button className="section-link" onClick={() => onSwitchTab('calendar')}>
          Buka Kalender
        </button>
      </div>
      <div className="bento-card">
        {state.calendarEvents.length > 0 ? (
          <div className="list-stack">
            {state.calendarEvents.slice(0, 3).map((ev) => (
              <div className="list-row" key={ev.id}>
                <div className="row-icon">📅</div>
                <div className="row-main">
                  <div className="row-title">{ev.title}</div>
                  <div className="row-sub">
                    {ev.date} {ev.autoGenerated ? '• Otomatis' : ''}
                  </div>
                </div>
                <span className={`pill ${ev.color}`}>{ev.tag}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="sub-metric">Belum ada agenda atau catatan pembelian.</p>
        )}
      </div>

      {/* Transaksi Terbaru */}
      <div className="section-header">
        <h2 className="section-title">Transaksi Terbaru</h2>
        <button className="section-link" onClick={() => onSwitchTab('finance')}>
          Semua
        </button>
      </div>
      <div className="bento-card">
        {state.transactions.length > 0 ? (
          <div className="list-stack">
            {state.transactions.slice(0, 3).map((tx) => {
              const icon = tx.type === 'income' ? '💰' : tx.type === 'transfer' ? '🔁' : '🧾';
              const sign = tx.type === 'income' ? '+' : tx.type === 'transfer' ? '⇄ ' : '-';
              const cls =
                tx.type === 'income'
                  ? 'amount-income'
                  : tx.type === 'transfer'
                  ? 'amount-transfer'
                  : 'amount-expense';
              return (
                <div className="list-row" key={tx.id}>
                  <div className="row-icon">{icon}</div>
                  <div className="row-main">
                    <div className="row-title">{tx.title}</div>
                    <div className="row-sub">
                      {getWalletName(tx.walletId)} • {tx.by} ({tx.source})
                    </div>
                  </div>
                  <div className="row-right">
                    <div className={`row-amount ${cls}`}>
                      {sign}
                      {formatRpPlain(tx.amount)}
                    </div>
                    <div className="row-sub">{tx.date}</div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="sub-metric">Belum ada transaksi. Ketuk Groq AI untuk mulai mencatat.</p>
        )}
      </div>
    </>
  );
};
