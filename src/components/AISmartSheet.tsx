import React, { useState } from 'react';
import { ArrowRight, Plus, Trash2 } from 'lucide-react';
import { AIDraft, TrackedItemConfig, Wallet } from '../types/familyHub';
import { GroqConfig, parseExpenseWithAI } from '../services/aiParser';
import { formatRpPlain } from '../utils/format';

interface AISmartSheetProps {
  isOpen: boolean;
  isSaving?: boolean;
  wallets: Wallet[];
  categories: string[];
  trackedConfigs: TrackedItemConfig[];
  groqConfig: GroqConfig;
  onClose: () => void;
  onConfirm: (draft: AIDraft) => void;
  onToast: (msg: string) => void;
}

const EXPENSE_PRESETS = [
  {
    label: '🍼 Beli susu 85rb & pampers 120rb (Indomaret)',
    text: 'Catat beli susu anak 85 ribu dan pampers 120 ribu di Indomaret.',
  },
  {
    label: '💧 Beli 2 galon Aqua 42rb pakai tunai',
    text: 'Beli 2 galon Aqua 42 ribu pakai tunai.',
  },
  {
    label: '⚡ Isi token listrik 200rb pakai BCA',
    text: 'Isi token listrik 200 ribu pakai BCA.',
  },
  {
    label: '🍽️ Makan siang keluarga 150rb pakai Mandiri',
    text: 'Makan siang keluarga 150 ribu pakai Mandiri.',
  },
];

export const AISmartSheet: React.FC<AISmartSheetProps> = ({
  isOpen,
  isSaving = false,
  wallets,
  categories,
  trackedConfigs,
  groqConfig,
  onClose,
  onConfirm,
  onToast,
}) => {
  const [prompt, setPrompt] = useState('');
  const [draft, setDraft] = useState<AIDraft | null>(null);
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleAnalyze = async () => {
    if (!prompt.trim()) {
      onToast('Ketik atau pilih contoh pengeluaran terlebih dahulu.');
      return;
    }
    setLoading(true);
    try {
      const result = await parseExpenseWithAI(
        prompt,
        wallets,
        trackedConfigs,
        groqConfig,
        categories
      );
      setDraft(result);
    } finally {
      setLoading(false);
    }
  };

  const updateItem = (idx: number, patch: Partial<AIDraft['items'][number]>) => {
    if (!draft) return;
    const nextItems = draft.items.map((it, i) => (i === idx ? { ...it, ...patch } : it));
    const totalAmount = nextItems.reduce((sum, it) => sum + (Number(it.amount) || 0), 0);
    setDraft({ ...draft, items: nextItems, totalAmount });
  };

  const removeItem = (idx: number) => {
    if (!draft) return;
    const nextItems = draft.items.filter((_, i) => i !== idx);
    const totalAmount = nextItems.reduce((sum, it) => sum + (Number(it.amount) || 0), 0);
    setDraft({ ...draft, items: nextItems, totalAmount });
  };

  const addEmptyItem = () => {
    if (!draft) return;
    setDraft({
      ...draft,
      items: [...draft.items, { name: 'Item baru', amount: 0 }],
    });
  };

  const handleConfirm = () => {
    if (!draft) return;
    if (!draft.walletId) {
      onToast('Pilih wallet terlebih dahulu sebelum menyimpan.');
      return;
    }
    if (draft.items.length === 0 || draft.totalAmount <= 0) {
      onToast('Pastikan minimal ada 1 item dengan nominal > 0.');
      return;
    }
    onConfirm(draft);
    setPrompt('');
    setDraft(null);
  };

  const hasTracked = draft?.items.some((i) => i.trackedKey);

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <section className="bottom-sheet" aria-label="AI Catat Pengeluaran">
        <div className="sheet-handle" />
        <div className="sheet-header">
          <div className="sheet-title-wrap">
            <span className="ai-badge-pill">
              {groqConfig.endpointUrl || groqConfig.apiKey ? 'Groq AI Aktif' : 'AI Pengeluaran'}
            </span>
            <h2>Catat Pengeluaran Cepat</h2>
          </div>
          <button className="close-btn" onClick={onClose} aria-label="Tutup">
            ✕
          </button>
        </div>

        <div className="sheet-body">
          {!draft ? (
            <div>
              <p className="sheet-hint">
                Ketik pengeluaran harian Anda. Barang penting (Susu, Pampers, Aqua, Token) otomatis
                masuk hitungan bulanan &amp; Kalender Keluarga.
              </p>

              <div className="ai-input-box">
                <textarea
                  rows={3}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Contoh: Beli 2 galon Aqua 42 ribu pakai tunai..."
                />
                <div className="ai-input-footer">
                  <span className="char-note">
                    {groqConfig.endpointUrl || groqConfig.apiKey
                      ? 'Menggunakan Groq AI'
                      : 'Mode Lokal (atur Groq di ⚙️)'}
                  </span>
                  <button
                    className="btn-primary-gradient"
                    onClick={handleAnalyze}
                    disabled={loading}
                  >
                    <span>{loading ? 'Menganalisis...' : 'Urai Pengeluaran'}</span>
                    <ArrowRight size={16} />
                  </button>
                </div>
              </div>

              <div className="preset-section">
                <span className="preset-label">Contoh pengeluaran harian:</span>
                <div className="preset-chips">
                  {EXPENSE_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      className="preset-chip"
                      onClick={() => setPrompt(p.text)}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div>
              {draft.fallbackReason && (
                <div className="missing-alert" style={{ marginBottom: 10 }}>
                  ⚠️ <strong>Fallback ke Parser Lokal:</strong> {draft.fallbackReason}
                </div>
              )}

              <div className="draft-card">
                <div className="card-kicker">
                  <span>Pratinjau &amp; Koreksi</span>
                  <span className="pill pill-indigo">{draft.providerUsed}</span>
                </div>

                <div className="form-stack">
                  <div className="form-field">
                    <label className="form-label">Merchant / Tempat Belanja</label>
                    <input
                      type="text"
                      className="form-input"
                      value={draft.merchant}
                      onChange={(e) => setDraft({ ...draft, merchant: e.target.value })}
                    />
                  </div>
                  <div className="form-row-2">
                    <div className="form-field">
                      <label className="form-label">Tanggal</label>
                      <input
                        type="date"
                        className="form-input"
                        value={draft.date}
                        onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">Kategori</label>
                      <select
                        className="form-select"
                        value={draft.category}
                        onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                      >
                        {categories.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                        {!categories.includes(draft.category) && (
                          <option value={draft.category}>{draft.category}</option>
                        )}
                      </select>
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    margin: '14px 0 8px',
                  }}
                >
                  <span className="form-label">Daftar Item</span>
                  <button
                    type="button"
                    className="section-link"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
                    onClick={addEmptyItem}
                  >
                    <Plus size={13} /> Tambah Item
                  </button>
                </div>

                {draft.items.map((it, idx) => (
                  <div className="item-edit-card" key={idx}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <input
                        type="text"
                        className="form-input"
                        style={{ flex: 1, padding: '8px 10px' }}
                        value={it.name}
                        onChange={(e) => updateItem(idx, { name: e.target.value })}
                      />
                      <input
                        type="number"
                        className="form-input"
                        style={{ width: 100, padding: '8px 10px', textAlign: 'right' }}
                        value={it.amount}
                        onChange={(e) =>
                          updateItem(idx, { amount: parseInt(e.target.value || '0', 10) })
                        }
                      />
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--accent-rose)',
                          cursor: 'pointer',
                        }}
                        aria-label="Hapus item"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <select
                        className="form-select"
                        style={{ padding: '6px 10px', fontSize: 12 }}
                        value={it.trackedKey ?? ''}
                        onChange={(e) => {
                          const key = e.target.value || undefined;
                          const cfg = trackedConfigs.find((c) => c.key === key);
                          updateItem(idx, {
                            trackedKey: key,
                            qty: key ? it.qty ?? 1 : undefined,
                            unit: cfg?.unit,
                          });
                        }}
                      >
                        <option value="">Bukan barang dipantau</option>
                        {trackedConfigs.map((cfg) => (
                          <option key={cfg.key} value={cfg.key}>
                            Pantau: {cfg.name}
                          </option>
                        ))}
                      </select>
                      {it.trackedKey && (
                        <input
                          type="number"
                          min={1}
                          className="form-input"
                          style={{ width: 68, padding: '6px 10px', textAlign: 'right' }}
                          value={it.qty ?? 1}
                          onChange={(e) =>
                            updateItem(idx, {
                              qty: Math.max(1, parseInt(e.target.value || '1', 10)),
                            })
                          }
                        />
                      )}
                    </div>
                  </div>
                ))}

                <div className="draft-row" style={{ fontSize: '14px', marginTop: 8 }}>
                  <strong>Total Pengeluaran</strong>
                  <strong style={{ color: 'var(--accent-indigo)' }}>
                    {formatRpPlain(draft.totalAmount)}
                  </strong>
                </div>
              </div>

              <div
                className={!draft.walletId ? 'missing-alert' : 'draft-card'}
                style={{ padding: '12px 14px' }}
              >
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                  {!draft.walletId
                    ? '⚠️ Wallet belum dipilih. Pilih sumber pembayaran:'
                    : 'Sumber Pembayaran (Wallet):'}
                </div>
                <div className="wallet-select-row">
                  {wallets
                    .filter((w) => !w.isSavings)
                    .map((w) => (
                      <button
                        key={w.id}
                        className={`wallet-choice ${draft.walletId === w.id ? 'selected' : ''}`}
                        onClick={() => setDraft({ ...draft, walletId: w.id })}
                      >
                        {w.name}
                      </button>
                    ))}
                </div>
              </div>

              {hasTracked && (
                <div className="cross-action-box">
                  <span>
                    📅 <strong>Otomatis:</strong> Barang yang ditandai akan dihitung ke total
                    bulanan &amp; dicatat di Kalender Keluarga ({draft.date}).
                  </span>
                </div>
              )}

              <div className="confirm-actions">
                <button className="btn-secondary" onClick={() => setDraft(null)}>
                  Ubah Teks
                </button>
                <button
                  className="btn-primary-gradient"
                  style={{ justifyContent: 'center' }}
                  onClick={handleConfirm}
                  disabled={isSaving}
                >
                  {isSaving ? 'Menyimpan...' : 'Konfirmasi & Simpan'}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
};
