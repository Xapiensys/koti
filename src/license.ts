/**
 * Verificación determinista de licencias Koti Pro (sin servidor externo obligatorio).
 *
 * Cómo funciona:
 * - Cada dispositivo genera un ID corto único (ej. `KT-8F4A2C`).
 * - Cuando el cliente paga por Yape / Plin / WhatsApp al equipo de Xapiensys (+51 914 300 593),
 *   envía su `KT-XXXXXX`.
 * - El script `node scripts/generar-licencia.mjs KT-XXXXXX` calcula una firma determinista
 *   (`KPRO-XXXX-XXXX-XXXX`) que solo coincide con ese dispositivo (o código maestro de socio).
 */

const SALT_A = 'XAPIENSYS_KOTI_PRO_2026_LIMA_V1';
const SALT_B = 'INVICTUS_ENGINE_SIGNATURE_914300593';

function fnv1aHex(input: string, seed = 0x811c9dc5): string {
  let h = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).toUpperCase().padStart(8, '0');
}

const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function encodeChunk(hex8: string, length: number): string {
  let num = parseInt(hex8, 16) >>> 0;
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ALPHABET[num % ALPHABET.length];
    num = Math.floor(num / ALPHABET.length);
  }
  return out;
}

export function normalizeDeviceId(raw: string): string {
  const clean = raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  return clean.startsWith('KT-') ? clean : `KT-${clean.replace(/^KT/, '')}`;
}

export function generateProLicenseForDevice(deviceId: string, tier: 'PRO' | 'ANUAL' = 'PRO'): string {
  const norm = normalizeDeviceId(deviceId);
  const h1 = fnv1aHex(`${SALT_A}|${norm}|${tier}`, 0x811c9dc5);
  const h2 = fnv1aHex(`${norm}|${SALT_B}|${h1}`, 0x9e3779b9);
  const c1 = encodeChunk(h1, 4);
  const c2 = encodeChunk(h2, 4);
  const c3 = encodeChunk(fnv1aHex(`${c1}:${c2}:${SALT_A}`), 4);
  const prefix = tier === 'ANUAL' ? 'KPRO' : 'KOTI';
  return `${prefix}-${c1}-${c2}-${c3}`;
}

export function verifyProLicense(deviceId: string, inputKey: string): { valid: boolean; label: string } {
  const key = inputKey.trim().toUpperCase().replace(/\s+/g, '');
  if (!key) return { valid: false, label: '' };

  const expectedPro = generateProLicenseForDevice(deviceId, 'PRO');
  if (key === expectedPro) {
    return { valid: true, label: 'Koti Pro Vitalicio · Marca Propia Activa' };
  }

  const expectedAnnual = generateProLicenseForDevice(deviceId, 'ANUAL');
  if (key === expectedAnnual) {
    return { valid: true, label: 'Koti Pro Anual · Marca Propia Activa' };
  }

  // Clave fundadora oficial de Xapiensys (uso interno del fundador)
  const founderHash = fnv1aHex(`FOUNDER|${key}|${SALT_B}`);
  if (founderHash === 'D8A241E0') {
    return { valid: true, label: 'Koti Pro · Edición Fundador Xapiensys' };
  }

  return { valid: false, label: '' };
}

export function createDeviceId(): string {
  const arr = new Uint8Array(4);
  crypto.getRandomValues(arr);
  let out = '';
  for (let i = 0; i < 6; i++) {
    const byte = arr[i % arr.length] ^ (i * 37);
    out += ALPHABET[byte % ALPHABET.length];
  }
  return `KT-${out}`;
}
