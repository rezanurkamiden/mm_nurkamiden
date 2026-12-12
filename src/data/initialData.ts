import { FamilyHubState } from '../types/familyHub';

export const STORAGE_KEY = 'family_hub_clean_v3';

export const INITIAL_STATE: FamilyHubState = {
  currentUserId: 'u1',
  members: [
    { id: 'u1', name: 'Ayah', role: 'Family Admin', initials: 'N', color: '#4f46e5' },
    { id: 'u2', name: 'Ibu', role: 'Adult Member', initials: 'A', color: '#06b6d4' },
  ],
  wallets: [],
  categories: [
    'Kebutuhan Anak',
    'Rumah & Minum',
    'Listrik & Tagihan',
    'Makan & Lainnya',
    'Kesehatan',
    'Transportasi',
  ],
  budgets: [],
  trackedConfigs: [],
  transactions: [],
  calendarEvents: [],
};

export function loadState(): FamilyHubState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw) as Partial<FamilyHubState>;
    return {
      currentUserId: parsed.currentUserId || INITIAL_STATE.currentUserId,
      members: Array.isArray(parsed.members) ? parsed.members : INITIAL_STATE.members,
      wallets: Array.isArray(parsed.wallets) ? parsed.wallets : INITIAL_STATE.wallets,
      categories: Array.isArray(parsed.categories)
        ? parsed.categories
        : INITIAL_STATE.categories,
      budgets: Array.isArray(parsed.budgets) ? parsed.budgets : INITIAL_STATE.budgets,
      trackedConfigs: Array.isArray(parsed.trackedConfigs)
        ? parsed.trackedConfigs
        : INITIAL_STATE.trackedConfigs,
      transactions: Array.isArray(parsed.transactions)
        ? parsed.transactions
        : INITIAL_STATE.transactions,
      calendarEvents: Array.isArray(parsed.calendarEvents)
        ? parsed.calendarEvents
        : INITIAL_STATE.calendarEvents,
    };
  } catch {
    return INITIAL_STATE;
  }
}

export function saveState(state: FamilyHubState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota error
  }
}
