// Opciones del menú, títulos e íconos: los mismos del prototipo (diseno/index.html).
import type { Contadores, Rol } from '../datos';

export type Vista =
  | 'caja' | 'fact' | 'cob' | 'dev' | 'his' | 'prep'
  | 'resu' | 'peds' | 'cajas' | 'inv' | 'prov' | 'gast' | 'comi' | 'emps' | 'clie' | 'nego' | 'sife' | 'perm' | 'equi' | 'regl' | 'activ';

export type Grupo = 'ges' | 'seg';

export interface Opcion { k: Vista | Grupo; n: string; c?: keyof Contadores }

export const MENU: Record<Rol, Opcion[]> = {
  cajero: [
    { k: 'caja', n: 'Caja' },
    { k: 'fact', n: 'Facturar pedidos', c: 'facturar' },
    { k: 'cob', n: 'Recibir cobros', c: 'cobrar' },
    { k: 'dev', n: 'Devoluciones' },
    { k: 'his', n: 'Historial' },
  ],
  preparador: [{ k: 'prep', n: 'Preparar pedidos', c: 'preparar' }],
  administrador: [
    { k: 'resu', n: 'Resumen', c: 'avisos' },
    { k: 'peds', n: 'Pedidos', c: 'nuevos' },
    { k: 'cajas', n: 'Cajas' },
    { k: 'inv', n: 'Inventario' },
    { k: 'his', n: 'Historial' },
    { k: 'ges', n: 'Gestión' },
    { k: 'seg', n: 'Seguridad' },
  ],
  vendedor: [],
};

export const GRUPOS: Record<Grupo, [Vista, string][]> = {
  ges: [['comi', 'Comisiones y pagos'], ['gast', 'Gastos'], ['emps', 'Empleados'], ['clie', 'Clientes'], ['prov', 'Proveedores'], ['nego', 'Datos del negocio'], ['sife', 'Factura electrónica']],
  seg: [['perm', 'Permisos'], ['equi', 'Equipos conectados'], ['regl', 'Reglas'], ['activ', 'Actividad']],
};

export const esGrupo = (k: string): k is Grupo => k === 'ges' || k === 'seg';

export const INICIO: Record<Rol, Vista | null> = {
  cajero: 'caja', preparador: 'prep', administrador: 'resu', vendedor: null,
};

export const TITULOS: Record<Vista | 'pos', string> = {
  comi: 'Comisiones y pagos', gast: 'Gastos', emps: 'Empleados', clie: 'Clientes', nego: 'Datos del negocio', sife: 'Factura electrónica', perm: 'Permisos',
  equi: 'Equipos conectados', regl: 'Reglas de seguridad', resu: 'Resumen', peds: 'Pedidos', prov: 'Proveedores', cajas: 'Cierres de caja',
  activ: 'Actividad', his: 'Historial de facturas', inv: 'Inventario', prep: 'Preparar pedidos',
  fact: 'Facturar pedidos', cob: 'Recibir cobros', dev: 'Devoluciones', pos: 'Cobro', caja: 'Apertura de caja',
};

export const ROL_CORTO: Record<Rol, string> = {
  administrador: 'Administrador', cajero: 'Cajero', preparador: 'Preparador', vendedor: 'Vendedor',
};

/** Qué rol puede abrir cada pantalla. */
export const PUEDE_VER = (rol: Rol, v: Vista) =>
  MENU[rol].some(o => o.k === v) || (rol === 'administrador' && Object.values(GRUPOS).some(g => g.some(([k]) => k === v)));

/** Módulo del pedido en el que se construye cada pantalla. */
export const MODULO: Record<Vista, number> = {
  caja: 2, prep: 3, fact: 4, cob: 4, dev: 5, his: 5, resu: 6, peds: 7, prov: 7, cajas: 6, inv: 6, gast: 6, comi: 6,
  emps: 7, clie: 7, nego: 7, sife: 7, perm: 7, equi: 7, regl: 7, activ: 7,
};

// Íconos del prototipo (solo se ven en el menú de abajo del celular del administrador)
export const ICONOS: Record<string, string> = {
  seg: '<path d="M12 3l7.500 3v5.500c0 4.500-3 8-7.500 9.500-4.500-1.500-7.500-5-7.500-9.500V6zM9 12l2.200 2.200L15.200 10"/>',
  ges: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c0-4 3-6 6.500-6 1.500 0 2.800.3 3.800 1M18 13v1.500M18 20.500V22M13.500 17.500H15M21 17.500h1.500M20.200 15.300l-1 1M16 19.600l-1 1"/><circle cx="18" cy="17.500" r="2"/>',
  resu: '<path d="M4 20V11M10 20V4M16 20v-7M21 20H3"/>',
  peds: '<path d="M8 4h8v3H8zM6 5H5v16h14V5h-1M9 12h6M9 16h4"/>',
  cajas: '<path d="M3 7h18v12H3zM3 11h18M7 15h3"/>',
  inv: '<path d="M12 3l8 4v10l-8 4-8-4V7zM4 7l8 4 8-4M12 11v10"/>',
  his: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>',
};

export const SOL = '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600l1.400 1.400M17 17l1.400 1.400M5.600 18.400L7 17M17 7l1.400-1.400"/>';
export const LUNA = '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z"/>';
