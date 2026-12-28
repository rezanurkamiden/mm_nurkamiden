import React, { useState } from 'react';
import { Calendar, Eye, EyeOff } from 'lucide-react';
import { FamilyHubState, TabId } from '../types/familyHub';
import { formatRp, formatRpPlain } from '../utils/format';

interface HomeViewProps {
  state: FamilyHubState;
  hideBalance: boolean;
  onToggleBalance: () => void;
  onSwitchTab: (tab: TabId) => void;
}

const CHART_COLORS = ['#4f46e5', '#06b6d4', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6'];

function getPreviousMonthPrefix(now: Date): string {
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
}

export const HomeView: React.FC<HomeViewProps> = ({
  state,
  hideBalance,
  onToggleBalance,
  onSwitchTab,
}) => {
  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const prevMonth = getPreviousMonthPrefix(now);

  const liquidBalance = state.wallets
    .filter((w) => !w.isSavings)
    .reduce((acc, w) => acc + w.balance, 0);

  const monthlyIncome = state.transactions
    .filter((t) => t.type === 'income' && t.date.startsWith(currentMonth))
    .reduce((acc, t) => acc + t.amount, 0);

  const monthlyExpense = state.transactions
    .filter((t) => t.type === 'expense' && t.date.startsWith(currentMonth))
    .reduce((acc, t) => acc + t.amount, 0);

  const prevIncome = state.transactions
    .filter((t) => t.type === 'income' && t.date.startsWith(prevMonth))
    .reduce((acc, t) => acc + t.amount, 0);

  const prevExpense = state.transactions
    .filter((t) => t.type === 'expense' && t.date.startsWith(prevMonth))
    .reduce((acc, t) => acc + t.amount, 0);

  const renderMomDelta = (curr: number, prev: number, isExpense: boolean) => {
    if (prev === 0 && curr === 0) {
      return <span style={{ fontSize: 10, opacity: 0.72 }}>Blm ada data bln lalu</span>;
    }
    if (prev === 0) {
      return <span style={{ fontSize: 10, opacity: 0.85 }}>Baru bulan ini</span>;
    }
    const diff = curr - prev;
    const pct = Math.round((Math.abs(diff) / prev) * 100);
    if (diff === 0) {
      return <span style={{ fontSize: 10, opacity: 0.8 }}>Sama dgn bln lalu</span>;
    }
    const isUp = diff > 0;
    const arrow = isUp ? '▲' : '▼';
    const label = isUp ? `Naik ${pct}%` : `Turun ${pct}%`;
    // Untuk pengeluaran: turun = hijau (#6ee7b7), naik = merah muda (#fda4af)
    // Untuk pemasukan: naik = hijau (#6ee7b7), turun = merah muda (#fda4af)
    const good = isExpense ? !isUp : isUp;
    return (
      <span style={{ fontSize: 10.5, fontWeight: 700, color: good ? '#6ee7b7' : '#fda4af' }}>
        {arrow} {label} vs bln lalu
      </span>
    );
  };

  const totalBudget = state.budgets.reduce((acc, b) => acc + b.limit, 0);
  const budgetPct = totalBudget
    ? Math.min(100, Math.round((monthlyExpense / totalBudget) * 100))
    : 0;

  // Data Chart 1: Pengeluaran Per Hari (14 hari terakhir)
  const dailyData = Array.from({ length: 14 }, (_, idx) => {
    const d = new Date(now);
    d.setDate(now.getDate() - (13 - idx));
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    const total = state.transactions
      .filter((t) => t.type === 'expense' && t.date === dateStr)
      .reduce((acc, t) => acc + t.amount, 0);
    return {
      dateStr,
      dayNum: String(d.getDate()),
      label: d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }),
      total,
    };
  });

  const [selectedDayIdx, setSelectedDayIdx] = useState(13);
  const maxDaily = Math.max(1, ...dailyData.map((d) => d.total));
  const sum14Days = dailyData.reduce((s, d) => s + d.total, 0);
  const avgDaily = Math.round(sum14Days / 14);
  const activeDay = dailyData[selectedDayIdx] ?? dailyData[13];

  // Data Chart 2: Pengeluaran per Kategori Bulan Ini
  const categoryMap = new Map<string, number>();
  state.transactions
    .filter((t) => t.type === 'expense' && t.date.startsWith(currentMonth))
    .forEach((t) => {
      categoryMap.set(t.category, (categoryMap.get(t.category) ?? 0) + t.amount);
    });

  const categoryBreakdown = Array.from(categoryMap.entries())
    .map(([name, amount], idx) => ({
      name,
      amount,
      pct: monthlyExpense > 0 ? Math.round((amount / monthlyExpense) * 100) : 0,
      color: CHART_COLORS[idx % CHART_COLORS.length],
    }))
    .sort((a, b) => b.amount - a.amount);

  // SVG Donut segments
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  let cumulativeOffset = 0;

  const todayLabel = now.toLocaleDateString('id-ID', {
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
          <div
            className="quick-ai-spark"
            style={{ background: 'rgba(79, 70, 229, 0.12)', color: 'var(--accent-indigo)' }}
          >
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
            <span>Pemasukan Bln Ini</span>
            <strong className="stat-up">+{formatRp(monthlyIncome, hideBalance)}</strong>
            <div style={{ marginTop: 2 }}>{renderMomDelta(monthlyIncome, prevIncome, false)}</div>
          </div>
          <div className="hero-stat-item">
            <span>Pengeluaran Bln Ini</span>
            <strong className="stat-down">-{formatRp(monthlyExpense, hideBalance)}</strong>
            <div style={{ marginTop: 2 }}>{renderMomDelta(monthlyExpense, prevExpense, true)}</div>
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

      {/* Chart 1: Pengeluaran Per Hari (14 Hari Terakhir) */}
      <div className="bento-card">
        <div className="card-kicker">
          <span>📊 Pengeluaran Per Hari (14 Hari)</span>
          <span className="pill pill-indigo">Avg {formatRp(avgDaily, hideBalance)}/hr</span>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            marginBottom: 10,
          }}
        >
          <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>
            {activeDay.label}
          </span>
          <strong style={{ fontSize: 15, color: 'var(--accent-indigo)' }}>
            {formatRp(activeDay.total, hideBalance)}
          </strong>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(14, minmax(0, 1fr))',
            gap: 4,
            alignItems: 'end',
            height: 112,
            paddingTop: 8,
          }}
        >
          {dailyData.map((d, idx) => {
            const pct = d.total > 0 ? Math.max(10, Math.round((d.total / maxDaily) * 100)) : 4;
            const isSelected = idx === selectedDayIdx;
            return (
              <button
                key={d.dateStr}
                type="button"
                onClick={() => setSelectedDayIdx(idx)}
                style={{
                  border: 'none',
                  background: 'none',
                  padding: 0,
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-end',
                  alignItems: 'center',
                  gap: 4,
                  cursor: 'pointer',
                }}
                aria-label={`${d.label}: ${formatRpPlain(d.total)}`}
              >
                <div
                  style={{
                    width: '100%',
                    height: `${pct}%`,
                    borderRadius: 6,
                    background: isSelected
                      ? 'var(--grad-ai)'
                      : d.total > 0
                      ? 'rgba(79, 70, 229, 0.32)'
                      : 'var(--bg-card-subtle)',
                    transition: 'height 0.25s ease, background 0.2s ease',
                  }}
                />
                <span
                  style={{
                    fontSize: 9,
                    fontWeight: isSelected ? 800 : 600,
                    color: isSelected ? 'var(--accent-indigo)' : 'var(--text-muted)',
                  }}
                >
                  {d.dayNum}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Chart 2: Distribusi Pengeluaran per Kategori */}
      <div className="bento-card">
        <div className="card-kicker">
          <span>🍩 Pengeluaran per Kategori (Bln Ini)</span>
          <span className="pill pill-cyan">{categoryBreakdown.length} Kategori</span>
        </div>

        {categoryBreakdown.length > 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <svg width="96" height="96" viewBox="0 0 96 96" style={{ flexShrink: 0 }}>
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="transparent"
                stroke="var(--bg-card-subtle)"
                strokeWidth="12"
              />
              {categoryBreakdown.map((cat) => {
                const segLength =
                  monthlyExpense > 0 ? (cat.amount / monthlyExpense) * circumference : 0;
                const dashArray = `${segLength} ${circumference - segLength}`;
                const dashOffset = -cumulativeOffset;
                cumulativeOffset += segLength;
                return (
                  <circle
                    key={cat.name}
                    cx="48"
                    cy="48"
                    r={radius}
                    fill="transparent"
                    stroke={cat.color}
                    strokeWidth="12"
                    strokeDasharray={dashArray}
                    strokeDashoffset={dashOffset}
                    transform="rotate(-90 48 48)"
                  />
                );
              })}
              <text
                x="48"
                y="45"
                textAnchor="middle"
                fontSize="9"
                fontWeight="700"
                fill="var(--text-muted)"
              >
                TOTAL
              </text>
              <text
                x="48"
                y="57"
                textAnchor="middle"
                fontSize="10"
                fontWeight="800"
                fill="var(--text-primary)"
              >
                {hideBalance
                  ? '•••'
                  : monthlyExpense >= 1_000_000
                  ? `${(monthlyExpense / 1_000_000).toFixed(1)}jt`
                  : `${Math.round(monthlyExpense / 1000)}rb`}
              </text>
            </svg>

            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {categoryBreakdown.slice(0, 5).map((cat) => (
                <div
                  key={cat.name}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: 11.5,
                    gap: 6,
                  }}
                >
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      minWidth: 0,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      fontWeight: 600,
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: cat.color,
                        flexShrink: 0,
                      }}
                    />
                    {cat.name}
                  </span>
                  <span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                    {cat.pct}% • {formatRp(cat.amount, hideBalance)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="sub-metric">Belum ada pengeluaran bulan ini untuk ditampilkan di grafik.</p>
        )}
      </div>
    </>
  );
};
