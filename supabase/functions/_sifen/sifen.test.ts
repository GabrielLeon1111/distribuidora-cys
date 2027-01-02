// Pruebas con los ejemplos oficiales del Manual Técnico v150.
// Correr:  node --test supabase/functions/_sifen/sifen.test.ts   (Node 24, sin instalar nada)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armarCdc, cdcLegible, cdcValido, codigoSeguridad, dvMod11 } from './cdc.ts';
import { urlQr } from './qr.ts';
import { ivaItem, totales } from './montos.ts';

// Manual §10.1 y §13.8.4
const CDC_MANUAL = '01444444017001001001452822017012515873260988';
const CSC_PRUEBA = 'ABCD0000000000000000000000000000'; // IdCSC 0001 del ambiente de pruebas (Guía de Pruebas)

test('dígito verificador de RUC (módulo 11)', () => {
  assert.equal(dvMod11('44444401'), 7);   // Manual §13.8.5: RUC 44444401-7
  assert.equal(dvMod11('00000001'), 9);   // XML de ejemplo: dRucEm 00000001, dDVEmi 9
  assert.equal(dvMod11('00000002'), 7);   // XML de ejemplo: dRucRec 00000002, dDVRec 7
});

test('CDC del ejemplo del Manual', () => {
  const c = armarCdc({
    tipo: 1, ruc: '44444401', dvRuc: 7, establecimiento: '001', punto: '001', numero: 14528,
    tipoContribuyente: 2, fechaEmision: '2017-01-25T09:35:17', tipoEmision: 1, codigoSeguridad: '587326098',
  });
  assert.equal(c, CDC_MANUAL);
  assert.ok(cdcValido(c));
  assert.equal(cdcLegible(c), '0144 4444 0170 0100 1001 4528 2201 7012 5158 7326 0988');
  assert.ok(!cdcValido(CDC_MANUAL.slice(0, 43) + '7'));
});

test('CDC rechaza datos mal formados', () => {
  assert.throws(() => armarCdc({
    tipo: 1, ruc: '123456789', dvRuc: 1, establecimiento: '001', punto: '001', numero: 1,
    tipoContribuyente: 1, fechaEmision: '2027-01-02', tipoEmision: 1, codigoSeguridad: '000000001',
  }), /CDC_DATO_INVALIDO/);
});

test('código de seguridad: 9 dígitos, nunca 0 ni igual al número', () => {
  for (let i = 0; i < 2000; i++) {
    const c = codigoSeguridad(5);
    assert.match(c, /^\d{9}$/);
    assert.notEqual(Number(c), 0);
    assert.notEqual(Number(c), 5);
  }
});

test('QR del ejemplo del Manual (hash con el CSC de pruebas)', async () => {
  const u = await urlQr({
    ambiente: 'produccion', cdc: CDC_MANUAL, fechaEmision: '2017-01-25T09:35:17', receptor: { ruc: '88899990' },
    total: 300000, iva: 27272, items: 2, digestValue: 'yzGYhUx1/XYYzksWB+fPR3Qc50c=', idCsc: '0001', csc: CSC_PRUEBA,
  });
  assert.equal(u, 'https://ekuatia.set.gov.py/consultas/qr?nVersion=150&Id=01444444017001001001452822017012515873260988'
    + '&dFeEmiDE=323031372d30312d32355430393a33353a3137&dRucRec=88899990&dTotGralOpe=300000&dTotIVA=27272&cItems=2'
    + '&DigestValue=797a4759685578312f5859597a6b7357422b6650523351633530633d&IdCSC=0001'
    + '&cHashQR=97ddbb3c1e7d65af03a70ffe21f2b34846ab1c89e0566c35222086766b7374ed');
  assert.ok(!u.includes(CSC_PRUEBA), 'el CSC nunca va en la dirección');
});

test('IVA por ítem con las fórmulas de la Nota Técnica 013', () => {
  // XML de ejemplo del Manual: 1.100.000 al 10 % → base 1.000.000, IVA 100.000
  assert.deepEqual(ivaItem({ cantidad: 1, precio: 1_100_000, iva: 10 }), {
    total: 1_100_000, iAfecIVA: 1, dPropIVA: 100, dTasaIVA: 10, dBasGravIVA: '1000000', dLiqIVAItem: '100000', dBasExe: '0',
  });
  const c = ivaItem({ cantidad: 3, precio: 10_000, iva: 10 });   // 30.000 / 1,1
  assert.equal(c.dBasGravIVA, '27272.72727273');
  assert.equal(c.dLiqIVAItem, '2727.27272727');
  const f = ivaItem({ cantidad: 2, precio: 21_000, iva: 5 });    // 42.000 / 1,05
  assert.equal(f.dBasGravIVA, '40000');
  assert.equal(f.dLiqIVAItem, '2000');
  assert.deepEqual(ivaItem({ cantidad: 4, precio: 2_500, iva: 0 }), {
    total: 10_000, iAfecIVA: 3, dPropIVA: 0, dTasaIVA: 0, dBasGravIVA: '0', dLiqIVAItem: '0', dBasExe: '0',
  });
  assert.throws(() => ivaItem({ cantidad: 1.5, precio: 100, iva: 10 }), /MONTO_INVALIDO/);
});

test('totales del XML de ejemplo del Manual', () => {
  const t = totales([{ cantidad: 1, precio: 1_100_000, iva: 10 }, { cantidad: 1, precio: 1_100_000, iva: 10 }]);
  assert.equal(t.dSub10, '2200000');
  assert.equal(t.dTotGralOpe, '2200000');
  assert.equal(t.dIVA10, '200000');
  assert.equal(t.dTotIVA, '200000');
  assert.equal(t.dBaseGrav10, '2000000');
  assert.equal(t.dTBasGraIVA, '2000000');
});

test('totales mezclando tasas', () => {
  const t = totales([{ cantidad: 3, precio: 10_000, iva: 10 }, { cantidad: 2, precio: 21_000, iva: 5 }, { cantidad: 1, precio: 5_000, iva: 0 }]);
  assert.deepEqual([t.dSubExe, t.dSub5, t.dSub10, t.dTotGralOpe], ['5000', '42000', '30000', '77000']);
  assert.deepEqual([t.dIVA5, t.dIVA10, t.dTotIVA], ['2000', '2727.27272727', '4727.27272727']);
});
