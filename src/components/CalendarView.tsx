import React, { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { CalendarEvent, FamilyHubState, RepeatInterval } from '../types/familyHub';

interface CalendarViewProps {
  state: FamilyHubState;
  canEdit: boolean;
  onOpenAddEvent: () => void;
  onEditEvent: (ev: CalendarEvent) => void;
  onDeleteEvent: (ev: CalendarEvent) => void;
}

const REPEAT_LABEL: Record<RepeatInterval, string> = {
  none: '',
  monthly: '↻ Tiap 1 Bln',
  quarterly: '↻ Tiap 3 Bln',
  yearly: '↻ Tiap 1 Thn',
};

function matchesDateOrRepeat(ev: CalendarEvent, targetDateStr: string): boolean {
  if (ev.date === targetDateStr) return true;
  if (!ev.repeat || ev.repeat === 'none') return false;

  const [sy, sm, sd] = ev.date.split('-').map(Number);
  const [ty, tm, td] = targetDateStr.split('-').map(Number);
  if (sd !== td) return false;

  const startMonths = sy * 12 + sm;
  const targetMonths = ty * 12 + tm;
  const diffMonths = targetMonths - startMonths;
  if (diffMonths < 0) return false;

  if (ev.repeat === 'monthly') return true;
  if (ev.repeat === 'quarterly') return diffMonths % 3 === 0;
  if (ev.repeat === 'yearly') return diffMonths % 12 === 0;
  return false;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  state,
  canEdit,
  onOpenAddEvent,
  onEditEvent,
  onDeleteEvent,
}) => {
  const now = new Date();
  const year = now.getFullYear();
  const monthIdx = now.getMonth(); // 0-11
  const monthStr = String(monthIdx + 1).padStart(2, '0');
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const firstDayOffset = (new Date(year, monthIdx, 1).getDay() + 6) % 7; // Mon=0

  const [selectedDay, setSelectedDay] = useState(now.getDate());
  const selectedDateStr = `${year}-${monthStr}-${String(selectedDay).padStart(2, '0')}`;
  const dayEvents = state.calendarEvents.filter((e) =>
    matchesDateOrRepeat(e, selectedDateStr)
  );

  const hasEventOnDay = (day: number) => {
    const dStr = `${year}-${monthStr}-${String(day).padStart(2, '0')}`;
    return state.calendarEvents.some((e) => matchesDateOrRepeat(e, dStr));
  };

  const monthTitle = now.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' });
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const blanks = Array.from({ length: firstDayOffset }, (_, i) => i);

  return (
    <>
      <div className="section-header" style={{ marginTop: 4 }}>
        <h2 className="section-title">Kalender Keluarga ({monthTitle})</h2>
        {canEdit && (
          <button className="section-link" onClick={onOpenAddEvent}>
            + Tambah Agenda
          </button>
        )}
      </div>

      <p className="sheet-hint" style={{ marginBottom: 10 }}>
        Terisi otomatis saat mencatat pembelian Token, Aqua, Susu, atau Pampers. Agenda manual
        mendukung pengulangan bulanan / 3 bulan / tahunan.
      </p>

      <div className="bento-card" style={{ padding: 12 }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            gap: 6,
            textAlign: 'center',
          }}
        >
          {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d) => (
            <span
              key={d}
              style={{
                fontSize: 10,
                fontWeight: 700,
                color: 'var(--text-muted)',
                paddingBottom: 4,
              }}
            >
              {d}
            </span>
          ))}
          {blanks.map((b) => (
            <span key={`b-${b}`} />
          ))}
          {days.map((day) => {
            const active = selectedDay === day;
            const marked = hasEventOnDay(day);
            return (
              <button
                key={day}
                onClick={() => setSelectedDay(day)}
                style={{
                  border: 'none',
                  borderRadius: 10,
                  padding: '6px 0',
                  background: active ? 'var(--accent-indigo)' : 'transparent',
                  color: active ? '#fff' : 'var(--text-primary)',
                  fontWeight: active || marked ? 800 : 500,
                  fontSize: 12,
                  cursor: 'pointer',
                }}
              >
                {day}
                {marked && (
                  <span
                    style={{
                      display: 'block',
                      width: 5,
                      height: 5,
                      borderRadius: '50%',
                      background: active ? '#fff' : 'var(--accent-emerald)',
                      margin: '2px auto 0',
                    }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="bento-card">
        <div className="card-kicker">
          <span>
            Catatan {selectedDay} {monthTitle}
          </span>
        </div>
        {dayEvents.length ? (
          <div className="list-stack">
            {dayEvents.map((ev) => (
              <div className="list-row" key={ev.id}>
                <div className="row-icon">{ev.autoGenerated ? '⚡' : '🗓️'}</div>
                <div className="row-main">
                  <div className="row-title">{ev.title}</div>
                  <div className="row-sub">
                    {ev.autoGenerated ? 'Otomatis dari pengeluaran' : 'Agenda manual'}
                    {ev.repeat && ev.repeat !== 'none' ? ` • ${REPEAT_LABEL[ev.repeat]}` : ''}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className={`pill ${ev.color}`}>{ev.tag}</span>
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        onClick={() => onEditEvent(ev)}
                        style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                        aria-label="Edit agenda"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEvent(ev)}
                        style={{ background: 'none', border: 'none', color: 'var(--accent-rose)', cursor: 'pointer' }}
                        aria-label="Hapus agenda"
                      >
                        <Trash2 size={13} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="sub-metric">Belum ada catatan pada tanggal ini.</p>
        )}
      </div>

      <div className="section-header">
        <h2 className="section-title">Semua Riwayat &amp; Agenda</h2>
      </div>
      <div className="bento-card">
        {state.calendarEvents.length > 0 ? (
          <div className="list-stack">
            {state.calendarEvents.map((ev) => (
              <div className="list-row" key={ev.id}>
                <div className="row-icon">{ev.autoGenerated ? '⚡' : '📌'}</div>
                <div className="row-main">
                  <div className="row-title">{ev.title}</div>
                  <div className="row-sub">
                    {ev.date}
                    {ev.repeat && ev.repeat !== 'none' ? ` • ${REPEAT_LABEL[ev.repeat]}` : ''}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className={`pill ${ev.color}`}>{ev.tag}</span>
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        onClick={() => onEditEvent(ev)}
                        style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                        aria-label="Edit agenda"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEvent(ev)}
                        style={{ background: 'none', border: 'none', color: 'var(--accent-rose)', cursor: 'pointer' }}
                        aria-label="Hapus agenda"
                      >
                        <Trash2 size={13} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="sub-metric">Belum ada agenda tercatat.</p>
        )}
      </div>
    </>
  );
};
