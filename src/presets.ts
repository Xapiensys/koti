import type { CurrencyCode, QuickPresetItem, RubroId, ThemeId } from './types';

export interface RubroConfig {
  id: RubroId;
  name: string;
  emoji: string;
  defaultTagline: string;
  defaultWarranty: string;
  examplePrompt: string;
  items: QuickPresetItem[];
}

export const CURRENCIES: Record<CurrencyCode, { symbol: string; label: string; locale: string }> = {
  PEN: { symbol: 'S/', label: 'Soles (S/)', locale: 'es-PE' },
  USD: { symbol: '$', label: 'Dólares ($)', locale: 'en-US' },
  MXN: { symbol: 'MX$', label: 'Pesos MX (MX$)', locale: 'es-MX' },
  COP: { symbol: 'COP', label: 'Pesos CO (COP)', locale: 'es-CO' },
  CLP: { symbol: 'CLP', label: 'Pesos CL (CLP)', locale: 'es-CL' },
  EUR: { symbol: '€', label: 'Euros (€)', locale: 'es-ES' },
};

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  subtitle: string;
  previewBg: string;
  previewAccent: string;
}

export const THEMES: ThemeMeta[] = [
  {
    id: 'obsidiana',
    name: 'Obsidiana',
    subtitle: 'Ejecutivo oscuro Xapiensys',
    previewBg: '#0b0d14',
    previewAccent: '#00f0ff',
  },
  {
    id: 'suizo',
    name: 'Suizo Blanco',
    subtitle: 'Editorial limpio y corporativo',
    previewBg: '#ffffff',
    previewAccent: '#0f766e',
  },
  {
    id: 'industrial',
    name: 'Industrial',
    subtitle: 'Técnico de alto contraste',
    previewBg: '#111827',
    previewAccent: '#f59e0b',
  },
  {
    id: 'marfil',
    name: 'Marfil & Oro',
    subtitle: 'Estudio, diseño y arquitectura',
    previewBg: '#faf6ef',
    previewAccent: '#9a7547',
  },
];

export const RUBROS: RubroConfig[] = [
  {
    id: 'soporte_ti',
    name: 'Soporte TI & PC',
    emoji: '💻',
    defaultTagline: 'Soporte Técnico Informático, Redes y Optimización',
    defaultWarranty: '90 días de garantía técnica en mano de obra',
    examplePrompt: 'Para Carlos Gómez: disco SSD 480GB 165, formateo seguro con backup 80, limpieza térmica 50',
    items: [
      { id: 'ti-1', label: 'Formateo limpio + Backup seguro', price: 80 },
      { id: 'ti-2', label: 'Instalación disco sólido SSD (mano de obra)', price: 90 },
      { id: 'ti-3', label: 'Disco SSD 480GB Kingston NVMe', price: 165 },
      { id: 'ti-4', label: 'Mantenimiento preventivo + pasta térmica', price: 60 },
      { id: 'ti-5', label: 'Configuración de impresora / red Wi-Fi', price: 70 },
      { id: 'ti-6', label: 'Diagnóstico eléctrico y descarte técnico', price: 45 },
    ],
  },
  {
    id: 'electricidad',
    name: 'Electricidad & Gasfitería',
    emoji: '⚡',
    defaultTagline: 'Instalaciones Eléctricas, Tableros y Gasfitería Técnica',
    defaultWarranty: '6 meses de garantía en instalación',
    examplePrompt: 'Sra. Elena: 3 puntos de tomacorriente 65 c/u, llave termomagnética Schneider 140, visita 40',
    items: [
      { id: 'el-1', label: 'Punto eléctrico / tomacorriente nuevo', price: 65 },
      { id: 'el-2', label: 'Instalación tablero termomagnético', price: 180 },
      { id: 'el-3', label: 'Instalación de luminaria LED / dicroico', price: 35 },
      { id: 'el-4', label: 'Detección y reparación de fuga de agua', price: 110 },
      { id: 'el-5', label: 'Instalación de terma eléctrica / gas', price: 150 },
      { id: 'el-6', label: ' Cambio de grifería / accesorios baño', price: 75 },
    ],
  },
  {
    id: 'construccion',
    name: 'Drywall, Pintura & Obra',
    emoji: '🏗️',
    defaultTagline: 'Drywall, Acabados, Pintura Profesional y Remodelaciones',
    defaultWarranty: '1 año de garantía estructural en acabados',
    examplePrompt: 'Ing. Roberto: 12 muros drywall m2 a 85, 25 pintura látex m2 a 18, traslado materiales 90',
    items: [
      { id: 'co-1', label: ' tabique Drywall estándar (por m²)', price: 85 },
      { id: 'co-2', label: 'Pintura látex 2 manos + empastado (m²)', price: 22 },
      { id: 'co-3', label: 'Enchape porcelanato / cerámico (m²)', price: 48 },
      { id: 'co-4', label: 'Cielo raso en baldosas acústicas (m²)', price: 75 },
      { id: 'co-5', label: 'Desmontaje y eliminación de desmonte', price: 180 },
    ],
  },
  {
    id: 'mecanica',
    name: 'Taller Mecánico / Autos',
    emoji: '🔧',
    defaultTagline: 'Mecánica Automotriz, Diagnóstico Electrónico y Mantenimiento',
    defaultWarranty: '60 días o 3,000 km de garantía en taller',
    examplePrompt: 'Toyota Yaris: afinamiento electrónico 160, cambio aceite sintético + filtro 190, frenos 120',
    items: [
      { id: 'me-1', label: 'Afinamiento electrónico completo', price: 160 },
      { id: 'me-2', label: 'Cambio de aceite + filtro (mano de obra)', price: 70 },
      { id: 'me-3', label: 'Cambio de pastillas de freno delanteras', price: 110 },
      { id: 'me-4', label: 'Escaneo computarizado multimarca', price: 60 },
      { id: 'me-5', label: 'Mantenimiento de suspensión / alineamiento', price: 140 },
    ],
  },
  {
    id: 'melamina',
    name: 'Melamina & Carpintería',
    emoji: '🪚',
    defaultTagline: 'Muebles en Melamina a Medida, Cocinas y Closets',
    defaultWarranty: '1 año de garantía en herrajes y estructura',
    examplePrompt: 'Familia Vargas: repostero alto y bajo 1450, escritorio flotante 18mm 390, instalación 120',
    items: [
      { id: 'ml-1', label: 'Repostero de cocina en melamina 18mm (ml)', price: 680 },
      { id: 'ml-2', label: 'Closet empotrado con cajonería telescópica', price: 1350 },
      { id: 'ml-3', label: 'Escritorio ejecutivo a medida 18mm', price: 420 },
      { id: 'ml-4', label: 'Centro de entretenimiento / panel TV', price: 790 },
      { id: 'ml-5', label: 'Transporte e instalación en domicilio', price: 120 },
    ],
  },
  {
    id: 'clima_camaras',
    name: 'Cámaras & Aire Acond.',
    emoji: '❄️',
    defaultTagline: 'Seguridad Electrónica CCTV, Redes y Climatización',
    defaultWarranty: '1 año de garantía en equipos e instalación',
    examplePrompt: 'Botica San Juan: 4 cámaras Hikvision 2MP a 145, DVR 4 canales + disco 1TB 390, instalación 240',
    items: [
      { id: 'cc-1', label: 'Mantenimiento preventivo Aire Acond. Split', price: 130 },
      { id: 'cc-2', label: 'Instalación de cámara de seguridad IP / HD', price: 95 },
      { id: 'cc-3', label: 'Kit 4 cámaras Full HD + DVR + Disco 1TB', price: 980 },
      { id: 'cc-4', label: 'Recarga de gas refrigerante R410A', price: 160 },
      { id: 'cc-5', label: 'Punto de red cableado UTP Cat6 certificado', price: 75 },
    ],
  },
  {
    id: 'audiovisual',
    name: 'Video, Web & Digital',
    emoji: '🎬',
    defaultTagline: 'Producción Audiovisual, Páginas Web y Automatización',
    defaultWarranty: 'Incluye 2 rondas de ajustes y soporte post-entrega',
    examplePrompt: 'Clínica Sonrisa: pack 4 reels comerciales 240, sesión grabación 2h 180, landing page 650',
    items: [
      { id: 'av-1', label: 'Edición dinámica de Reel / TikTok comercial', price: 70 },
      { id: 'av-2', label: 'Paquete mensual x4 Reels listos para publicar', price: 240 },
      { id: 'av-3', label: 'Landing Page rápida conectada a WhatsApp', price: 650 },
      { id: 'av-4', label: 'Optimización de Perfil de Negocio en Google Maps', price: 150 },
      { id: 'av-5', label: 'Automatización de atención / Chatbot IA', price: 480 },
    ],
  },
  {
    id: 'general',
    name: 'Servicios Generales',
    emoji: '✨',
    defaultTagline: 'Servicios Profesionales y Soluciones a Medida',
    defaultWarranty: 'Garantía total de conformidad en la entrega',
    examplePrompt: 'Cliente Juan Pérez: servicio principal 250, materiales e insumos 120, movilidad 30',
    items: [
      { id: 'ge-1', label: 'Servicio técnico / Mano de obra principal', price: 150 },
      { id: 'ge-2', label: 'Materiales e insumos requeridos', price: 120 },
      { id: 'ge-3', label: 'Visita de evaluación y diagnóstico', price: 50 },
      { id: 'ge-4', label: 'Movilidad / Entrega a domicilio', price: 30 },
    ],
  },
];

export function getRubroConfig(id: RubroId): RubroConfig {
  return RUBROS.find((r) => r.id === id) ?? RUBROS[0];
}
