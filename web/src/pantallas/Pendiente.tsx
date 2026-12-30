// Lugar de cada pantalla hasta que se construya en su módulo.
export const Pendiente = ({ modulo }: { modulo: number }) => (
  <div className="card"><div className="vac" style={{ border: 0 }}><b>Se arma en el módulo {modulo}</b></div></div>
);

/** Cuenta que no usa la web (vendedor). */
export const SinAcceso = () => (
  <div className="card apert" style={{ textAlign: 'center' }}>
    <h2>Esta cuenta es de vendedor</h2>
    <p className="mut">Los pedidos se levantan desde la app del teléfono.</p>
  </div>
);
