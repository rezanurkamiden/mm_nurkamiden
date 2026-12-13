import React, { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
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
  const currentMonth = new Date().toISOString().slice(0, 7);
  const [filterMonth, setFilterMonth] = useState(currentMonth);
  const [filterDate, setFilterDate] = useState('');
  const [filterCategory, setFilterCategory] = useState('ALL');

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

  // Kumpulkan daftar bulan & kategori untuk dropdown filter
  const availableMonths = Array.from(
    new Set([currentMonth, ...state.transactions.map((t) => t.date.slice(0, 7))])
  ).sort((a, b) => b.localeCompare(a));

  const filterCategories = Array.from(
    new Set(['Income', 'Transfer', ...state.categories, ...state.transactions.map((t) => t.category)])
  );

  const filteredTx = state.transactions.filter((tx) => {
    if (filterDate && tx.date !== filterDate) return false;
    if (!filterDate && filterMonth !== 'ALL' && !tx.date.startsWith(filterMonth)) return false;
    if (filterCategory !== 'ALL' && tx.category !== filterCategory) return false;
    return true;
  });

  const filteredIncome = filteredTx
    .filter((t) => t.type === 'income')
    .reduce((acc, t) => acc + t.amount, 0);
  const filteredExpense = filteredTx
    .filter((t) => t.type === 'expense')
    .reduce((acc, t) => acc + t.amount, 0);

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
        <div className="wallet-carousel">
          {state.wallets.map((w) => (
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

      {/* Filter Bar */}
      <div className="bento-card" style={{ padding: 12 }}>
        <div className="form-row-2" style={{ marginBottom: 8 }}>
          <div className="form-field">
            <label className="form-label">Bulan</label>
            <select
              className="form-select"
              style={{ padding: '7px 10px', fontSize: 12 }}
              value={filterMonth}
              onChange={(e) => {
                setFilterMonth(e.target.value);
                setFilterDate('');
              }}
            >
              <option value="ALL">Semua Bulan</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Tanggal Spesifik</label>
            <input
              type="date"
              className="form-input"
              style={{ padding: '7px 10px', fontSize: 12 }}
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
            />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <div className="form-field" style={{ flex: 1 }}>
            <label className="form-label">Kategori</label>
            <select
              className="form-select"
              style={{ padding: '7px 10px', fontSize: 12 }}
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
            >
              <option value="ALL">Semua Kategori</option>
              {filterCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          {(filterDate || filterCategory !== 'ALL' || filterMonth !== currentMonth) && (
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: '8px 10px', fontSize: 11.5 }}
              onClick={() => {
                setFilterMonth(currentMonth);
                setFilterDate('');
                setFilterCategory('ALL');
              }}
            >
              Reset
            </button>
          )}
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
        {filteredTx.length > 0 ? (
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
                {filteredTx.map((tx) => {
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
        ) : (
          <p className="sub-metric">Tidak ada transaksi sesuai filter yang dipilih.</p>
        )}
      </div>
    </>
  );
};
