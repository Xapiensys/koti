export type CurrencyCode = 'PEN' | 'USD' | 'MXN' | 'COP' | 'CLP' | 'EUR';

export type DocMode = 'cotizacion' | 'recibo';

export type QuoteStatus = 'borrador' | 'enviada' | 'aprobada' | 'cobrada';

export type ThemeId = 'obsidiana' | 'suizo' | 'industrial' | 'marfil';

export type TaxMode = 'none' | 'included' | 'plus18';

export type RubroId =
  | 'soporte_ti'
  | 'electricidad'
  | 'construccion'
  | 'mecanica'
  | 'melamina'
  | 'clima_camaras'
  | 'audiovisual'
  | 'general';

export interface QuoteItem {
  id: string;
  description: string;
  qty: number;
  unitPrice: number;
}

export interface QuickPresetItem {
  id: string;
  label: string;
  price: number;
}

export interface BusinessProfile {
  businessName: string;
  ownerName: string;
  tagline: string;
  phone: string;
  documentId: string; // RUC / DNI / NIT
  address: string;
  paymentInfo: string; // Ej: Yape/Plin 999-888-777 · BCP 191-...
  logoDataUrl: string; // Base64 PNG/WebP redimensionado (Pro)
  brandColor: string;
  rubro: RubroId;
  currency: CurrencyCode;
  nextNumber: number;
  customPresets: QuickPresetItem[];
}

export interface QuoteDocument {
  id: string;
  code: string; // COT-001 o REC-001
  mode: DocMode;
  status: QuoteStatus;
  createdAt: string; // ISO
  updatedAt: string;
  clientName: string;
  clientPhone: string;
  projectTitle: string;
  items: QuoteItem[];
  taxMode: TaxMode;
  discount: number; // Monto fijo de descuento opcional
  validityDays: number;
  warrantyText: string;
  paymentTerms: string;
  notes: string;
  theme: ThemeId;
}

export interface UsageState {
  deviceId: string;
  monthKey: string; // YYYY-MM
  exportsThisMonth: number;
  isPro: boolean;
  proKey: string;
  proPlanLabel: string;
}
