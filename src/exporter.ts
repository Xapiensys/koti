import { CURRENCIES, getRubroConfig } from './presets';
import { calculateTotals, formatMoney, round2 } from './parser';
import type { BusinessProfile, QuoteDocument, ThemeId } from './types';

interface Palette {
  pageBg: string;
  cardBg: string;
  headerBg: string;
  headerBg2: string;
  headerText: string;
  headerMuted: string;
  accent: string;
  accentSoft: string;
  ink: string;
  muted: string;
  line: string;
  rowAlt: string;
  totalBg: string;
  totalText: string;
  isDark: boolean;
}

function getPalette(theme: ThemeId, customColor: string, isPro: boolean): Palette {
  const proAccent = isPro && customColor ? customColor : '';
  switch (theme) {
    case 'obsidiana':
      return {
        pageBg: '#090b12',
        cardBg: '#111420',
        headerBg: '#0d101b',
        headerBg2: '#17132e',
        headerText: '#f4f7fc',
        headerMuted: '#94a3b8',
        accent: proAccent || '#00f0ff',
        accentSoft: 'rgba(0, 240, 255, 0.13)',
        ink: '#edf2f9',
        muted: '#94a3b8',
        line: 'rgba(255, 255, 255, 0.09)',
        rowAlt: 'rgba(255, 255, 255, 0.03)',
        totalBg: proAccent || '#00f0ff',
        totalText: '#041217',
        isDark: true,
      };
    case 'industrial':
      return {
        pageBg: '#0f172a',
        cardBg: '#1e293b',
        headerBg: '#090d16',
        headerBg2: '#1e293b',
        headerText: '#f8fafc',
        headerMuted: '#94a3b8',
        accent: proAccent || '#f59e0b',
        accentSoft: 'rgba(245, 158, 11, 0.15)',
        ink: '#f1f5f9',
        muted: '#94a3b8',
        line: 'rgba(255, 255, 255, 0.1)',
        rowAlt: 'rgba(255, 255, 255, 0.035)',
        totalBg: proAccent || '#f59e0b',
        totalText: '#140c00',
        isDark: true,
      };
    case 'marfil':
      return {
        pageBg: '#f3ede2',
        cardBg: '#fffdf9',
        headerBg: '#1f1a15',
        headerBg2: '#33291e',
        headerText: '#fdfaf5',
        headerMuted: '#d6c9b6',
        accent: proAccent || '#b08448',
        accentSoft: 'rgba(176, 132, 72, 0.13)',
        ink: '#211b14',
        muted: '#6e6254',
        line: 'rgba(33, 27, 20, 0.1)',
        rowAlt: 'rgba(176, 132, 72, 0.05)',
        totalBg: '#1f1a15',
        totalText: '#fdfaf5',
        isDark: false,
      };
    case 'suizo':
    default:
      return {
        pageBg: '#eef2f6',
        cardBg: '#ffffff',
        headerBg: '#0f172a',
        headerBg2: '#0f766e',
        headerText: '#ffffff',
        headerMuted: '#cbd5e1',
        accent: proAccent || '#0d9488',
        accentSoft: 'rgba(13, 148, 136, 0.11)',
        ink: '#0f172a',
        muted: '#64748b',
        line: '#e2e8f0',
        rowAlt: '#f8fafc',
        totalBg: '#0f172a',
        totalText: '#ffffff',
        isDark: false,
      };
  }
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/);
  if (!words.length || !words[0]) return [''];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function formatDateEs(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return iso.slice(0, 10);
  }
}

export interface RenderOptions {
  format: 'card' | 'a4';
}

export async function renderDocumentToCanvas(
  doc: QuoteDocument,
  profile: BusinessProfile,
  isPro: boolean,
  opts: RenderOptions = { format: 'card' },
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Ignore
    }
  }

  const pal = getPalette(doc.theme, profile.brandColor, isPro);
  const symbol = CURRENCIES[profile.currency]?.symbol ?? 'S/';
  const rubro = getRubroConfig(profile.rubro);
  const totals = calculateTotals(doc.items, doc.taxMode, doc.discount);
  const logoImg = isPro && profile.logoDataUrl ? await loadImage(profile.logoDataUrl) : null;

  const W = opts.format === 'a4' ? 1240 : 1080;
  const outerPad = opts.format === 'a4' ? 64 : 44;
  const cardW = W - outerPad * 2;
  const innerPad = 56;
  const contentW = cardW - innerPad * 2;

  // Pre-medir altura dinámica de los ítems y notas
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d')!;
  const descColW = contentW - 330;

  mctx.font = '600 26px Inter, system-ui, sans-serif';
  const safeItems =
    doc.items.length > 0
      ? doc.items
      : [{ id: 'empty', description: 'Agrega servicios o dicta un mensaje arriba', qty: 1, unitPrice: 0 }];

  const measuredItems = safeItems.map((it) => {
    const lines = wrapLines(mctx, it.description || 'Servicio', descColW);
    const rowH = Math.max(76, lines.length * 34 + 34);
    return { item: it, lines, rowH };
  });

  const itemsTotalH = measuredItems.reduce((s, r) => s + r.rowH, 0);

  mctx.font = '400 22px Inter, system-ui, sans-serif';
  const noteLines = doc.notes.trim() ? wrapLines(mctx, doc.notes.trim(), contentW - 44) : [];
  const notesBlockH = noteLines.length > 0 ? noteLines.length * 30 + 68 : 0;

  const headerH = 260;
  const metaRowH = doc.clientName || doc.projectTitle ? 148 : 96;
  const tableHeaderH = 58;
  const totalsBlockH = 190 + (totals.discount > 0 ? 40 : 0) + (doc.taxMode !== 'none' ? 40 : 0);
  const conditionsH = 148;
  const footerH = isPro ? 92 : 104;

  const rawCardH =
    headerH + metaRowH + tableHeaderH + itemsTotalH + 36 + totalsBlockH + notesBlockH + conditionsH + footerH;
  const minTotalH = opts.format === 'a4' ? Math.round((W * 297) / 210) : 0;
  const H = Math.max(minTotalH, rawCardH + outerPad * 2);
  const cardH = H - outerPad * 2;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // 1. Fondo exterior
  ctx.fillStyle = pal.pageBg;
  ctx.fillRect(0, 0, W, H);

  if (pal.isDark) {
    const glow = ctx.createRadialGradient(W * 0.18, 120, 20, W * 0.18, 120, 560);
    glow.addColorStop(0, 'rgba(0, 240, 255, 0.12)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  }

  // 2. Sombra + Tarjeta principal
  ctx.save();
  ctx.shadowColor = pal.isDark ? 'rgba(0, 0, 0, 0.55)' : 'rgba(15, 23, 42, 0.12)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 16;
  roundRect(ctx, outerPad, outerPad, cardW, cardH, 28);
  ctx.fillStyle = pal.cardBg;
  ctx.fill();
  ctx.restore();

  // Borde sutil de la tarjeta
  roundRect(ctx, outerPad, outerPad, cardW, cardH, 28);
  ctx.strokeStyle = pal.line;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Clip al interior de la tarjeta
  ctx.save();
  roundRect(ctx, outerPad, outerPad, cardW, cardH, 28);
  ctx.clip();

  // 3. Cabecera editorial
  const hdrGrad = ctx.createLinearGradient(outerPad, outerPad, outerPad + cardW, outerPad + headerH);
  hdrGrad.addColorStop(0, pal.headerBg);
  hdrGrad.addColorStop(1, pal.headerBg2);
  ctx.fillStyle = hdrGrad;
  ctx.fillRect(outerPad, outerPad, cardW, headerH);

  // Línea superior luminosa de acento
  ctx.fillStyle = pal.accent;
  ctx.fillRect(outerPad, outerPad, cardW, 7);

  // Orbe decorativo sutil en la cabecera
  ctx.save();
  ctx.beginPath();
  ctx.arc(outerPad + cardW - 60, outerPad + 40, 190, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  const leftX = outerPad + innerPad;
  const rightX = outerPad + cardW - innerPad;
  let curY = outerPad + 54;

  // Logo Pro o Emblema de Iniciales
  let brandTextX = leftX;
  if (logoImg) {
    const logoSize = 92;
    ctx.save();
    roundRect(ctx, leftX, curY, logoSize, logoSize, 20);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();
    ctx.clip();
    const scale = Math.min(logoSize / logoImg.width, logoSize / logoImg.height);
    const dw = logoImg.width * scale;
    const dh = logoImg.height * scale;
    ctx.drawImage(logoImg, leftX + (logoSize - dw) / 2, curY + (logoSize - dh) / 2, dw, dh);
    ctx.restore();
    brandTextX = leftX + logoSize + 24;
  } else {
    const badgeSize = 84;
    roundRect(ctx, leftX, curY + 4, badgeSize, badgeSize, 20);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2;
    ctx.stroke();

    const initials = (profile.businessName || profile.ownerName || 'KT')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');
    ctx.fillStyle = pal.headerText;
    ctx.font = '700 32px "Space Grotesk", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials || 'KT', leftX + badgeSize / 2, curY + 4 + badgeSize / 2 + 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    brandTextX = leftX + badgeSize + 24;
  }

  // Nombre del negocio / profesional
  const displayBiz = profile.businessName.trim() || profile.ownerName.trim() || 'Servicio Profesional';
  ctx.fillStyle = pal.headerText;
  ctx.font = '700 36px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(displayBiz.slice(0, 32), brandTextX, curY + 38);

  ctx.fillStyle = pal.headerMuted;
  ctx.font = '500 21px Inter, system-ui, sans-serif';
  const subLine = (profile.tagline.trim() || rubro.defaultTagline).slice(0, 52);
  ctx.fillText(subLine, brandTextX, curY + 70);

  const contactBits = [
    profile.documentId ? `RUC/ID: ${profile.documentId}` : '',
    profile.phone ? `WhatsApp: ${profile.phone}` : '',
  ].filter(Boolean);
  if (contactBits.length > 0) {
    ctx.fillStyle = pal.accent;
    ctx.font = '600 19px Inter, system-ui, sans-serif';
    ctx.fillText(contactBits.join('  ·  '), brandTextX, curY + 102);
  }

  // Etiqueta derecha: COTIZACIÓN o CONSTANCIA / RECIBO
  const badgeLabel = doc.mode === 'recibo' ? 'RECIBO / ATENCIÓN' : 'COTIZACIÓN';
  ctx.font = '700 18px "Space Grotesk", monospace';
  const badgeW = ctx.measureText(badgeLabel).width + 36;
  roundRect(ctx, rightX - badgeW, curY + 2, badgeW, 38, 99);
  ctx.fillStyle = doc.mode === 'recibo' ? '#25d366' : pal.accent;
  ctx.fill();

  ctx.fillStyle = doc.mode === 'recibo' ? '#04140a' : pal.totalText;
  ctx.textAlign = 'center';
  ctx.fillText(badgeLabel, rightX - badgeW / 2, curY + 27);

  ctx.textAlign = 'right';
  ctx.fillStyle = pal.headerText;
  ctx.font = '700 32px "Space Grotesk", monospace';
  ctx.fillText(doc.code, rightX, curY + 78);

  ctx.fillStyle = pal.headerMuted;
  ctx.font = '500 20px Inter, system-ui, sans-serif';
  ctx.fillText(`Fecha: ${formatDateEs(doc.createdAt)}`, rightX, curY + 108);
  ctx.textAlign = 'left';

  // 4. Banda de Cliente y Trabajo
  curY = outerPad + headerH + 34;
  roundRect(ctx, leftX, curY, contentW, metaRowH - 36, 18);
  ctx.fillStyle = pal.rowAlt;
  ctx.fill();
  ctx.strokeStyle = pal.line;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = pal.muted;
  ctx.font = '700 16px "Space Grotesk", monospace';
  ctx.fillText('PREPARADO PARA', leftX + 26, curY + 32);

  ctx.fillStyle = pal.ink;
  ctx.font = '700 27px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText((doc.clientName.trim() || 'Cliente General').slice(0, 42), leftX + 26, curY + 68);

  if (doc.projectTitle.trim()) {
    ctx.fillStyle = pal.muted;
    ctx.font = '500 21px Inter, system-ui, sans-serif';
    ctx.fillText(` Referencia: ${doc.projectTitle.trim().slice(0, 58)}`, leftX + 24, curY + 98);
  }

  // Validez o estado Pagado a la derecha del bloque cliente
  ctx.textAlign = 'right';
  if (doc.mode === 'recibo') {
    ctx.fillStyle = '#16a34a';
    ctx.font = '700 22px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText('✓ TRABAJO CONFORME', rightX - 26, curY + 62);
  } else {
    ctx.fillStyle = pal.muted;
    ctx.font = '600 18px Inter, system-ui, sans-serif';
    ctx.fillText(`Válida por ${doc.validityDays} días`, rightX - 26, curY + 62);
  }
  ctx.textAlign = 'left';

  // 5. Cabecera de tabla de ítems
  curY += metaRowH - 12;
  roundRect(ctx, leftX, curY, contentW, 48, 12);
  ctx.fillStyle = pal.accentSoft;
  ctx.fill();

  ctx.fillStyle = pal.isDark ? pal.accent : pal.ink;
  ctx.font = '700 17px "Space Grotesk", monospace';
  ctx.fillText('DESCRIPCIÓN DEL SERVICIO / ÍTEM', leftX + 22, curY + 30);
  ctx.textAlign = 'center';
  ctx.fillText('CANT.', rightX - 260, curY + 30);
  ctx.textAlign = 'right';
  ctx.fillText('P. UNIT.', rightX - 135, curY + 30);
  ctx.fillText('IMPORTE', rightX - 20, curY + 30);
  ctx.textAlign = 'left';

  curY += 56;

  // 6. Filas de ítems
  measuredItems.forEach((row, idx) => {
    if (idx % 2 === 1) {
      roundRect(ctx, leftX, curY, contentW, row.rowH, 10);
      ctx.fillStyle = pal.rowAlt;
      ctx.fill();
    }

    ctx.fillStyle = pal.ink;
    ctx.font = '600 25px Inter, system-ui, sans-serif';
    row.lines.forEach((ln, li) => {
      ctx.fillText(ln, leftX + 20, curY + 38 + li * 34);
    });

    const lineTotal = round2(row.item.qty * row.item.unitPrice);
    ctx.fillStyle = pal.muted;
    ctx.font = '600 23px "Space Grotesk", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(row.item.qty), rightX - 260, curY + 40);

    ctx.textAlign = 'right';
    ctx.fillText(formatMoney(row.item.unitPrice, symbol), rightX - 135, curY + 40);

    ctx.fillStyle = pal.ink;
    ctx.font = '700 25px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText(formatMoney(lineTotal, symbol), rightX - 20, curY + 40);
    ctx.textAlign = 'left';

    // Línea divisoria inferior
    ctx.fillStyle = pal.line;
    ctx.fillRect(leftX + 12, curY + row.rowH - 1, contentW - 24, 1);
    curY += row.rowH;
  });

  curY += 28;

  // 7. Bloque de Totales
  const totBoxW = 430;
  const totBoxX = rightX - totBoxW;
  let totY = curY;

  if (totals.discount > 0 || doc.taxMode !== 'none') {
    ctx.font = '500 22px Inter, system-ui, sans-serif';
    ctx.fillStyle = pal.muted;
    ctx.fillText('Subtotal', totBoxX + 16, totY + 26);
    ctx.textAlign = 'right';
    ctx.fillStyle = pal.ink;
    ctx.fillText(formatMoney(totals.netBeforeTax, symbol), rightX - 16, totY + 26);
    ctx.textAlign = 'left';
    totY += 38;
  }

  if (totals.discount > 0) {
    ctx.font = '500 22px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#10b981';
    ctx.fillText('Descuento aplicado', totBoxX + 16, totY + 26);
    ctx.textAlign = 'right';
    ctx.fillText(`- ${formatMoney(totals.discount, symbol)}`, rightX - 16, totY + 26);
    ctx.textAlign = 'left';
    totY += 38;
  }

  if (doc.taxMode !== 'none') {
    ctx.font = '500 22px Inter, system-ui, sans-serif';
    ctx.fillStyle = pal.muted;
    ctx.fillText(totals.taxLabel, totBoxX + 16, totY + 26);
    ctx.textAlign = 'right';
    ctx.fillStyle = pal.ink;
    ctx.fillText(formatMoney(totals.taxAmount, symbol), rightX - 16, totY + 26);
    ctx.textAlign = 'left';
    totY += 42;
  }

  // Caja Total Destacada
  roundRect(ctx, totBoxX, totY + 6, totBoxW, 88, 18);
  ctx.fillStyle = doc.mode === 'recibo' ? '#25d366' : pal.totalBg;
  ctx.fill();

  const finalTextCol = doc.mode === 'recibo' ? '#04140a' : pal.totalText;
  ctx.fillStyle = finalTextCol;
  ctx.font = '700 20px "Space Grotesk", monospace';
  ctx.fillText(doc.mode === 'recibo' ? 'TOTAL PAGADO' : 'TOTAL', totBoxX + 26, totY + 58);

  ctx.textAlign = 'right';
  ctx.font = '700 38px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(formatMoney(totals.grandTotal, symbol), rightX - 26, totY + 63);
  ctx.textAlign = 'left';

  curY = totY + 118;

  // 8. Notas adicionales (si existen)
  if (noteLines.length > 0) {
    roundRect(ctx, leftX, curY, contentW, notesBlockH - 18, 14);
    ctx.fillStyle = pal.rowAlt;
    ctx.fill();
    ctx.fillStyle = pal.muted;
    ctx.font = '700 16px "Space Grotesk", monospace';
    ctx.fillText('OBSERVACIONES / ALCANCE', leftX + 22, curY + 28);
    ctx.fillStyle = pal.ink;
    ctx.font = '400 21px Inter, system-ui, sans-serif';
    noteLines.forEach((nl, i) => {
      ctx.fillText(nl, leftX + 22, curY + 58 + i * 30);
    });
    curY += notesBlockH;
  }

  // 9. Garantía y Medios de Pago
  const bottomAnchorY = outerPad + cardH - footerH - conditionsH + 14;
  const condY = Math.max(curY + 8, bottomAnchorY);

  ctx.fillStyle = pal.line;
  ctx.fillRect(leftX, condY, contentW, 1.5);

  const halfW = (contentW - 32) / 2;
  ctx.fillStyle = pal.muted;
  ctx.font = '700 16px "Space Grotesk", monospace';
  ctx.fillText('GARANTÍA Y RESPALDO', leftX, condY + 34);
  ctx.fillStyle = pal.ink;
  ctx.font = '500 20px Inter, system-ui, sans-serif';
  ctx.fillText((doc.warrantyText || rubro.defaultWarranty).slice(0, 48), leftX, condY + 66);

  ctx.fillStyle = pal.muted;
  ctx.font = '700 16px "Space Grotesk", monospace';
  ctx.fillText('CONDICIONES / MEDIOS DE PAGO', leftX + halfW + 32, condY + 34);
  ctx.fillStyle = pal.ink;
  ctx.font = '500 20px Inter, system-ui, sans-serif';
  const payText = doc.mode === 'recibo' ? profile.paymentInfo : doc.paymentTerms || profile.paymentInfo;
  ctx.fillText((payText || 'Yape / Plin / Transferencia').slice(0, 48), leftX + halfW + 32, condY + 66);
  if (profile.paymentInfo && doc.mode === 'cotizacion') {
    ctx.fillStyle = pal.muted;
    ctx.font = '500 18px Inter, system-ui, sans-serif';
    ctx.fillText(profile.paymentInfo.slice(0, 52), leftX + halfW + 32, condY + 95);
  }

  // 10. Pie de tarjeta (Marca propia Pro vs Sello viral Xapiensys)
  const ftrY = outerPad + cardH - footerH;
  ctx.fillStyle = pal.isDark ? 'rgba(0, 0, 0, 0.28)' : 'rgba(15, 23, 42, 0.04)';
  ctx.fillRect(outerPad, ftrY, cardW, footerH);

  if (isPro) {
    ctx.fillStyle = pal.muted;
    ctx.font = '600 19px Inter, system-ui, sans-serif';
    const leftFooter = [displayBiz, profile.address].filter(Boolean).join('  ·  ');
    ctx.fillText(leftFooter.slice(0, 65), leftX, ftrY + 54);

    ctx.textAlign = 'right';
    ctx.fillStyle = pal.accent;
    ctx.font = '700 19px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText('DOCUMENTO VERIFICADO', rightX, ftrY + 54);
    ctx.textAlign = 'left';
  } else {
    // Sello elegante y viral de Koti by Xapiensys
    ctx.fillStyle = pal.muted;
    ctx.font = '500 20px Inter, system-ui, sans-serif';
    ctx.fillText('Cotización generada en 30 segundos con ', leftX, ftrY + 58);
    const prefixW = ctx.measureText('Cotización generada en 30 segundos con ').width;
    ctx.fillStyle = pal.isDark ? '#00f0ff' : '#0f766e';
    ctx.font = '700 21px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText('Koti · xapiensys.com', leftX + prefixW, ftrY + 58);

    ctx.textAlign = 'right';
    ctx.fillStyle = pal.muted;
    ctx.font = '600 18px "Space Grotesk", monospace';
    ctx.fillText('XAPIENSYS.COM/PRODUCTOS', rightX, ftrY + 58);
    ctx.textAlign = 'left';
  }

  ctx.restore();
  return canvas;
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png', quality = 0.94): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('No se pudo exportar la imagen'))),
      type,
      quality,
    );
  });
}

/**
 * Empaqueta un lienzo A4 en un archivo PDF 1.4 válido y universal sin librerías externas (0 KB extra).
 */
export async function renderDocumentToPdfBlob(
  doc: QuoteDocument,
  profile: BusinessProfile,
  isPro: boolean,
): Promise<Blob> {
  const canvas = await renderDocumentToCanvas(doc, profile, isPro, { format: 'a4' });
  const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', 0.93);
  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());

  // Dimensiones A4 en puntos PDF (72 pt/in): 595.28 x 841.89
  const pageW = 595.28;
  const pageH = Number(((pageW * canvas.height) / canvas.width).toFixed(2));

  const encoder = new TextEncoder();
  const chunks: BlobPart[] = [];
  const offsets: number[] = [];
  let length = 0;

  const pushStr = (s: string) => {
    const b = encoder.encode(s);
    chunks.push(b);
    length += b.byteLength;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(new Uint8Array(b));
    length += b.byteLength;
  };
  const markObj = () => {
    offsets.push(length);
  };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  // 1: Catalog
  markObj();
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  markObj();
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // 3: Page
  markObj();
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
  );

  // 4: Image XObject (DCTDecode = JPEG nativo en PDF)
  markObj();
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.byteLength} >>\nstream\n`,
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  // 5: Content stream
  const contentStream = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
  const contentBytes = encoder.encode(contentStream);
  markObj();
  pushStr(`5 0 obj\n<< /Length ${contentBytes.byteLength} >>\nstream\n`);
  pushBytes(contentBytes);
  pushStr('endstream\nendobj\n');

  // Xref
  const xrefOffset = length;
  pushStr(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`);
  for (const off of offsets) {
    pushStr(`${String(off).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`,
  );

  return new Blob(chunks, { type: 'application/pdf' });
}
