import React from 'react';
import { FamilyHubState } from '../types/familyHub';
import { formatRp, formatRpPlain } from '../utils/format';

interface FinanceViewProps {
  state: FamilyHubState;
  hideBalance: boolean;
  canEdit: boolean;
  onOpenTransfer: () => void;
  onOpenManualTx: () => void;
  onOpenBudgetModal: () => void;
  onOpenAI: () => void;
}

export const FinanceView: React.FC<FinanceViewProps> = ({
  state,
  hideBalance,
  canEdit,
  onOpenTransfer,
  onOpenManualTx,
  onOpenBudgetModal,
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
        {canEdit && (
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
                      fontSize: '12.5px',
                      fontWeight: 700,
                    }}
                  >
                    <span>{b.category}</span>
                    <span>
                      {formatRpPlain(spent)} / {formatRpPlain(b.limit)}
                    </span>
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
                    <div className="row-sub">{tx.date}</div>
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
