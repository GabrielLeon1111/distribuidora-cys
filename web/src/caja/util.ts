// Ayudas de formato, iguales a las del prototipo.
export const gs = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const nu = (t: string | number) => +String(t).replace(/\D/g, '').slice(0, 10) || 0;
export const norm = (t: string) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export const plu = (t: string, n: number) => (n === 1 ? t : /[aeiou]$/.test(t) ? t + 's' : t + 'es');
/** Campo de guaraníes: deja solo números y los separa con puntos. */
export const enGs = (v: string) => { const n = v.replace(/\D/g, '').slice(0, 10); return n ? gs(+n) : ''; };
export const MET = ['Efectivo', 'Transferencia', 'Tarjeta de débito', 'Tarjeta de crédito'] as const;
export const METODO = ['efectivo', 'transferencia', 'tarjeta_debito', 'tarjeta_credito'] as const;
export const DEN = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 100, 50];
export const SN = { nombre: 'Consumidor final (sin nombre)', ruc: '44444401-7' };
export const fino = matchMedia('(pointer:fine)').matches;
export const nuevoId = () => crypto.randomUUID();
