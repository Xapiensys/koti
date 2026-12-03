import { createDeviceId, verifyProLicense } from './license';
import { getRubroConfig } from './presets';
import type { BusinessProfile, QuoteDocument, UsageState } from './types';

const PROFILE_KEY = 'koti_profile_v1';
const CURRENT_DOC_KEY = 'koti_current_doc_v1';
const HISTORY_KEY = 'koti_history_v1';
const USAGE_KEY = 'koti_usage_v1';

export const FREE_MONTHLY_EXPORTS = 10;

function currentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
}

export function defaultProfile(): BusinessProfile {
  const rubro = getRubroConfig('soporte_ti');
  return {
    businessName: '',
    ownerName: '',
    tagline: rubro.defaultTagline,
    phone: '',
    documentId: '',
    address: 'Lima, Perú',
    paymentInfo: 'Yape / Plin / Transferencia bancaria',
    logoDataUrl: '',
    brandColor: '#00f0ff',
    rubro: 'soporte_ti',
    currency: 'PEN',
    nextNumber: 1,
    customPresets: [],
  };
}

export function createBlankQuote(profile: BusinessProfile): QuoteDocument {
  const rubro = getRubroConfig(profile.rubro);
  const num = String(profile.nextNumber || 1).padStart(3, '0');
  const now = new Date().toISOString();
  return {
    id: uid(),
    code: `COT-${num}`,
    mode: 'cotizacion',
    status: 'borrador',
    createdAt: now,
    updatedAt: now,
    clientName: '',
    clientPhone: '',
    projectTitle: '',
    items: [],
    taxMode: 'none',
    discount: 0,
    validityDays: 7,
    warrantyText: rubro.defaultWarranty,
    paymentTerms: '50% de adelanto · 50% contra entrega conforme',
    notes: '',
    theme: 'obsidiana',
  };
}

export function loadProfile(): BusinessProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return defaultProfile();
    return { ...defaultProfile(), ...(JSON.parse(raw) as Partial<BusinessProfile>) };
  } catch {
    return defaultProfile();
  }
}

export function saveProfile(profile: BusinessProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore quota errors
  }
}

export function loadCurrentDoc(profile: BusinessProfile): QuoteDocument {
  try {
    const raw = localStorage.getItem(CURRENT_DOC_KEY);
    if (!raw) return createBlankQuote(profile);
    const parsed = JSON.parse(raw) as Partial<QuoteDocument>;
    return {
      ...createBlankQuote(profile),
      ...parsed,
      items: Array.isArray(parsed.items) ? parsed.items : [],
    };
  } catch {
    return createBlankQuote(profile);
  }
}

export function saveCurrentDoc(doc: QuoteDocument): void {
  try {
    localStorage.setItem(CURRENT_DOC_KEY, JSON.stringify({ ...doc, updatedAt: new Date().toISOString() }));
  } catch {
    // Ignore
  }
}

export function loadHistory(): QuoteDocument[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as QuoteDocument[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function upsertHistory(doc: QuoteDocument): QuoteDocument[] {
  const list = loadHistory();
  const updated: QuoteDocument = { ...doc, updatedAt: new Date().toISOString() };
  const idx = list.findIndex((d) => d.id === doc.id);
  if (idx >= 0) {
    list[idx] = updated;
  } else {
    list.unshift(updated);
  }
  const trimmed = list.slice(0, 200);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore
  }
  return trimmed;
}

export function deleteFromHistory(id: string): QuoteDocument[] {
  const next = loadHistory().filter((d) => d.id !== id);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function loadUsage(): UsageState {
  const month = currentMonthKey();
  try {
    const raw = localStorage.getItem(USAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UsageState>;
      const deviceId = parsed.deviceId || createDeviceId();
      const proKey = parsed.proKey || '';
      const check = proKey ? verifyProLicense(deviceId, proKey) : { valid: false, label: '' };
      const exportsThisMonth = parsed.monthKey === month ? (parsed.exportsThisMonth ?? 0) : 0;
      const state: UsageState = {
        deviceId,
        monthKey: month,
        exportsThisMonth,
        isPro: check.valid,
        proKey: check.valid ? proKey : '',
        proPlanLabel: check.label,
      };
      saveUsage(state);
      return state;
    }
  } catch {
    // Ignore
  }
  const fresh: UsageState = {
    deviceId: createDeviceId(),
    monthKey: month,
    exportsThisMonth: 0,
    isPro: false,
    proKey: '',
    proPlanLabel: '',
  };
  saveUsage(fresh);
  return fresh;
}

export function saveUsage(state: UsageState): void {
  try {
    localStorage.setItem(USAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore
  }
}

export function recordExportUse(state: UsageState): UsageState {
  const month = currentMonthKey();
  const next: UsageState = {
    ...state,
    monthKey: month,
    exportsThisMonth: (state.monthKey === month ? state.exportsThisMonth : 0) + 1,
  };
  saveUsage(next);
  return next;
}
