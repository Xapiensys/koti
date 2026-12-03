import assert from 'node:assert/strict';
import { calculateTotals, parseWhatsAppInput } from '../src/parser.ts';
import { generateProLicenseForDevice, verifyProLicense } from '../src/license.ts';

// 1. Mensaje estilo WhatsApp con destinatario y capacidades técnicas (480GB, Windows 11)
{
  const res = parseWhatsAppInput(
    'Para Carlos Gómez: disco SSD 480GB 165, formateo Windows 11 con backup 80, limpieza térmica 50',
  );
  assert.equal(res.clientName, 'Carlos Gómez');
  assert.equal(res.items.length, 3);
  assert.deepEqual(res.items[0], { description: 'Disco SSD 480GB', qty: 1, unitPrice: 165 });
  assert.deepEqual(res.items[1], { description: 'Formateo Windows 11 con backup', qty: 1, unitPrice: 80 });
  assert.deepEqual(res.items[2], { description: 'Limpieza térmica', qty: 1, unitPrice: 50 });
}

// 2. Cantidades múltiples ("3 puntos... a 65", "2x ...", "c/u")
{
  const res = parseWhatsAppInput(
    'Sra. Elena: 3 puntos de tomacorriente a 65 c/u, 2x llave termomagnética 140 y visita técnica S/ 40',
  );
  assert.equal(res.clientName, 'Sra. Elena');
  assert.equal(res.items.length, 3);
  assert.deepEqual(res.items[0], { description: 'Puntos de tomacorriente', qty: 3, unitPrice: 65 });
  assert.deepEqual(res.items[1], { description: 'Llave termomagnética', qty: 2, unitPrice: 140 });
  assert.deepEqual(res.items[2], { description: 'Visita técnica', qty: 1, unitPrice: 40 });
}

// 3. Miles con coma y saltos de línea
{
  const res = parseWhatsAppInput('Closet melamina 18mm S/ 1,350\nInstalación en domicilio 120');
  assert.equal(res.items.length, 2);
  assert.equal(res.items[0].unitPrice, 1350);
  assert.equal(res.items[1].unitPrice, 120);
}

// 4. Cálculo de totales e IGV
{
  const totals = calculateTotals(
    [
      { id: '1', description: 'Punto red', qty: 3, unitPrice: 65 },
      { id: '2', description: 'Switch', qty: 1, unitPrice: 105 },
    ],
    'plus18',
    0,
  );
  assert.equal(totals.itemsSubtotal, 300);
  assert.equal(totals.taxAmount, 54);
  assert.equal(totals.grandTotal, 354);
}

// 5. Licencias Koti Pro deterministas
{
  const dev = 'KT-8F4A2C';
  const key = generateProLicenseForDevice(dev, 'PRO');
  assert.equal(verifyProLicense(dev, key).valid, true);
  assert.equal(verifyProLicense('KT-999999', key).valid, false);
}

console.log('✅ Todos los tests de Koti pasaron al 100%');
