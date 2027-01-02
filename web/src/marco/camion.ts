// Logo para papeles (KuDE): la misma escena de la pantalla de ingreso (camión, cajas e íconos),
// armada como SVG sin fondo, en blanco y negro. Las formas del camión son las de la Escena de pantallas/Ingreso.tsx.

// Íconos que flotan alrededor del camión: [ícono, color (paleta de los gráficos), posición x %, y %, tamaño px, demora s]
export const FLOTAN: [string, number, number, number, number, number][] = [
  ['<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.6 12.4a1.5 1.5 0 0 0 1.5 1.1h8.6a1.5 1.5 0 0 0 1.5-1.1L21 7H6"/>', 1, 8, 10, 74, 0],
  ['<path d="M10 2h4v3l2 3v12a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V8l2-3z"/><path d="M8 12h8"/>', 2, 72, 4, 64, 1.2],
  ['<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="8" cy="8" r="1.6"/>', 3, 86, 34, 58, .6],
  ['<path d="M6 8h12l-1 13H7z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>', 4, 0, 28, 60, 1.8],
  ['<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>', 5, 40, 0, 56, 2.4],
  ['<path d="M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10z"/>', 8, 84, 86, 52, .3],
  ['<path d="M4 20l5-5M14 4l6 6-8 8-6-6z"/><path d="M11 7l6 6"/>', 7, 16, 82, 54, 1.5],
  ['<path d="M12 3c2 3 5 5.5 5 9.5a5 5 0 0 1-10 0C7 8.5 10 6 12 3z"/>', 6, 50, 88, 50, 2.1],
];

// En blanco y negro (pedido del cliente): formas negras con detalles blancos.
const N = '#111', B = '#fff';
const ruedas = [205, 300, 400].map(x =>
  `<circle cx="${x}" cy="240" r="25" fill="${N}" stroke="${B}" stroke-width="4"/><circle cx="${x}" cy="240" r="10" fill="${B}"/><circle cx="${x}" cy="240" r="4" fill="${N}"/>`).join('');

const ESCENA = `<g stroke="${B}" stroke-width="4">`
  + `<rect x="18" y="182" width="78" height="72" rx="6" fill="${N}"/>`
  + `<rect x="30" y="122" width="62" height="60" rx="6" fill="${N}"/>`
  + `<rect x="98" y="214" width="46" height="40" rx="5" fill="${N}"/></g>`
  + `<g fill="${B}"><rect x="55" y="184" width="4" height="68"/><rect x="59" y="124" width="4" height="56"/><rect x="119" y="216" width="3" height="36"/></g>`
  + `<rect x="150" y="96" width="200" height="140" rx="12" fill="${N}"/>`
  + `<rect x="150" y="206" width="200" height="5" fill="${B}"/>`
  + `<text x="250" y="178" text-anchor="middle" fill="${B}" font-size="40" font-weight="700" letter-spacing="-1.5" font-family="IBM Plex Sans,Arial,Helvetica,sans-serif">CyS</text>`
  + `<path d="M354 130h48c6 0 11 3 14 8l30 44c2 3 3 6 3 10v36a8 8 0 0 1-8 8h-87z" fill="${N}"/>`
  + `<path d="M366 142h34c4 0 7 2 9 5l22 35h-65z" fill="${B}"/>`
  + `<rect x="432" y="206" width="14" height="8" rx="3" fill="${B}"/>`
  + ruedas
  + `<g stroke="${N}" stroke-width="5" stroke-linecap="round"><path d="M108 140h28M96 160h36M116 180h18"/></g>`;

// Mismo lugar que en la pantalla de ingreso: cuadro de 560 × 515, escena al 4 % / 24 %, 92 % de ancho.
const W = 560, H = 515, EX = W * .04, EY = H * .24, ES = (W * .92) / 480;
const iconos = FLOTAN.map(([d, , x, y, t]) => {
  const px = W * x / 100, py = H * y / 100, g = t * .52, k = g / 24;
  return `<rect x="${px}" y="${py}" width="${t}" height="${t}" rx="${t * .28}" fill="${N}"/>`
    + `<g transform="translate(${px + (t - g) / 2} ${py + (t - g) / 2}) scale(${k})" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</g>`;
}).join('');

export const CAMION_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">`
  + `<g transform="translate(${EX} ${EY}) scale(${ES})">${ESCENA}</g>` + iconos + `</svg>`;

/** Proporción ancho / alto del logo. */
export const CAMION_PROP = W / H;

/** El logo como PNG (para jsPDF), de `ancho` píxeles. */
export function camionPng(ancho = 480): Promise<string> {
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
