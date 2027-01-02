// Logo chico para papeles (KuDE): el camión de la pantalla de ingreso, sin cajas ni sombra.
// Mismas formas y colores que la Escena de pantallas/Ingreso.tsx.
const ruedas = [205, 300, 400].map(x =>
  `<circle cx="${x}" cy="240" r="24" fill="#14161c"/><circle cx="${x}" cy="240" r="10" fill="#c9d2e3"/><circle cx="${x}" cy="240" r="4" fill="#14161c"/>`).join('');

export const CAMION_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="146 92 306 174">`
  + `<rect x="150" y="96" width="200" height="140" rx="12" fill="#2f6fd6"/>`
  + `<rect x="150" y="96" width="200" height="22" rx="12" fill="#4a86e8"/>`
  + `<rect x="150" y="206" width="200" height="12" fill="#2559b5"/>`
  + `<text x="250" y="178" text-anchor="middle" fill="#fff" font-size="40" font-weight="700" letter-spacing="-1.5" font-family="IBM Plex Sans,Arial,Helvetica,sans-serif">CyS</text>`
  + `<path d="M350 130h52c6 0 11 3 14 8l30 44c2 3 3 6 3 10v36a8 8 0 0 1-8 8h-91z" fill="#1f4fa8"/>`
  + `<path d="M364 142h36c4 0 7 2 9 5l22 35h-67z" fill="#a9c8ff"/>`
  + `<path d="M364 142h14l-8 40h-6z" fill="#fff" opacity=".35"/>`
  + `<rect x="432" y="206" width="16" height="9" rx="3" fill="#ffd36b"/>`
  + `<rect x="350" y="214" width="98" height="10" fill="#183f87"/>`
  + ruedas + `</svg>`;

/** Proporción ancho / alto del logo. */
export const CAMION_PROP = 306 / 174;

/** El logo como PNG (para jsPDF), de `ancho` píxeles. */
export function camionPng(ancho = 612): Promise<string> {
  return new Promise((ok, mal) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = ancho; c.height = Math.round(ancho / CAMION_PROP);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      ok(c.toDataURL('image/png'));
    };
    img.onerror = () => mal(new Error('LOGO'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(CAMION_SVG);
  });
}
