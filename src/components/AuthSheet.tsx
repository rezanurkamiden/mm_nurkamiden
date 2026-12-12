import React, { useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import {
  createFamilySpace,
  FamilyContext,
  joinFamilySpace,
} from '../services/supabaseSync';

interface AuthSheetProps {
  isOpen: boolean;
  sb: SupabaseClient | null;
  userId: string | null;
  userEmail: string | null;
  familyCtx: FamilyContext | null;
  onClose: () => void;
  onAuthSuccess: () => void;
  onLogout: () => void;
  onToast: (msg: string) => void;
}

export const AuthSheet: React.FC<AuthSheetProps> = ({
  isOpen,
  sb,
  userId,
  userEmail,
  familyCtx,
  onClose,
  onAuthSuccess,
  onLogout,
  onToast,
}) => {
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [memberName, setMemberName] = useState('Ayah');

  const [spaceMode, setSpaceMode] = useState<'create' | 'join'>('create');
  const [familyName, setFamilyName] = useState('Nurkamiden Family');
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);

  if (!isOpen) return null;

  const handleAuth = async () => {
    if (!sb) {
      onToast('Isi URL & Anon Key Supabase di Pengaturan terlebih dahulu.');
      return;
    }
    if (!email.trim() || password.length < 6) {
      onToast('Masukkan email valid & password minimal 6 karakter.');
      return;
    }
    setBusy(true);
    try {
      const { data, error } =
        authMode === 'login'
          ? await sb.auth.signInWithPassword({ email: email.trim(), password })
          : await sb.auth.signUp({ email: email.trim(), password });

      if (error) {
        onToast(error.message);
        return;
      }
      if (authMode === 'signup' && !data.session) {
        onToast('Akun dibuat! Matikan "Confirm email" di Supabase Auth lalu Masuk.');
        setAuthMode('login');
        return;
      }
      onToast(
        authMode === 'login'
          ? 'Berhasil masuk!'
          : 'Akun dibuat! Silakan lanjutkan hubungkan ruang keluarga.'
      );
      onAuthSuccess();
    } finally {
      setBusy(false);
    }
  };

  const handleSetupFamily = async () => {
    if (!sb || !userId) return;
    setBusy(true);
    try {
      if (spaceMode === 'create') {
        await createFamilySpace(sb, userId, memberName.trim() || 'Ayah', familyName.trim() || 'Keluarga');
        onToast('Ruang keluarga berhasil dibuat!');
      } else {
        await joinFamilySpace(sb, userId, memberName.trim() || 'Ibu', inviteCode);
        onToast('Berhasil bergabung ke ruang keluarga!');
      }
      onAuthSuccess();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghubungkan keluarga.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <section className="bottom-sheet" aria-label="Akun & Sinkronisasi Supabase">
        <div className="sheet-handle" />
        <div className="sheet-header">
          <div className="sheet-title-wrap">
            <span className="ai-badge-pill">Supabase Cloud Sync</span>
            <h2>Akun Ayah &amp; Ibu</h2>
          </div>
          <button className="close-btn" onClick={onClose} aria-label="Tutup">
            ✕
          </button>
        </div>

        <div className="sheet-body">
          {!sb ? (
            <div className="missing-alert">
              Supabase belum dikonfigurasi. Buka ikon <strong>⚙️ Pengaturan</strong> lalu masukkan{' '}
              <strong>Supabase URL</strong> &amp; <strong>Anon Key</strong> (atau isi di file{' '}
              <code>.env</code>).
            </div>
          ) : !userId ? (
            <>
              <div className="chip-row">
                <button
                  className={`filter-chip ${authMode === 'login' ? 'active' : ''}`}
                  onClick={() => setAuthMode('login')}
                >
                  Masuk (Login)
                </button>
                <button
                  className={`filter-chip ${authMode === 'signup' ? 'active' : ''}`}
                  onClick={() => setAuthMode('signup')}
                >
                  Daftar Baru
                </button>
              </div>
              <div className="draft-card">
                <div className="form-stack">
                  <div className="form-field">
                    <label className="form-label">Email</label>
                    <input
                      type="email"
                      className="form-input"
                      placeholder="ayah@email.com / ibu@email.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Password</label>
                    <input
                      type="password"
                      className="form-input"
                      placeholder="Minimal 6 karakter"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                  <button
                    className="btn-primary-gradient"
                    style={{ width: '100%', justifyContent: 'center' }}
                    onClick={handleAuth}
                    disabled={busy}
                  >
                    {busy
                      ? 'Memproses...'
                      : authMode === 'login'
                      ? 'Masuk ke Akun'
                      : 'Daftar Akun'}
                  </button>
                </div>
              </div>
            </>
          ) : !familyCtx ? (
            <>
              <p className="sheet-hint">
                Login sebagai <strong>{userEmail}</strong>. Langkah terakhir: buat ruang keluarga
                (untuk Ayah) atau masukkan kode undangan (untuk Ibu).
              </p>
              <div className="chip-row">
                <button
                  className={`filter-chip ${spaceMode === 'create' ? 'active' : ''}`}
                  onClick={() => {
                    setSpaceMode('create');
                    setMemberName('Ayah');
                  }}
                >
                  Buat Ruang Keluarga (Ayah)
                </button>
                <button
                  className={`filter-chip ${spaceMode === 'join' ? 'active' : ''}`}
                  onClick={() => {
                    setSpaceMode('join');
                    setMemberName('Ibu');
                  }}
                >
                  Gabung Kode (Ibu)
                </button>
              </div>
              <div className="draft-card">
                <div className="form-stack">
                  <div className="form-field">
                    <label className="form-label">Nama Panggilan Anda</label>
                    <input
                      type="text"
                      className="form-input"
                      value={memberName}
                      onChange={(e) => setMemberName(e.target.value)}
                    />
                  </div>
                  {spaceMode === 'create' ? (
                    <div className="form-field">
                      <label className="form-label">Nama Ruang Keluarga</label>
                      <input
                        type="text"
                        className="form-input"
                        value={familyName}
                        onChange={(e) => setFamilyName(e.target.value)}
                      />
                    </div>
                  ) : (
                    <div className="form-field">
                      <label className="form-label">Kode Undangan dari Ayah</label>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Misal: FAM-AB12"
                        value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                      />
                    </div>
                  )}
                  <button
                    className="btn-primary-gradient"
                    style={{ width: '100%', justifyContent: 'center' }}
                    onClick={handleSetupFamily}
                    disabled={busy}
                  >
                    {busy
                      ? 'Menyimpan...'
                      : spaceMode === 'create'
                      ? 'Buat Ruang Keluarga'
                      : 'Gabung Sekarang'}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="draft-card">
              <div className="card-kicker">
                <span>✅ Sinkronisasi Aktif</span>
                <span className="pill pill-emerald">Real-time</span>
              </div>
              <div className="draft-row">
                <span>Email Login</span>
                <strong>{userEmail}</strong>
              </div>
              <div className="draft-row">
                <span>Nama &amp; Peran</span>
                <strong>
                  {familyCtx.memberName} (
                  {familyCtx.role === 'family_admin' ? 'Family Admin' : 'Adult Member'})
                </strong>
              </div>
              <div className="draft-row">
                <span>Ruang Keluarga</span>
                <strong>{familyCtx.familyName}</strong>
              </div>
              <div className="draft-row">
                <span>Kode Undangan (untuk Istri/Suami)</span>
                <span className="pill pill-indigo">{familyCtx.inviteCode}</span>
              </div>
              <button
                className="btn-secondary"
                style={{ width: '100%', marginTop: 12 }}
                onClick={onLogout}
              >
                Keluar (Logout)
              </button>
            </div>
          )}
        </div>
      </section>
    </>
  );
};
