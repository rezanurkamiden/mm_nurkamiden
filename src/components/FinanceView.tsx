import React, { useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Pencil, Trash2 } from 'lucide-react';
import { BudgetItem, FamilyHubState, Transaction, Wallet } from '../types/familyHub';
import { formatRp, formatRpPlain } from '../utils/format';

interface FinanceViewProps {
  state: FamilyHubState;
  hideBalance: boolean;
  canEdit: boolean;
  onOpenTransfer: () => void;
  onOpenManualTx: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (tx: Transaction) => void;
  onOpenBudgetModal: () => void;
  onEditBudget: (b: BudgetItem) => void;
  onDeleteBudget: (b: BudgetItem) => void;
  onOpenAI: () => void;
}

const getWalletColorClass = (w: Wallet) => {
  if (w.isSavings || w.type === 'Savings') return 'wallet-tile-savings';
  if (w.type === 'E-Wallet') return 'wallet-tile-ewallet';
  if (w.type === 'Cash') return 'wallet-tile-cash';
  return 'wallet-tile-bank';
};

const inferWalletOwner = (w: Wallet): 'Ayah' | 'Ibu' | 'Bersama' => {
  if (w.owner === 'Ayah' || w.owner === 'Ibu' || w.owner === 'Bersama') {
    if (w.owner !== 'Bersama') return w.owner;
  }
  const lower = w.name.toLowerCase();
  if (lower.includes('ibu') || lower.includes('tasya')) return 'Ibu';
  if (lower.includes('ayah') || lower.includes('reza')) return 'Ayah';
  return w.owner || 'Bersama';
};

export const FinanceView: React.FC<FinanceViewProps> = ({
  state,
  hideBalance,
  canEdit,
  onOpenTransfer,
  onOpenManualTx,
  onEditTransaction,
  onDeleteTransaction,
  onOpenBudgetModal,
  onEditBudget,
  onDeleteBudget,
  onOpenAI,
}) => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const currentMonth = todayStr.slice(0, 7);
  const [rangeMode, setRangeMode] = useState<'today' | '7d' | 'month' | 'custom'>('today');
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [showRangePicker, setShowRangePicker] = useState(false);
  const [pickingStep, setPickingStep] = useState<'start' | 'end'>('start');
  const [pickerYearMonth, setPickerYearMonth] = useState(() => {
    const d = new Date();
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const [filterCategory, setFilterCategory] = useState('ALL');
  const [pageSizeMode, setPageSizeMode] = useState<'10' | 'all'>('10');
  const [currentPage, setCurrentPage] = useState(1);

  const applyQuickRange = (mode: 'today' | '7d' | 'month') => {
    setRangeMode(mode);
    setShowRangePicker(false);
    if (mode === 'today') {
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (mode === '7d') {
      const d = new Date();
      d.setDate(d.getDate() - 6);
      setStartDate(d.toISOString().slice(0, 10));
      setEndDate(todayStr);
    } else {
      setStartDate(`${currentMonth}-01`);
      setEndDate(todayStr);
    }
    setCurrentPage(1);
  };

  const handlePickDay = (dateStr: string) => {
    setRangeMode('custom');
    if (pickingStep === 'start') {
      setStartDate(dateStr);
      setEndDate(dateStr);
      setPickingStep('end');
    } else {
      if (dateStr < startDate) {
        setEndDate(startDate);
        setStartDate(dateStr);
      } else {
        setEndDate(dateStr);
      }
      setPickingStep('start');
      setShowRangePicker(false);
    }
    setCurrentPage(1);
  };

  const formatShortDate = (dStr: string) => {
    const [y, m, d] = dStr.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
    });
  };

  const getWalletName = (id: string) =>
    state.wallets.find((w) => w.id === id)?.name ?? 'Wallet';

  const getSpentForCategory = (category: string) =>
    state.transactions
      .filter(
        (t) =>
          t.type === 'expense' &&
          t.date.startsWith(currentMonth) &&
          t.category === category
      )
      .reduce((acc, t) => acc + t.amount, 0);

  const filterCategories = Array.from(
    new Set(['Income', 'Transfer', ...state.categories, ...state.transactions.map((t) => t.category)])
  );

  const filteredTx = state.transactions.filter((tx) => {
    if (startDate && tx.date < startDate) return false;
    if (endDate && tx.date > endDate) return false;
    if (filterCategory !== 'ALL' && tx.category !== filterCategory) return false;
    return true;
  });

  const filteredIncome = filteredTx
    .filter((t) => t.type === 'income')
    .reduce((acc, t) => acc + t.amount, 0);
  const filteredExpense = filteredTx
    .filter((t) => t.type === 'expense')
    .reduce((acc, t) => acc + t.amount, 0);

  const totalPages =
    pageSizeMode === 'all' ? 1 : Math.max(1, Math.ceil(filteredTx.length / 10));
  const safePage = Math.min(currentPage, totalPages);
  const displayedTx =
    pageSizeMode === 'all'
      ? filteredTx
      : filteredTx.slice((safePage - 1) * 10, safePage * 10);

  const walletGroups: { label: string; items: Wallet[] }[] = (
    ['Ayah', 'Ibu', 'Bersama'] as const
  )
    .map((ownerKey) => ({
      label: ownerKey === 'Bersama' ? 'Rekening Bersama' : `Rekening ${ownerKey}`,
      items: state.wallets.filter((w) => inferWalletOwner(w) === ownerKey),
    }))
    .filter((g) => g.items.length > 0);

  return (
    <>
      <div className="section-header" style={{ marginTop: 4 }}>
        <h2 className="section-title">Wallet &amp; Rekening</h2>
        {canEdit && state.wallets.length >= 2 && (
          <button className="section-link" onClick={onOpenTransfer}>
            + Transfer
          </button>
        )}
      </div>

      {state.wallets.length > 0 ? (
        walletGroups.map((group) => {
          const groupTotal = group.items
            .filter((w) => !w.isSavings)
            .reduce((s, w) => s + w.balance, 0);
          return (
            <div key={group.label} style={{ marginBottom: 10 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  margin: '0 2px 6px',
                  fontSize: 11.5,
                  fontWeight: 700,
                  color: 'var(--text-secondary)',
                }}
              >
                <span>{group.label}</span>
                <span>{formatRp(groupTotal, hideBalance)}</span>
              </div>
              <div className="wallet-carousel" style={{ marginBottom: 4 }}>
                {group.items.map((w) => (
                  <div className={`wallet-tile ${getWalletColorClass(w)}`} key={w.id}>
                    <div className="wallet-tile-top">
                      <span className="wallet-badge">{w.type}</span>
                      {w.isSavings && (
                        <span
                          className="pill"
                          style={{
                            fontSize: 9,
                            background: 'rgba(255,255,255,0.22)',
                            color: '#fff',
                          }}
                        >
                          Tabungan
                        </span>
                      )}
                    </div>
                    <div className="wallet-name">{w.name}</div>
                    <div className="wallet-bal">{formatRp(w.balance, hideBalance)}</div>
                  </div>
                ))}
              </div>
            </div>
          );
        })
      ) : (
        <div className="bento-card">
          <p className="sub-metric">
            Belum ada rekening. Ketuk ikon <strong>⚙️</strong> di pojok kanan atas untuk menambah
            rekening bank/wallet Anda.
          </p>
        </div>
      )}

      <div className="section-header">
        <h2 className="section-title">Budget Bulanan</h2>
        {canEdit && (
          <button className="section-link" onClick={onOpenBudgetModal}>
            + Atur Budget
          </button>
        )}
      </div>
      <div className="bento-card">
        {state.budgets.length > 0 ? (
          <div className="list-stack">
            {state.budgets.map((b) => {
              const spent = getSpentForCategory(b.category);
              const pct = Math.min(100, Math.round((spent / b.limit) * 100));
              const barColor = pct >= 90 ? 'fill-rose' : b.color;
              return (
                <div key={b.id}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: '12.5px',
                      fontWeight: 700,
                      gap: 8,
                    }}
                  >
                    <span style={{ flex: 1 }}>{b.category}</span>
                    <span>
                      {formatRpPlain(spent)} / {formatRpPlain(b.limit)}
                    </span>
                    {canEdit && (
                      <span style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => onEditBudget(b)}
                          style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                          aria-label={`Edit budget ${b.category}`}
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteBudget(b)}
                          style={{ background: 'none', border: 'none', color: 'var(--accent-rose)', cursor: 'pointer' }}
                          aria-label={`Hapus budget ${b.category}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </span>
                    )}
                  </div>
                  <div className="progress-track">
                    <div className={`progress-fill ${barColor}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="sub-metric">Belum ada budget. Ketuk + Atur Budget untuk menambahkan.</p>
        )}
      </div>

      <div className="section-header">
        <h2 className="section-title">Riwayat Pemasukan &amp; Pengeluaran</h2>
        {canEdit && (
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="section-link" onClick={onOpenManualTx}>
              + Manual
            </button>
            <button className="section-link" onClick={onOpenAI}>
              + Groq AI
            </button>
          </div>
        )}
      </div>

      {/* Filter Bar — Date Range & Kategori */}
      <div className="bento-card" style={{ padding: 12 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 8,
          }}
        >
          <span className="form-label" style={{ margin: 0 }}>
            Rentang Tanggal
          </span>
          <button
            type="button"
            onClick={() => {
              setShowRangePicker((v) => !v);
              setPickingStep('start');
            }}
            className="pill pill-indigo"
            style={{ border: 'none', cursor: 'pointer' }}
          >
            <Calendar size={12} />
            <span>
              {startDate === endDate
                ? formatShortDate(startDate)
                : `${formatShortDate(startDate)} – ${formatShortDate(endDate)}`}
            </span>
          </button>
        </div>

        <div className="chip-row" style={{ marginBottom: 8 }}>
          <button
            type="button"
            className={`filter-chip ${rangeMode === 'today' ? 'active' : ''}`}
            style={{ padding: '5px 11px', fontSize: 11.5 }}
            onClick={() => applyQuickRange('today')}
          >
            Hari Ini
          </button>
          <button
            type="button"
            className={`filter-chip ${rangeMode === '7d' ? 'active' : ''}`}
            style={{ padding: '5px 11px', fontSize: 11.5 }}
            onClick={() => applyQuickRange('7d')}
          >
            7 Hari
          </button>
          <button
            type="button"
            className={`filter-chip ${rangeMode === 'month' ? 'active' : ''}`}
            style={{ padding: '5px 11px', fontSize: 11.5 }}
            onClick={() => applyQuickRange('month')}
          >
            Bulan Ini
          </button>
          <button
            type="button"
            className={`filter-chip ${rangeMode === 'custom' || showRangePicker ? 'active' : ''}`}
            style={{ padding: '5px 11px', fontSize: 11.5 }}
            onClick={() => {
              setShowRangePicker((v) => !v);
              setPickingStep('start');
            }}
          >
            Pilih Tanggal
          </button>
        </div>

        {showRangePicker && (() => {
          const { y, m } = pickerYearMonth;
          const mStr = String(m + 1).padStart(2, '0');
          const daysInMonth = new Date(y, m + 1, 0).getDate();
          const offset = (new Date(y, m, 1).getDay() + 6) % 7;
          const title = new Date(y, m, 1).toLocaleDateString('id-ID', {
            month: 'short',
            year: 'numeric',
          });
          return (
            <div
              style={{
                background: 'var(--bg-card-subtle)',
                borderRadius: 16,
                padding: 10,
                marginBottom: 10,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 8,
                }}
              >
                <button
                  type="button"
                  className="step-btn"
                  onClick={() =>
                    setPickerYearMonth((p) =>
                      p.m === 0 ? { y: p.y - 1, m: 11 } : { y: p.y, m: p.m - 1 }
                    )
                  }
                >
                  <ChevronLeft size={14} />
                </button>
                <span style={{ fontSize: 12, fontWeight: 800 }}>
                  {title} • {pickingStep === 'start' ? 'Pilih Mulai' : 'Pilih Akhir'}
                </span>
                <button
                  type="button"
                  className="step-btn"
                  onClick={() =>
                    setPickerYearMonth((p) =>
                      p.m === 11 ? { y: p.y + 1, m: 0 } : { y: p.y, m: p.m + 1 }
                    )
                  }
                >
                  <ChevronRight size={14} />
                </button>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(7, 1fr)',
                  gap: 4,
                  textAlign: 'center',
                }}
              >
                {['S', 'S', 'R', 'K', 'J', 'S', 'M'].map((d, i) => (
                  <span key={i} style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)' }}>
                    {d}
                  </span>
                ))}
                {Array.from({ length: offset }).map((_, i) => (
                  <span key={`o-${i}`} />
                ))}
                {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
                  const dStr = `${y}-${mStr}-${String(day).padStart(2, '0')}`;
                  const isEdge = dStr === startDate || dStr === endDate;
                  const inRange = dStr > startDate && dStr < endDate;
                  return (
                    <button
                      type="button"
                      key={day}
                      onClick={() => handlePickDay(dStr)}
                      style={{
                        border: 'none',
                        borderRadius: 8,
                        padding: '5px 0',
                        fontSize: 11.5,
                        fontWeight: isEdge ? 800 : 600,
                        cursor: 'pointer',
                        background: isEdge
                          ? 'var(--accent-indigo)'
                          : inRange
                          ? 'rgba(79, 70, 229, 0.16)'
                          : 'transparent',
                        color: isEdge ? '#fff' : 'var(--text-primary)',
                      }}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })()}

        <div className="form-row-2">
          <div className="form-field">
            <label className="form-label">Kategori</label>
            <select
              className="form-select"
              style={{ padding: '8px 10px', fontSize: 13 }}
              value={filterCategory}
              onChange={(e) => {
                setFilterCategory(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="ALL">Semua Kategori</option>
              {filterCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Tampilan Tabel</label>
            <select
              className="form-select"
              style={{ padding: '8px 10px', fontSize: 13 }}
              value={pageSizeMode}
              onChange={(e) => {
                setPageSizeMode(e.target.value as '10' | 'all');
                setCurrentPage(1);
              }}
            >
              <option value="10">10 Data / Hal</option>
              <option value="all">Semua ({filteredTx.length})</option>
            </select>
          </div>
        </div>

        {/* Ringkasan Filter */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 11.5,
            marginTop: 10,
            paddingTop: 8,
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          <span>
            Masuk: <strong style={{ color: 'var(--accent-emerald)' }}>+{formatRpPlain(filteredIncome)}</strong>
          </span>
          <span>
            Keluar: <strong style={{ color: 'var(--accent-rose)' }}>-{formatRpPlain(filteredExpense)}</strong>
          </span>
        </div>
      </div>

      {/* Tabel Transaksi */}
      <div className="bento-card" style={{ padding: 12 }}>
        {displayedTx.length > 0 ? (
          <>
            <div className="tx-table-wrap">
              <table className="tx-table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Keterangan</th>
                    <th>Wallet</th>
                    <th style={{ textAlign: 'right' }}>Nominal</th>
                    {canEdit && <th style={{ textAlign: 'right' }}>Aksi</th>}
                  </tr>
                </thead>
                <tbody>
                  {displayedTx.map((tx) => {
                    const sign =
                      tx.type === 'income' ? '+' : tx.type === 'transfer' ? '⇄' : '-';
                    const cls =
                      tx.type === 'income'
                        ? 'amount-income'
                        : tx.type === 'transfer'
                        ? 'amount-transfer'
                        : 'amount-expense';
                    return (
                      <tr key={tx.id}>
                        <td style={{ whiteSpace: 'nowrap', color: 'var(--text-muted)', fontSize: 11 }}>
                          {tx.date.slice(5)}
                        </td>
                        <td>
                          <div style={{ fontWeight: 700, fontSize: 12 }}>{tx.title}</div>
                          <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                            {tx.category} • {tx.by}
                          </div>
                        </td>
                        <td style={{ fontSize: 11 }}>{getWalletName(tx.walletId)}</td>
                        <td
                          className={cls}
                          style={{ textAlign: 'right', fontWeight: 800, whiteSpace: 'nowrap' }}
                        >
                          {sign}
                          {formatRpPlain(tx.amount)}
                        </td>
                        {canEdit && (
                          <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                            {tx.type !== 'transfer' && (
                              <button
                                type="button"
                                onClick={() => onEditTransaction(tx)}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  color: 'var(--text-muted)',
                                  cursor: 'pointer',
                                  marginRight: 6,
                                }}
                                aria-label="Edit transaksi"
                              >
                                <Pencil size={13} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeleteTransaction(tx)}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: 'var(--accent-rose)',
                                cursor: 'pointer',
                              }}
                              aria-label="Hapus transaksi"
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {pageSizeMode === '10' && totalPages > 1 && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: 10,
                  paddingTop: 10,
                  borderTop: '1px solid var(--border-subtle)',
                  fontSize: 12,
                }}
              >
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '6px 12px', fontSize: 11.5 }}
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                >
                  ‹ Prev
                </button>
                <span style={{ fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Hal {safePage} / {totalPages} ({filteredTx.length} data)
                </span>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '6px 12px', fontSize: 11.5 }}
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next ›
                </button>
              </div>
            )}
          </>
        ) : (
          <p className="sub-metric">Tidak ada transaksi sesuai filter yang dipilih.</p>
        )}
      </div>
    </>
  );
};
