// Pasa lo que devuelven sifen_emisor() y sifen_documento() (db/13) al Documento de de.ts.
import { receptorDeCyS, type Documento, type Emisor, type Item, type MetodoPago } from './de.ts';
import type { Ambiente } from './qr.ts';
import type { Tasa } from './montos.ts';

export interface EmisorCyS {
  ambiente: 'apagado' | Ambiente; ruc: string; dv: number | null; tipoContribuyente: 1 | 2 | null; tipoRegimen: number | null;
  razonSocial: string; nombreFantasia: string | null; direccion: string | null; numeroCasa: string;
  departamento: { codigo: number | null; descripcion: string | null }; distrito: { codigo: number; descripcion: string } | null;
  ciudad: { codigo: number | null; descripcion: string | null }; telefono: string | null; correo: string | null;
  actividades: { codigo: string; descripcion: string }[];
}
export interface DocumentoCyS {
  id: number; tipo: 'factura' | 'notaCredito'; numero: number; fechaEmision: string; codigoSeguridad: string;
  timbrado: { numero: string; establecimiento: string; punto: string; inicio: string; serie: string | null };
  cliente: { ruc: string; nombre: string; tipoContribuyente: 1 | 2 | null; correo: string | null };
  items: { codigo: string; descripcion: string; detalle: string | null; unidad: number; cantidad: number; precio: number; iva: Tasa }[];
  condicion: { tipo: 'contado'; pagos: { metodo: MetodoPago; monto: number }[] } | { tipo: 'credito'; plazo: string } | null;
  cdcFactura: string | null;
}

/** Revisa que estén los datos del negocio que pide SIFEN; si falta algo, dice qué. */
export function emisorDeCyS(e: EmisorCyS): { ambiente: Ambiente; emisor: Emisor } {
  if (e.ambiente === 'apagado') throw new Error('SIFEN_APAGADO');
  const falta = [
    !/^[1-9]\d{4,7}$/.test(e.ruc ?? '') || e.dv === null ? 'RUC con dígito' : '',
    !e.tipoContribuyente ? 'tipo de contribuyente' : '',
    !e.direccion ? 'dirección' : '',
    !e.departamento?.codigo || !e.departamento.descripcion ? 'departamento' : '',
    !e.ciudad?.codigo || !e.ciudad.descripcion ? 'ciudad' : '',
    !e.telefono ? 'teléfono' : '',
    !e.correo ? 'correo' : '',
    !e.actividades?.length ? 'actividad económica' : '',
  ].filter(Boolean);
  if (falta.length) throw new Error('FALTAN_DATOS_DEL_NEGOCIO: ' + falta.join(', '));
  return {
    ambiente: e.ambiente,
    emisor: {
      ruc: e.ruc, dv: e.dv!, tipoContribuyente: e.tipoContribuyente!, tipoRegimen: e.tipoRegimen, razonSocial: e.razonSocial,
      nombreFantasia: e.nombreFantasia, direccion: e.direccion!, numeroCasa: e.numeroCasa || '0',
      departamento: { codigo: e.departamento.codigo!, descripcion: e.departamento.descripcion! },
      distrito: e.distrito, ciudad: { codigo: e.ciudad.codigo!, descripcion: e.ciudad.descripcion! },
      telefono: e.telefono!, correo: e.correo!, actividades: e.actividades,
    },
  };
}

export function documentoDeCyS(amb: Ambiente, emisor: Emisor, d: DocumentoCyS, fechaFirma: string): Documento {
  const receptor = receptorDeCyS(d.cliente.ruc, d.cliente.nombre, d.cliente.tipoContribuyente, d.cliente.correo);
  const items: Item[] = d.items.map(i => ({ ...i, detalle: i.detalle }));
  const comun = {
    ambiente: amb, emisor, numero: d.numero, fechaEmision: d.fechaEmision, fechaFirma, codigoSeguridad: d.codigoSeguridad, receptor, items,
    timbrado: { numero: d.timbrado.numero, establecimiento: d.timbrado.establecimiento, punto: d.timbrado.punto, inicio: d.timbrado.inicio, serie: d.timbrado.serie },
  };
  if (d.tipo === 'notaCredito') {
    if (!d.cdcFactura) throw new Error('LA_FACTURA_TODAVIA_NO_TIENE_CDC');
    return { ...comun, tipo: 'notaCredito', cdcFactura: d.cdcFactura };
  }
  if (!d.condicion) throw new Error('FALTA_LA_CONDICION');
  return { ...comun, tipo: 'factura', condicion: d.condicion };
}
