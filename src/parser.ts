import type { QuoteDocument, QuoteItem, TaxMode } from './types';

export interface ParsedQuickInput {
  clientName?: string;
  items: Omit<QuoteItem, 'id'>[];
}

/**
 * Convierte un mensaje natural estilo WhatsApp o dictado de voz en ítems estructurados.
 *
 * Ejemplos que entiende sin esfuerzo ("con los ojos cerrados"):
 * - "Para Carlos Gómez: cambio disco SSD 480GB 180, formateo Windows 11 80, limpieza 45"
 * - "3 puntos de red a 65, 2 cámaras Hikvision 145 c/u, instalación 150"
 * - "2x mantenimiento aire 120 + recarga gas 160"
 * - "Pintura sala S/ 350\nEnchape cocina S/. 480"
 */
export function parseWhatsAppInput(raw: string): ParsedQuickInput {
  let text = raw.trim();
  if (!text) return { items: [] };

  let clientName: string | undefined;

  // 1. Detectar destinatario opcional al inicio: "Para Juan Pérez: ...", "Cliente: María - ..."
  const clientHeader = text.match(
    /^(?:para|cliente|atenci[oó]n|sr\.?|sra\.?|srta\.?|ing\.?|dr\.?|empresa)\s+([^:;\n—–-]{2,45})\s*[:;\n—–-]\s*(.+)$/is,
  );
  if (clientHeader) {
    const prefixWord = text.match(/^(sr\.?|sra\.?|srta\.?|ing\.?|dr\.?)\s+/i);
    const titlePrefix = prefixWord ? `${capitalizeWord(prefixWord[1])} ` : '';
    clientName = `${titlePrefix}${cleanTitle(clientHeader[1])}`.trim();
    text = clientHeader[2].trim();
  } else {
    // Caso "Toyota Yaris: afinamiento 160, ..." o "Botica San Juan: 4 cámaras..."
    const colonLead = text.match(/^([A-Za-zÁÉÍÓÚÑáéíóúñ0-9 .&'-]{2,40}):\s+(.+)$/s);
    if (colonLead && !/\d+\s*(?:c\/u|soles|usd|s\/)/i.test(colonLead[1])) {
      clientName = cleanTitle(colonLead[1]);
      text = colonLead[2].trim();
    }
  }

  // 2. Proteger decimales tipo "1,500" o "120.50" antes de partir por comas
  // Reemplazamos comas de miles (ej. 1,250 -> 1250) cuando van seguidas de 3 dígitos exactos
  text = text.replace(/(\d),(\d{3})(?!\d)/g, '$1$2');

  // 3. Separar segmentos por saltos de línea, punto y coma, "+", o comas seguidas de texto
  const rawSegments = text
    .split(/(?:\r?\n|;|\s+\+\s+|,(?=\s*[^\d\s]|\s*\d+\s*[xX*a-zA-ZÁÉÍÓÚÑáéíóúñ]))/g)
    .flatMap((chunk) =>
      // También partir " y " SOLO cuando ambos lados terminan en un precio claro
      splitSafeConjunction(chunk),
    )
    .map((s) => s.trim())
    .filter(Boolean);

  const items: Omit<QuoteItem, 'id'>[] = [];

  for (const seg of rawSegments) {
    const parsed = parseSingleSegment(seg);
    if (parsed) items.push(parsed);
  }

  return { clientName, items };
}

function splitSafeConjunction(chunk: string): string[] {
  // Si hay " ... 180 y limpieza 50", partir en ese " y "
  const parts: string[] = [];
  const regex = /(\d+(?:\.\d{1,2})?(?:\s*(?:c\/u|cada\s+uno|soles|s\/\.?|\$))?)\s+y\s+(?=[A-Za-zÁÉÍÓÚÑáéíóúñ0-9])/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(chunk)) !== null) {
    const endOfLeft = match.index + match[1].length;
    parts.push(chunk.slice(lastIndex, endOfLeft));
    lastIndex = match.index + match[0].length;
  }
  parts.push(chunk.slice(lastIndex));
  return parts;
}

function parseSingleSegment(seg: string): Omit<QuoteItem, 'id'> | null {
  let s = seg
    .replace(/^[-•*▪›>]+\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return null;

  // Extraer sufijo de precio al final del segmento:
  // Soporta: "a S/ 145 c/u", "S/. 180", "$120", "150 soles", "85 cada uno", "180"
  const trailingPrice = s.match(
    /^(.*?)(?:\s+(?:por|a|en|-|–|:))?\s*(?:s\/\.?|usd|us\$|mx\$|cop|clp|\$|€)?\s*(\d+(?:[.,]\d{1,2})?)\s*(?:soles|pen|d[oó]lares|usd|pesos)?\s*(c\/u|cada\s+un[oa]|por\s+unidad|x\s*unid(?:ad)?)?\.?$/i,
  );

  if (!trailingPrice) {
    return null;
  }

  let descPart = trailingPrice[1].trim();
  const rawNumber = trailingPrice[2].replace(',', '.');
  const priceValue = Number.parseFloat(rawNumber);
  const explicitUnit = Boolean(trailingPrice[3]);
  const hadConnectorA = /\s+a\s*$/i.test(s.slice(0, s.length - (s.length - descPart.length)).trim()) ||
    /\s+a\s+(?:s\/\.?|\$)?\s*\d+(?:[.,]\d{1,2})?\s*(?:soles)?\s*(?:c\/u|cada\s+un[oa])?\.?$/i.test(s);

  if (!Number.isFinite(priceValue) || priceValue < 0) return null;

  // Limpiar conectores residuales al final de la descripción ("por", "a", "en", ":", "-")
  descPart = descPart.replace(/[\s:–—-]+$/, '').trim();

  // Detectar cantidad al inicio:
  // "3x cámaras...", "3 x cámaras...", "3 puntos de red..."
  // CUIDADO: No confundir "480GB" ni "18mm" al inicio, solo números enteros seguidos de espacio o "x"
  let qty = 1;
  const leadingMult = descPart.match(/^(\d{1,4})\s*[xX*]\s+(.+)$/);
  if (leadingMult) {
    qty = Math.max(1, Number.parseInt(leadingMult[1], 10));
    descPart = leadingMult[2].trim();
  } else {
    const leadingQty = descPart.match(/^(\d{1,4})\s+(?!gb\b|tb\b|mb\b|mm\b|cm\b|w\b|btu\b|mp\b|v\b|hz\b|h\b|horas?\b|d[ií]as?\b)(.+)$/i);
    if (leadingQty) {
      const candidateQty = Number.parseInt(leadingQty[1], 10);
      // Si dijo "3 puntos de red a 65" o "2 cámaras 145 c/u" o cantidad razonable (2..500)
      if (candidateQty >= 1 && candidateQty <= 999) {
        qty = candidateQty;
        descPart = leadingQty[2].trim();
        // Si escribió "2 cámaras en total 200" sin "a" ni "c/u", igual en cotización hablada
        // "2 cámaras 160" normalmente significa 160 c/u cuando lleva "a" o "c/u"; si no lleva "a" ni "c/u",
        // veamos: "3 puntos de tomacorriente 65" -> el técnico casi siempre dicta el precio unitario (65 c/u)
        // salvo que diga explícitamente "total".
        void explicitUnit;
        void hadConnectorA;
      }
    }
  }

  if (!descPart) descPart = 'Servicio técnico';

  return {
    description: capitalizeSentence(descPart),
    qty,
    unitPrice: round2(priceValue),
  };
}

function capitalizeWord(w: string): string {
  return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
}

function cleanTitle(s: string): string {
  return s
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((w) => (w.length > 2 ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(' ');
}

function capitalizeSentence(s: string): string {
  const clean = s.trim();
  if (!clean) return clean;
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export interface QuoteTotals {
  itemsSubtotal: number;
  discount: number;
  netBeforeTax: number;
  taxAmount: number;
  grandTotal: number;
  taxLabel: string;
}

export function calculateTotals(items: QuoteItem[], taxMode: TaxMode, discount = 0): QuoteTotals {
  const rawSum = round2(items.reduce((acc, it) => acc + Math.max(0, it.qty) * Math.max(0, it.unitPrice), 0));
  const safeDiscount = Math.min(rawSum, Math.max(0, round2(discount)));
  const afterDiscount = round2(rawSum - safeDiscount);

  if (taxMode === 'plus18') {
    const tax = round2(afterDiscount * 0.18);
    return {
      itemsSubtotal: rawSum,
      discount: safeDiscount,
      netBeforeTax: afterDiscount,
      taxAmount: tax,
      grandTotal: round2(afterDiscount + tax),
      taxLabel: 'IGV / IVA (18%)',
    };
  }

  if (taxMode === 'included') {
    const base = round2(afterDiscount / 1.18);
    const tax = round2(afterDiscount - base);
    return {
      itemsSubtotal: rawSum,
      discount: safeDiscount,
      netBeforeTax: base,
      taxAmount: tax,
      grandTotal: afterDiscount,
      taxLabel: 'IGV incl. (18%)',
    };
  }

  return {
    itemsSubtotal: rawSum,
    discount: safeDiscount,
    netBeforeTax: afterDiscount,
    taxAmount: 0,
    grandTotal: afterDiscount,
    taxLabel: '',
  };
}

export function formatMoney(amount: number, symbol: string): string {
  const formatted = amount.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${symbol} ${formatted}`;
}

export function buildWhatsAppSummaryText(
  doc: QuoteDocument,
  businessName: string,
  symbol: string,
  isPro: boolean,
): string {
  const totals = calculateTotals(doc.items, doc.taxMode, doc.discount);
  const greeting = doc.clientName ? `¡Hola *${doc.clientName}*! 👋` : '¡Hola! 👋';
  const kindLabel = doc.mode === 'recibo' ? 'Constancia de Atención / Recibo' : 'Cotización';
  const lines: string[] = [
    `${greeting} Te comparto la *${kindLabel} ${doc.code}* de *${businessName || 'nuestro servicio'}*:`,
    '',
  ];

  if (doc.projectTitle) {
    lines.push(`📌 *Trabajo:* ${doc.projectTitle}`);
  }

  for (const item of doc.items) {
    const lineTotal = round2(item.qty * item.unitPrice);
    const qtyStr = item.qty > 1 ? `${item.qty} × ` : '';
    lines.push(`• ${qtyStr}${item.description}: *${formatMoney(lineTotal, symbol)}*`);
  }

  if (totals.discount > 0) {
    lines.push(`• Descuento especial: -${formatMoney(totals.discount, symbol)}`);
  }
  if (doc.taxMode === 'plus18') {
    lines.push(`• IGV (18%): ${formatMoney(totals.taxAmount, symbol)}`);
  }

  lines.push('');
  lines.push(
    doc.mode === 'recibo'
      ? `✅ *TOTAL CANCELADO: ${formatMoney(totals.grandTotal, symbol)}*`
      : `💰 *TOTAL: ${formatMoney(totals.grandTotal, symbol)}*`,
  );

  if (doc.warrantyText) {
    lines.push(`🛡️ ${doc.warrantyText}`);
  }
  if (doc.mode === 'cotizacion' && doc.paymentTerms) {
    lines.push(`💳 ${doc.paymentTerms}`);
  }
  if (!isPro) {
    lines.push('');
    lines.push('⚡ _Cotizado en 30s con Koti · xapiensys.com/productos_');
  }

  return lines.join('\n');
}
