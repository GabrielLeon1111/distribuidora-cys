// Elige de dónde salen los datos: VITE_DATOS=supabase usa el servidor real (ver .env.example);
// si no, datos de prueba. Las pantallas no cambian: las dos cumplen el contrato de tipos.ts.
import { datosPrueba } from './prueba';
import { datosSupabase } from './supabase';
import type { Datos } from './tipos';

export const conServidor = import.meta.env.VITE_DATOS === 'supabase';
export const datos: Datos = conServidor ? datosSupabase : datosPrueba;
export * from './tipos';
