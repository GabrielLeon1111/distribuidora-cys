import { useEffect, useState } from 'react';
import { datos, type Contadores, type Cuenta } from './datos';
import { Marco } from './marco/Marco';
import { INICIO, MODULO, PUEDE_VER, TITULOS } from './marco/menu';
import { useVista } from './marco/usos';
import { Ingreso } from './pantallas/Ingreso';
import { ClaveConEnlace, CrearClave } from './pantallas/CrearClave';
import { Pendiente, SinAcceso } from './pantallas/Pendiente';
import { Caja } from './caja/Caja';
import { Cobros, Devoluciones, Facturar } from './caja/Cobrar';
import { Cajas } from './caja/Cajas';
import { Informe } from './informes/Informe';
import { Comisiones } from './pagos/Comisiones';
import { Preparar } from './preparar/Preparar';
import { Inventario } from './inventario/Inventario';
import { Negocio } from './gestion/Negocio';
import { Gastos } from './gestion/Gastos';
import { Empleados } from './gestion/Empleados';
import { Clientes } from './gestion/Clientes';
import { Proveedores } from './gestion/Proveedores';
import { Pedidos } from './pedidos/Pedidos';
import { Historial } from './historial/Historial';
import { Actividad, Equipos, Permisos, Reglas } from './seguridad/Seguridad';

export function App() {
  const [cuenta, setCuenta] = useState<Cuenta | null | undefined>(undefined);
  const [provisoria, setProvisoria] = useState('');   // solo en memoria, para no volver a pedirla
  const [contadores, setContadores] = useState<Contadores | null>(null);
  const [caja, setCaja] = useState<{ abierta: number | null; proxima: number } | null>(null);
  const [pedida, irA] = useVista();
  const [enlace, setEnlace] = useState(() => datos.hayEnlace());   // se abrió el enlace del correo

  useEffect(() => { datos.sesion().then(setCuenta, () => setCuenta(null)); }, []);
  useEffect(() => {
    if (!cuenta || cuenta.debeCambiarClave) return;
    datos.contadores(cuenta.rol).then(setContadores);
    if (cuenta.rol === 'cajero') Promise.all([datos.miCaja(), datos.proximaCaja()])
      .then(([c, p]) => setCaja({ abierta: c?.numero ?? null, proxima: p }));
  }, [cuenta]);
  // los números del menú se vuelven a contar al cambiar de pantalla (lo que se hizo en la anterior ya cuenta)
  useEffect(() => {
    if (cuenta && !cuenta.debeCambiarClave) void datos.contadores(cuenta.rol).then(setContadores);
  }, [pedida]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const f = () => setEnlace(datos.hayEnlace());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);

  if (enlace) return <ClaveConEnlace listo={() => {
    history.replaceState(null, '', location.pathname + location.search);
    setEnlace(false);
    void datos.salir().then(() => setCuenta(null));
  }} />;
  if (cuenta === undefined) return null;
  if (!cuenta) return <Ingreso alEntrar={(c, clave) => { setProvisoria(c.debeCambiarClave ? clave : ''); setCuenta(c); }} />;

  const salir = async () => { await datos.salir(); location.hash = ''; setCuenta(null); setContadores(null); setCaja(null); setProvisoria(''); };
  if (cuenta.debeCambiarClave) return <CrearClave cuenta={cuenta} provisoria={provisoria} salir={() => void salir()}
    listo={() => { setProvisoria(''); datos.sesion().then(setCuenta); }} />;

  const recontar = () => { void datos.contadores(cuenta.rol).then(setContadores); };
  const inicio = INICIO[cuenta.rol];
  const vista = pedida && PUEDE_VER(cuenta.rol, pedida) ? pedida : inicio;

  const titulo = !vista ? 'Sin acceso' : vista === 'caja' && caja?.abierta ? TITULOS.pos : TITULOS[vista];
  const chip = cuenta.rol === 'cajero' && caja
    ? caja.abierta ? { texto: `Caja N° ${caja.abierta} abierta`, ok: true } : { texto: 'Caja cerrada', ok: false }
    : undefined;

  return (
    <Marco cuenta={cuenta} vista={vista} irA={irA} titulo={titulo} chip={chip} contadores={contadores} alSalir={salir}>
      {vista === 'caja' ? <Caja cuenta={cuenta} alCambiar={c => setCaja(x => ({ abierta: c?.numero ?? null, proxima: x?.proxima ?? 0 }))} />
        : vista === 'fact' ? <Facturar alCambiar={recontar} />
        : vista === 'cob' ? <Cobros irA={irA} alCambiar={recontar} />
        : vista === 'dev' ? <Devoluciones />
        : vista === 'cajas' ? <Cajas />
        : vista === 'prep' ? <Preparar cuenta={cuenta} alCambiar={() => datos.contadores(cuenta.rol).then(setContadores)} />
        : vista === 'resu' ? <Informe irA={irA} />
        : vista === 'comi' ? <Comisiones />
        : vista === 'inv' ? <Inventario />
        : vista === 'nego' ? <Negocio />
        : vista === 'gast' ? <Gastos />
        : vista === 'emps' ? <Empleados cuenta={cuenta} />
        : vista === 'clie' ? <Clientes />
        : vista === 'prov' ? <Proveedores />
        : vista === 'peds' ? <Pedidos />
        : vista === 'his' ? <Historial cuenta={cuenta} />
        : vista === 'perm' ? <Permisos />
        : vista === 'equi' ? <Equipos />
        : vista === 'regl' ? <Reglas />
        : vista === 'activ' ? <Actividad />
        : vista ? <Pendiente modulo={MODULO[vista]} /> : <SinAcceso />}
    </Marco>
  );
}
