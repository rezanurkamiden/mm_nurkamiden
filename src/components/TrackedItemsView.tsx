import React from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { FamilyHubState, TrackedItemConfig } from '../types/familyHub';
import { formatRpPlain } from '../utils/format';

interface TrackedItemsViewProps {
  state: FamilyHubState;
  canEdit: boolean;
  onOpenAddTracked: () => void;
  onEditTracked: (cfg: TrackedItemConfig) => void;
  onDeleteTracked: (cfg: TrackedItemConfig) => void;
}

export const TrackedItemsView: React.FC<TrackedItemsViewProps> = ({
  state,
  canEdit,
  onOpenAddTracked,
  onEditTracked,
  onDeleteTracked,
}) => {
  const currentMonth = new Date().toISOString().slice(0, 7);

  const summaries = state.trackedConfigs.map((cfg) => {
    const purchases: { date: string; qty: number; amount: number; by: string }[] = [];
    let totalQty = 0;
    let totalAmount = 0;

    state.transactions.forEach((tx) => {
      if (tx.date.startsWith(currentMonth) && tx.trackedItems) {
        tx.trackedItems.forEach((ti) => {
          if (ti.itemKey === cfg.key) {
            const lineAmount = tx.trackedItems!.length === 1 ? tx.amount : ti.amount;
            totalQty += ti.qty;
            totalAmount += lineAmount;
            purchases.push({
              date: tx.date,
              qty: ti.qty,
              amount: lineAmount,
              by: tx.by,
            });
          }
        });
      }
    });

    return { ...cfg, totalQty, totalAmount, purchases };
  });

  return (
    <>
      <div className="section-header" style={{ marginTop: 4 }}>
        <h2 className="section-title">Total Pembelian Barang Bulan Ini</h2>
        {canEdit && (
          <button className="section-link" onClick={onOpenAddTracked}>
            + Pantau Barang
          </button>
        )}
      </div>

      <p className="sheet-hint" style={{ marginBottom: 12 }}>
        Otomatis terhitung setiap kali Anda mencatat pengeluaran (via Groq AI atau form manual).
      </p>

      {summaries.length === 0 && (
        <div className="bento-card">
          <p className="sub-metric">
            Belum ada barang yang dipantau. Ketuk <strong>+ Pantau Barang</strong> untuk menambah
            Susu, Pampers, Aqua, Token Listrik, dll.
          </p>
        </div>
      )}

      {summaries.map((item) => (
        <div className="bento-card" key={item.key}>
          <div className="card-kicker">
            <span>
              {item.icon} {item.name}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {item.autoCalendar && <span className="pill pill-cyan">Auto Kalender</span>}
              {canEdit && (
                <>
                  <button
                    type="button"
                    onClick={() => onEditTracked(item)}
                    style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                    aria-label={`Edit ${item.name}`}
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTracked(item)}
                    style={{ background: 'none', border: 'none', color: 'var(--accent-rose)', cursor: 'pointer' }}
                    aria-label={`Hapus ${item.name}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </>
              )}
            </div>
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              marginBottom: 8,
            }}
          >
            <div className="big-metric">
              {item.totalQty} {item.unit}
            </div>
            <strong style={{ fontSize: 14, color: 'var(--accent-indigo)' }}>
              {formatRpPlain(item.totalAmount)}
            </strong>
          </div>

          {item.purchases.length > 0 ? (
            <div
              style={{
                borderTop: '1px solid var(--border-subtle)',
                paddingTop: 8,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              {item.purchases.map((p, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 11.5,
                    color: 'var(--text-secondary)',
                  }}
                >
                  <span>
                    {p.date} • {p.by}
                  </span>
                  <span>
                    {p.qty} {item.unit} ({formatRpPlain(p.amount)})
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="sub-metric">Belum ada pembelian bulan ini.</div>
          )}
        </div>
      ))}
    </>
  );
};
