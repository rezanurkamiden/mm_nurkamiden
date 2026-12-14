import React, { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { ExpensePreset, Wallet, WalletOwner } from '../types/familyHub';
import { GroqConfig, parseExpenseWithAI } from '../services/aiParser';
import { getSupabaseConfig } from '../services/supabaseClient';
import { formatRpPlain } from '../utils/format';
import { RupiahInput } from './RupiahInput';

interface SettingsSheetProps {
  isOpen: boolean;
  wallets: Wallet[];
  categories: string[];
  presets: ExpensePreset[];
  canAdmin: boolean;
  isSaving: boolean;
  groqConfig: GroqConfig;
  isCloudSynced: boolean;
  onClose: () => void;
  onAddWallet: (wallet: Omit<Wallet, 'id'>) => Promise<void>;
  onUpdateWallet: (walletId: string, wallet: Omit<Wallet, 'id'>) => Promise<void>;
  onDeleteWallet: (wallet: Wallet) => Promise<void>;
  onAddCategory: (category: string) => Promise<void>;
  onRemoveCategory: (category: string) => Promise<void>;
  onSavePresets: (presets: ExpensePreset[]) => void;
  onSaveGroqConfig: (cfg: GroqConfig) => void;
  onSaveSupabaseConfig: (url: string, anonKey: string) => void;
  onResetDemo: () => void;
  onToast: (msg: string) => void;
}

export const SettingsSheet: React.FC<SettingsSheetProps> = ({
  isOpen,
  wallets,
  categories,
  presets,
  canAdmin,
  isSaving,
  groqConfig,
  isCloudSynced,
  onClose,
  onAddWallet,
  onUpdateWallet,
  onDeleteWallet,
  onAddCategory,
  onRemoveCategory,
  onSavePresets,
  onSaveGroqConfig,
  onSaveSupabaseConfig,
  onResetDemo,
  onToast,
}) => {
  const sbCfg = getSupabaseConfig();
  const [sbUrl, setSbUrl] = useState(sbCfg.url);
  const [sbAnonKey, setSbAnonKey] = useState(sbCfg.anonKey);
  const [editingWalletId, setEditingWalletId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<Wallet['type']>('Bank');
  const [owner, setOwner] = useState<WalletOwner>('Ayah');
  const [balance, setBalance] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [presetLabel, setPresetLabel] = useState('');
  const [presetText, setPresetText] = useState('');
  const [endpointUrl, setEndpointUrl] = useState(groqConfig.endpointUrl);
  const [apiKey, setApiKey] = useState(groqConfig.apiKey);
  const [testStatus, setTestStatus] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  if (!isOpen) return null;

  const handleTestGroq = async () => {
    const cfg = { endpointUrl: endpointUrl.trim(), apiKey: apiKey.trim() };
    if (!cfg.endpointUrl && !cfg.apiKey) {
      setTestStatus('Isi Edge Function URL atau Groq API Key terlebih dahulu.');
      return;
    }
    setTesting(true);
    setTestStatus('Menguji koneksi ke Groq...');
    try {
      const res = await parseExpenseWithAI(
        'Beli kopi 25 ribu pakai tunai',
        wallets,
        [],
        cfg,
        categories
      );
      if (res.providerUsed !== 'Parser Lokal') {
        setTestStatus(`✅ Berhasil! ${res.providerUsed} aktif dan merespons JSON.`);
      } else {
        setTestStatus(`❌ Gagal (${res.fallbackReason ?? 'Fallback lokal'}).`);
      }
    } finally {
      setTesting(false);
    }
  };

  const handleSaveWallet = async () => {
    if (!canAdmin) {
      onToast('Akun Read-only tidak dapat mengelola rekening.');
      return;
    }
    const bal = parseInt(balance.replace(/\D/g, ''), 10) || 0;
    if (!name.trim()) {
      onToast('Masukkan nama rekening atau wallet.');
      return;
    }
    const payload = {
      name: name.trim(),
      type,
      balance: bal,
      isSavings: type === 'Savings',
      owner,
    };
    if (editingWalletId) {
      await onUpdateWallet(editingWalletId, payload);
      setEditingWalletId(null);
    } else {
      await onAddWallet(payload);
    }
    setName('');
    setBalance('');
  };

  const handleStartEditWallet = (w: Wallet) => {
    setEditingWalletId(w.id);
    setName(w.name);
    setType(w.type);
    setOwner(w.owner || 'Bersama');
    setBalance(String(w.balance));
  };

  const handleAddCategory = () => {
    if (!canAdmin) {
      onToast('Akun Read-only tidak dapat menambah kategori.');
      return;
    }
    const clean = newCategory.trim();
    if (!clean) {
      onToast('Masukkan nama kategori baru.');
      return;
    }
    if (categories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      onToast('Kategori sudah ada.');
      return;
    }
    onAddCategory(clean);
    setNewCategory('');
  };

  const handleSavePreset = () => {
    if (!presetText.trim()) {
      onToast('Masukkan kalimat contoh pengeluaran.');
      return;
    }
    const label = presetLabel.trim() || presetText.trim().slice(0, 36);
    if (editingPresetId) {
      onSavePresets(
        presets.map((p) =>
          p.id === editingPresetId ? { ...p, label, text: presetText.trim() } : p
        )
      );
      setEditingPresetId(null);
    } else {
      onSavePresets([
        ...presets,
        { id: 'p_' + Date.now(), label, text: presetText.trim() },
      ]);
    }
    setPresetLabel('');
    setPresetText('');
  };

  const handleStartEditPreset = (p: ExpensePreset) => {
    setEditingPresetId(p.id);
    setPresetLabel(p.label);
    setPresetText(p.text);
  };

  const handleDeletePreset = (id: string) => {
    onSavePresets(presets.filter((p) => p.id !== id));
  };

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <section className="bottom-sheet" aria-label="Pengaturan">
        <div className="sheet-handle" />
        <div className="sheet-header">
          <div className="sheet-title-wrap">
            <span className="ai-badge-pill">Konfigurasi</span>
            <h2>Pengaturan &amp; Rekening</h2>
          </div>
          <button className="close-btn" onClick={onClose} aria-label="Tutup">
            ✕
          </button>
        </div>

        <div className="sheet-body">
          {/* Kelola Kategori (otomatis dibaca AI) */}
          <div className="draft-card">
            <div className="card-kicker">
              <span>🏷️ Kategori Pengeluaran &amp; Budget</span>
              <span className="pill pill-cyan">{categories.length} Aktif</span>
            </div>
            <p className="sheet-hint" style={{ marginBottom: 8 }}>
              Kategori di sini otomatis dikenali oleh Groq AI dan tersedia di form manual &amp;
              budget.
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                className="form-input"
                placeholder="Misal: Pendidikan / Sedekah"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
              />
              <button
                className="btn-primary-gradient"
                style={{ whiteSpace: 'nowrap' }}
                onClick={handleAddCategory}
              >
                + Tambah
              </button>
            </div>
            <div className="cat-chip-wrap">
              {categories.map((cat) => (
                <span className="cat-chip" key={cat}>
                  {cat}
                  {categories.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemoveCategory(cat)}
                      aria-label={`Hapus ${cat}`}
                    >
                      ✕
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>

          {/* Contoh Kalimat Pengeluaran Harian (AI) */}
          <div className="draft-card">
            <div className="card-kicker">
              <span>
                {editingPresetId ? '✏️ Edit Contoh Kalimat' : '💬 Contoh Kalimat Pengeluaran (AI)'}
              </span>
              <span className="pill pill-indigo">{presets.length} Contoh</span>
            </div>
            <div className="form-stack">
              <div className="form-field">
                <label className="form-label">Judul Tombol (opsional)</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Misal: 🍼 Beli susu & pampers"
                  value={presetLabel}
                  onChange={(e) => setPresetLabel(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label className="form-label">Kalimat Lengkap yang Diketik ke AI</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Misal: Beli susu 85rb dan pampers 120rb pakai BCA"
                  value={presetText}
                  onChange={(e) => setPresetText(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {editingPresetId && (
                  <button
                    className="btn-secondary"
                    onClick={() => {
                      setEditingPresetId(null);
                      setPresetLabel('');
                      setPresetText('');
                    }}
                  >
                    Batal
                  </button>
                )}
                <button
                  className="btn-primary-gradient"
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={handleSavePreset}
                >
                  {editingPresetId ? 'Simpan Perubahan' : '+ Tambah Contoh'}
                </button>
              </div>
            </div>

            {presets.length > 0 && (
              <div className="list-stack" style={{ marginTop: 12 }}>
                {presets.map((p) => (
                  <div className="list-row" key={p.id} style={{ padding: '6px 0' }}>
                    <div className="row-main">
                      <div className="row-title">{p.label}</div>
                      <div className="row-sub">{p.text}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        onClick={() => handleStartEditPreset(p)}
                        style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                        aria-label="Edit contoh"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePreset(p.id)}
                        style={{ background: 'none', border: 'none', color: 'var(--accent-rose)', cursor: 'pointer' }}
                        aria-label="Hapus contoh"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Tambah / Edit Rekening / Wallet */}
          <div className="draft-card">
            <div className="card-kicker">
              <span>
                {editingWalletId ? '✏️ Edit Rekening / Wallet' : '🏦 Tambah Rekening / Wallet'}
              </span>
              <span className="pill pill-indigo">{wallets.length} Aktif</span>
            </div>
            <div className="form-stack">
              <div className="form-field">
                <label className="form-label">Nama Bank / Wallet</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Misal: BRI / SeaBank / OVO"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="form-row-2">
                <div className="form-field">
                  <label className="form-label">Pemilik</label>
                  <select
                    className="form-select"
                    value={owner}
                    onChange={(e) => setOwner(e.target.value as WalletOwner)}
                  >
                    <option value="Ayah">Ayah</option>
                    <option value="Ibu">Ibu</option>
                    <option value="Bersama">Bersama</option>
                  </select>
                </div>
                <div className="form-field">
                  <label className="form-label">Tipe</label>
                  <select
                    className="form-select"
                    value={type}
                    onChange={(e) => setType(e.target.value as Wallet['type'])}
                  >
                    <option value="Bank">Bank</option>
                    <option value="E-Wallet">E-Wallet</option>
                    <option value="Cash">Cash / Tunai</option>
                    <option value="Savings">Savings / Tabungan</option>
                  </select>
                </div>
              </div>
              <div className="form-field">
                <label className="form-label">Saldo (Rp)</label>
                <RupiahInput
                  placeholder="0"
                  value={balance}
                  onChangeValue={setBalance}
                />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {editingWalletId && (
                  <button
                    className="btn-secondary"
                    onClick={() => {
                      setEditingWalletId(null);
                      setName('');
                      setBalance('');
                    }}
                  >
                    Batal
                  </button>
                )}
                <button
                  className="btn-primary-gradient"
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={handleSaveWallet}
                  disabled={isSaving}
                >
                  {isSaving
                    ? 'Menyimpan...'
                    : editingWalletId
                    ? 'Simpan Perubahan'
                    : '+ Tambah Rekening'}
                </button>
              </div>
            </div>
          </div>

          {/* Daftar Wallet Saat Ini */}
          <div className="draft-card">
            <div className="card-kicker">
              <span>Daftar Rekening Saat Ini</span>
            </div>
            {wallets.length > 0 ? (
              <div className="list-stack">
                {wallets.map((w) => (
                  <div className="list-row" key={w.id} style={{ padding: '6px 0' }}>
                    <div className="row-main">
                      <div className="row-title">{w.name}</div>
                      <div className="row-sub">
                        {w.type} • {w.owner || 'Bersama'}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong>{formatRpPlain(w.balance)}</strong>
                      <button
                        type="button"
                        onClick={() => handleStartEditWallet(w)}
                        style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                        aria-label={`Edit ${w.name}`}
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteWallet(w)}
                        disabled={isSaving}
                        style={{ background: 'none', border: 'none', color: 'var(--accent-rose)', cursor: 'pointer' }}
                        aria-label={`Hapus ${w.name}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="sub-metric">Belum ada rekening ditambahkan.</p>
            )}
          </div>

          {/* Konfigurasi Groq AI */}
          <div className="draft-card">
            <div className="card-kicker">
              <span>🤖 Konfigurasi Groq AI</span>
              <span className="pill pill-amber">
                {endpointUrl || apiKey ? 'Groq Aktif' : 'Parser Lokal'}
              </span>
            </div>
            <p className="sheet-hint" style={{ marginBottom: 8 }}>
              Gunakan <strong>Supabase Edge Function URL</strong> dengan secret{' '}
              <code>GROQ_API_KEY</code> agar API key aman di server, atau masukkan{' '}
              <strong>Groq API Key (gsk_...)</strong> langsung untuk uji coba lokal.
            </p>
            <div className="form-stack">
              <input
                type="url"
                className="form-input"
                placeholder="Edge Function URL (opsional)"
                value={endpointUrl}
                onChange={(e) => setEndpointUrl(e.target.value)}
              />
              <input
                type="password"
                className="form-input"
                placeholder="Groq API Key gsk_... (opsional)"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
              />
              <div className="form-row-2">
                <button className="btn-secondary" onClick={handleTestGroq} disabled={testing}>
                  {testing ? 'Menguji...' : 'Tes Koneksi Groq'}
                </button>
                <button
                  className="btn-secondary"
                  onClick={() =>
                    onSaveGroqConfig({
                      endpointUrl: endpointUrl.trim(),
                      apiKey: apiKey.trim(),
                    })
                  }
                >
                  Simpan Konfigurasi
                </button>
              </div>
            </div>
            {testStatus && (
              <p style={{ fontSize: 11.5, marginTop: 8, fontWeight: 600 }}>{testStatus}</p>
            )}
          </div>

          {/* Koneksi Supabase Database */}
          <div className="draft-card">
            <div className="card-kicker">
              <span>☁️ Sinkronisasi Database (Supabase)</span>
              <span className={`pill ${isCloudSynced ? 'pill-emerald' : 'pill-amber'}`}>
                {isCloudSynced ? 'Cloud Aktif' : 'Mode Lokal'}
              </span>
            </div>
            <p className="sheet-hint" style={{ marginBottom: 8 }}>
              Masukkan <strong>Project URL</strong> &amp; <strong>anon public key</strong> dari
              Supabase (Project Settings → API) agar data Ayah &amp; Ibu sinkron real-time.
            </p>
            <div className="form-stack">
              <input
                type="url"
                className="form-input"
                placeholder="https://xxx.supabase.co"
                value={sbUrl}
                onChange={(e) => setSbUrl(e.target.value)}
              />
              <input
                type="password"
                className="form-input"
                placeholder="Supabase anon public key (eyJ...)"
                value={sbAnonKey}
                onChange={(e) => setSbAnonKey(e.target.value)}
              />
              <button
                className="btn-secondary"
                onClick={() => onSaveSupabaseConfig(sbUrl.trim(), sbAnonKey.trim())}
              >
                Simpan Koneksi Supabase
              </button>
            </div>
          </div>

          <button className="btn-secondary" style={{ width: '100%' }} onClick={onResetDemo}>
            Reset Semua Data Demo
          </button>
        </div>
      </section>
    </>
  );
};
