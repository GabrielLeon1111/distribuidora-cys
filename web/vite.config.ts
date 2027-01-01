import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Política de contenido (solo en la versión publicada: el modo de desarrollo necesita scripts en línea).
// El único script en línea es el que pone el tema claro u oscuro antes de pintar: va por su hash.
const TEMA = "'sha256-jo0RGMltOSaK1/tU7FKiArk3sK7mMeXEgA8xdRsV+q0='";
const CSP = [
  "default-src 'self'",
  `script-src 'self' ${TEMA}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://*.supabase.co",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const seguridad = (): Plugin => ({
  name: 'cys-seguridad',
  apply: 'build',
  transformIndexHtml: html => html.replace('<meta charset="utf-8">',
    `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${CSP}">\n<meta name="referrer" content="no-referrer">`),
});

export default defineConfig({
  plugins: [react(), seguridad()],
  build: { sourcemap: false },
});
