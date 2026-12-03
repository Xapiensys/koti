#!/usr/bin/env node
/**
 * Generador instantáneo de licencias Koti Pro para clientes que pagan por Yape / Plin / WhatsApp.
 *
 * Uso:
 *   node scripts/generar-licencia.mjs KT-8F4A2C
 *   node scripts/generar-licencia.mjs KT-8F4A2C ANUAL
 */

const SALT_A = 'XAPIENSYS_KOTI_PRO_2026_LIMA_V1';
const SALT_B = 'INVICTUS_ENGINE_SIGNATURE_914300593';
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function fnv1aHex(input, seed = 0x811c9dc5) {
  let h = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).toUpperCase().padStart(8, '0');
}

function encodeChunk(hex8, length) {
  let num = parseInt(hex8, 16) >>> 0;
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ALPHABET[num % ALPHABET.length];
    num = Math.floor(num / ALPHABET.length);
  }
  return out;
}

function normalizeDeviceId(raw) {
  const clean = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  return clean.startsWith('KT-') ? clean : `KT-${clean.replace(/^KT/, '')}`;
}

function generate(deviceId, tier = 'PRO') {
  const norm = normalizeDeviceId(deviceId);
  const h1 = fnv1aHex(`${SALT_A}|${norm}|${tier}`, 0x811c9dc5);
  const h2 = fnv1aHex(`${norm}|${SALT_B}|${h1}`, 0x9e3779b9);
  const c1 = encodeChunk(h1, 4);
  const c2 = encodeChunk(h2, 4);
  const c3 = encodeChunk(fnv1aHex(`${c1}:${c2}:${SALT_A}`), 4);
  const prefix = tier === 'ANUAL' ? 'KPRO' : 'KOTI';
  return { norm, key: `${prefix}-${c1}-${c2}-${c3}` };
}

const rawDevice = process.argv[2];
const rawTier = (process.argv[3] || 'PRO').toUpperCase() === 'ANUAL' ? 'ANUAL' : 'PRO';

if (!rawDevice) {
  console.log('\n⚡ Generador de Licencias Koti Pro — Xapiensys');
  console.log('Uso: node scripts/generar-licencia.mjs <ID-DISPOSITIVO> [PRO|ANUAL]');
  console.log('Ejemplo: node scripts/generar-licencia.mjs KT-8F4A2C\n');
  process.exit(1);
}

const { norm, key } = generate(rawDevice, rawTier);
console.log('\n================================================');
console.log('  ⚡ LICENCIA KOTI PRO GENERADA (XAPIENSYS)');
console.log('================================================');
console.log(`  Equipo del cliente : ${norm}`);
console.log(`  Tipo de plan       : ${rawTier === 'ANUAL' ? 'Anual' : 'Vitalicio / Pro'}`);
console.log(`  Clave de activación: ${key}`);
console.log('================================================');
console.log('\nMensaje listo para pegar en WhatsApp:\n');
console.log(`¡Gracias por confiar en Xapiensys! 🙌 Aquí tienes tu clave oficial de *Koti Pro*:\n\n🔑 *${key}*\n\nÁbrela en Koti → botón *Pro* → pega tu clave y listo: ya tienes tu propio logo, cero marca de agua y cotizaciones ilimitadas.\n`);
