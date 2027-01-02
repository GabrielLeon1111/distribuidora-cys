// Pruebas del armado, la firma, los eventos y los mensajes SOAP, sin red ni certificado real.
// Correr:  node --test supabase/functions/_sifen/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armarDE, receptorDeCyS, TEXTO_PRUEBA, type Documento } from './de.ts';
import { firmarDE, NS_FIRMA } from './firma.ts';
import { firmarEvento } from './eventos.ts';
import { aprobado, consultarLote, enviarEventos, enviarLote, enviarUno, crc32, horaAsuncion, type Transporte } from './soap.ts';
import { cdcValido } from './cdc.ts';
import { leer } from './xml.ts';

const pem = (tipo: string, b: ArrayBuffer) => `-----BEGIN ${tipo}-----\n${btoa(String.fromCharCode(...new Uint8Array(b)))}\n-----END ${tipo}-----\n`;
const par = await crypto.subtle.generateKey(
  { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
// El certificado solo se copia en KeyInfo: para probar alcanza con cualquier contenido.
const cert = { clavePem: pem('PRIVATE KEY', await crypto.subtle.exportKey('pkcs8', par.privateKey)), certPem: pem('CERTIFICATE', new Uint8Array([1, 2, 3]).buffer) };
const csc = { id: '0001', valor: 'ABCD0000000000000000000000000000' };

const base: Documento = {
  tipo: 'factura', ambiente: 'prueba', numero: 1, fechaEmision: '2027-01-02T10:15:00', fechaFirma: '2027-01-02T10:15:05', codigoSeguridad: '123456789',
  emisor: {
    ruc: '80000005', dv: 6, tipoContribuyente: 2, razonSocial: 'Empresa de prueba', direccion: 'Calle 1', numeroCasa: '0',
    departamento: { codigo: 1, descripcion: 'CAPITAL' }, ciudad: { codigo: 1, descripcion: 'ASUNCION (DISTRITO)' },
    telefono: '021000000', correo: 'prueba@ejemplo.com', actividades: [{ codigo: '46900', descripcion: 'VENTA AL POR MAYOR' }],
  },
  timbrado: { numero: '12345678', establecimiento: '001', punto: '001', inicio: '2026-12-01' },
  receptor: { tipo: 'ruc', ruc: '80012345', dv: 0, tipoContribuyente: 2, nombre: 'Cliente S.A.' },
  items: [
    { codigo: '1', descripcion: 'Aceite 900 ml', unidad: 77, cantidad: 3, precio: 10000, iva: 10 },
    { codigo: '2', descripcion: 'Zapatilla', unidad: 113, cantidad: 2, precio: 21000, iva: 5 },
  ],
  condicion: { tipo: 'contado', pagos: [{ metodo: 'efectivo', monto: 72000 }] },
};
const error = (f: () => unknown, codigo: string) => assert.throws(f, (e: Error) => e.message === codigo);

test('receptor desde los datos de CyS', () => {
  assert.deepEqual(receptorDeCyS('44444401-7', 'Consumidor final'), { tipo: 'innominado' });
  assert.deepEqual(receptorDeCyS('', ''), { tipo: 'innominado' });
  assert.equal(receptorDeCyS('1234567', 'Ana').tipo, 'cedula');
  const r = receptorDeCyS('80012345-0', 'Cliente S.A.');
  assert.ok(r.tipo === 'ruc' && r.tipoContribuyente === 2);
  error(() => receptorDeCyS('80012345-1', 'x'), 'RUC_DEL_CLIENTE_NO_VALIDO');
});

test('factura: CDC, textos del ambiente de prueba y totales', () => {
  const d = armarDE(base);
  assert.ok(cdcValido(d.cdc));
  assert.equal(d.total, 72000);
  assert.equal(leer(d.canonico, 'dNomEmi'), TEXTO_PRUEBA);
  assert.equal(leer(d.canonico, 'dDesProSer'), TEXTO_PRUEBA);  // el primero
  assert.equal(leer(d.canonico, 'dRucEm'), '80000005');
  assert.equal(leer(d.canonico, 'dTotGralOpe'), '72000');
  assert.equal(leer(d.canonico, 'dTotIVA'), '4727.27272727');  // 30000/11 + 42000/21, 8 decimales (NT 013)
});

test('reglas de SIFEN', () => {
  const inn = { ...base, receptor: { tipo: 'innominado' } as const };
  armarDE(inn);  // por menos de 7.000.000 se puede sin nombre
  const grande = { ...inn, items: [{ codigo: '1', descripcion: 'x', unidad: 77, cantidad: 1, precio: 7_000_000, iva: 10 as const }],
    condicion: { tipo: 'contado' as const, pagos: [{ metodo: 'efectivo' as const, monto: 7_000_000 }] } };
  error(() => armarDE(grande), 'FALTA_EL_CLIENTE_POR_EL_MONTO');
  error(() => armarDE({ ...base, condicion: { tipo: 'contado', pagos: [{ metodo: 'efectivo', monto: 1 }] } }), 'LOS_PAGOS_NO_SUMAN_EL_TOTAL');
  const nc: Documento = { ...base, tipo: 'notaCredito', cdcFactura: armarDE(base).cdc, receptor: { tipo: 'innominado' } };
  error(() => armarDE(nc), 'LA_NOTA_DE_CREDITO_NECESITA_CLIENTE');
  const ncOk = armarDE({ ...nc, receptor: base.receptor });
  assert.ok(ncOk.cdc.startsWith('05'));
  assert.equal(leer(ncOk.canonico, 'dCdCDERef'), armarDE(base).cdc);
});

test('firma: digest del DE y firma de SignedInfo', async () => {
  const f = await firmarDE(base, cert, csc);
  const de = armarDE(base).canonico;
  const digest = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(de)))));
  assert.equal(f.digest, digest);
  const si = f.xml.match(/<SignedInfo>.*<\/SignedInfo>/)![0].replace('<SignedInfo>', `<SignedInfo xmlns="${NS_FIRMA}">`);
  const valor = Uint8Array.from(atob(leer(f.xml, 'SignatureValue')!), c => c.charCodeAt(0));
  assert.ok(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', par.publicKey, valor, new TextEncoder().encode(si)));
  assert.match(f.qr, /^https:\/\/ekuatia\.set\.gov\.py\/consultas-test\/qr\?nVersion=150&Id=/);
  assert.equal(leer(f.xml, 'dCarQR'), f.qr);
});

test('eventos y respuestas de SIFEN', async () => {
  const cdc = armarDE(base).cdc;
  await assert.rejects(firmarEvento({ tipo: 'cancelacion', cdc, motivo: 'no' }, 1, '2027-01-02T11:00:00', cert), /ENTRE_5_Y_500/);
  const ev = await firmarEvento({ tipo: 'cancelacion', cdc, motivo: 'Error en el precio' }, 1, '2027-01-02T11:00:00', cert);
  assert.match(ev, /^<rGesEve><rEve Id="1"><dFecFirma>/);
  let enviado = '';
  const t: Transporte = async (_u, s) => {
    enviado = s;
    return '<env:Envelope xmlns:env="x"><env:Body><ns2:r xmlns:ns2="y"><ns2:gResProcEVe><ns2:dEstRes>Aprobado</ns2:dEstRes><ns2:dProtAut>9</ns2:dProtAut><ns2:id>1</ns2:id>' +
      '<ns2:gResProc><ns2:dCodRes>0600</ns2:dCodRes><ns2:dMsgRes>Evento registrado</ns2:dMsgRes></ns2:gResProc></ns2:gResProcEVe></ns2:r></env:Body></env:Envelope>';
  };
  const [r] = await enviarEventos(t, 'prueba', 5, [ev]);
  assert.ok(aprobado(r));
  assert.deepEqual(r.mensajes, [{ codigo: '0600', mensaje: 'Evento registrado' }]);
  assert.match(enviado, /<rEnviEventoDe xmlns="http:\/\/ekuatia\.set\.gov\.py\/sifen\/xsd"><dId>5<\/dId><dEvReg><gGroupGesEve><rGesEve>/);

  const rechazo: Transporte = async () => '<a:Envelope xmlns:a="x"><a:Body><b:rRetEnviDe xmlns:b="y"><b:rProtDe><b:id>' + cdc +
    '</b:id><b:dEstRes>Rechazado</b:dEstRes><b:gResProc><b:dCodRes>1001</b:dCodRes><b:dMsgRes>CDC duplicado</b:dMsgRes></b:gResProc></b:rProtDe></b:rRetEnviDe></a:Body></a:Envelope>';
  const u = await enviarUno(rechazo, 'prueba', 1, '<?xml version="1.0"?><rDE></rDE>');
  assert.equal(u.estado, 'Rechazado');
  assert.ok(!aprobado(u));

  const lote: Transporte = async (_u, s) => {
    assert.match(s, /<rEnvioLote xmlns="[^"]+"><dId>2<\/dId><xDE>UEsDB/);  // zip en base64
    return '<a:Envelope xmlns:a="x"><a:Body><b:x xmlns:b="y"><b:dCodRes>0300</b:dCodRes><b:dMsgRes>Lote recibido con &#233;xito</b:dMsgRes><b:dProtConsLote>123</b:dProtConsLote></b:x></a:Body></a:Envelope>';
  };
  assert.deepEqual(await enviarLote(lote, 'prueba', 2, ['<rDE></rDE>']), { codigo: '0300', mensaje: 'Lote recibido con éxito', lote: '123', tiempo: null });
  await assert.rejects(enviarLote(lote, 'prueba', 2, []), /DE_1_A_50/);

  const cons: Transporte = async () => '<a:Envelope xmlns:a="x"><a:Body><b:x xmlns:b="y"><b:dCodResLot>0362</b:dCodResLot><b:dMsgResLot>Concluido</b:dMsgResLot>' +
    `<b:gResProcLote><b:id>${cdc}</b:id><b:dEstRes>Aprobado</b:dEstRes><b:dProtAut>1</b:dProtAut><b:gResProc><b:dCodRes>0260</b:dCodRes><b:dMsgRes>Aprobado</b:dMsgRes></b:gResProc></b:gResProcLote></b:x></a:Body></a:Envelope>`;
  const c = await consultarLote(cons, 'prueba', 3, '123');
  assert.equal(c.codigo, '0362');
  assert.equal(c.resultados[0].cdc, cdc);

  const falla: Transporte = async () => '<s:Envelope xmlns:s="x"><s:Body><s:Fault><s:Reason><s:Text>Certificado no válido</s:Text></s:Reason></s:Fault></s:Body></s:Envelope>';
  await assert.rejects(enviarUno(falla, 'prueba', 1, '<rDE></rDE>'), /SIFEN_FALLO: Certificado no válido/);
});

test('crc32 y hora de Asunción', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  assert.equal(horaAsuncion(new Date('2027-01-02T15:00:00Z')), '2027-01-02T12:00:00');
});
