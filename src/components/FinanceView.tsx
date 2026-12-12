import React from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { BudgetItem, FamilyHubState, Transaction } from '../types/familyHub';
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
  const getWalletName = (id: string) =>
    state.wallets.find((w) => w.id === id)?.name ?? 'Wallet';

  const currentMonth = new Date().toISOString().slice(0, 7);

  const getSpentForCategory = (category: string) =>
    state.transactions
      .filter(
        (t) =>
          t.type === 'expense' &&
          t.date.startsWith(currentMonth) &&
          t.category === category
      )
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
            <div className="wallet-tile" key={w.id}>
              <div className="wallet-tile-top">
                <span className="wallet-badge">{w.type}</span>
                {w.isSavings && (
                  <span className="pill pill-emerald" style={{ fontSize: 9 }}>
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
      <div className="bento-card">
        {state.transactions.length > 0 ? (
          <div className="list-stack">
            {state.transactions.map((tx) => {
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
                    <div
                      className="row-sub"
                      style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 6, marginTop: 3 }}
                    >
                      <span>{tx.date}</span>
                      {canEdit && tx.type !== 'transfer' && (
                        <button
                          type="button"
                          onClick={() => onEditTransaction(tx)}
                          style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}
                          aria-label="Edit transaksi"
                        >
                          <Pencil size={12} />
                        </button>
                      )}
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => onDeleteTransaction(tx)}
                          style={{ background: 'none', border: 'none', color: 'var(--accent-rose)', cursor: 'pointer', padding: 0 }}
                          aria-label="Hapus transaksi"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="sub-metric">Belum ada transaksi tercatat.</p>
        )}
      </div>
    </>
  );
};
