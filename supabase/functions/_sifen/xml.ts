// XML mínimo para SIFEN, ya en forma canónica (C14N exclusiva): sin espacios entre etiquetas,
// sin etiquetas vacías, atributos con comillas dobles y elementos vacíos como <a></a>.
// Así la firma se calcula sobre el mismo texto que se manda.

type Hijo = string | null | undefined | false;

const texto = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r/g, '&#xD;');
const atributo = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
  .replace(/\t/g, '&#x9;').replace(/\n/g, '&#xA;').replace(/\r/g, '&#xD;');

/** Saca espacios de más: la DNIT rechaza blancos al principio o al final de los campos. */
export const limpio = (s: string) => s.replace(/\s+/g, ' ').trim();

/**
 * Un elemento con texto. Si el valor es null, undefined o '' no se escribe la etiqueta
 * (las Mejores Prácticas piden no mandar etiquetas sin valor).
 */
export function v(nombre: string, valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined) return '';
  const s = typeof valor === 'number' ? String(valor) : limpio(valor);
  return s === '' ? '' : `<${nombre}>${texto(s)}</${nombre}>`;
}

/** Un grupo. Si no tiene hijos, no se escribe. attrs van en el orden en que se pasan (C14N los ordena: pasarlos ya ordenados). */
export function g(nombre: string, hijos: Hijo[], attrs: [string, string][] = []): string {
  const dentro = hijos.filter(Boolean).join('');
  if (!dentro && !attrs.length) return '';
  return `<${nombre}${attrs.map(([k, x]) => ` ${k}="${atributo(x)}"`).join('')}>${dentro}</${nombre}>`;
}

/** Un elemento vacío en forma canónica, con atributos (p. ej. <Transform Algorithm="..."></Transform>). */
export const vacio = (nombre: string, attrs: [string, string][]) =>
  `<${nombre}${attrs.map(([k, x]) => ` ${k}="${atributo(x)}"`).join('')}></${nombre}>`;

/** El primer texto de una etiqueta en una respuesta (con o sin prefijo: ns2:dCodRes). */
export function leer(xml: string, etiqueta: string): string | null {
  const m = xml.match(new RegExp(`<(?:[\\w-]+:)?${etiqueta}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${etiqueta}>`));
  return m ? desescapar(m[1].trim()) : null;
}
/** Todos los bloques de una etiqueta (para recorrer los resultados de un lote). */
export function bloques(xml: string, etiqueta: string): string[] {
  const re = new RegExp(`<(?:[\\w-]+:)?${etiqueta}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${etiqueta}>`, 'g');
  return [...xml.matchAll(re)].map(m => m[1]);
}
export const desescapar = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&');
