// Arma un archivo de Excel (.xlsx) sin librerías: un zip sin comprimir con las hojas en XML.
// Los números quedan como números (se pueden sumar en Excel) con separador de miles.

export type Celda = string | number | null;
export interface Fila { celdas: Celda[]; estilo?: 'titulo' | 'sub' | 'cabeza' | 'total' }
export interface Hoja { nombre: string; anchos: number[]; filas: Fila[] }

// Estilos de styles.xml: 0 normal, 1 número, 2 título, 3 subtítulo, 4 cabecera, 5 total texto, 6 total número
const ESTILO = { titulo: [2, 2], sub: [3, 3], cabeza: [4, 4], total: [5, 6], normal: [0, 1] } as const;

const xml = (t: string) => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
  // caracteres de control que Excel no acepta
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

const col = (i: number) => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };

function hojaXml(h: Hoja) {
  const filas = h.filas.map((f, r) => {
    const [et, en] = ESTILO[f.estilo ?? 'normal'];
    const cs = f.celdas.map((c, i) => {
      const ref = `${col(i)}${r + 1}`;
      if (c === null || c === '') return '';
      if (typeof c === 'number') return `<c r="${ref}" s="${en}"><v>${Math.round(c * 100) / 100}</v></c>`;
      // Texto que empieza con = + - @ se guarda como texto igual: no se ejecuta como fórmula
      return `<c r="${ref}" s="${et}" t="inlineStr"><is><t xml:space="preserve">${xml(c)}</t></is></c>`;
    }).join('');
    return `<row r="${r + 1}">${cs}</row>`;
  }).join('');
  const anchos = h.anchos.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${anchos}</cols><sheetData>${filas}</sheetData></worksheet>`;
}

const ESTILOS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0"/></numFmts>
<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF5F6368"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEDEFF2"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top style="thin"><color rgb="FF1F2329"/></top><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="7">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>
<xf numFmtId="164" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
</cellXfs></styleSheet>`;

export function hacerXlsx(hojas: Hoja[]): Blob {
  const n = hojas.length, r = (i: number) => `rId${i + 1}`;
  const partes: [string, string][] = [
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${hojas.map((h, i) => `<sheet name="${xml(h.nombre.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31))}" sheetId="${i + 1}" r:id="${r(i)}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas.map((_, i) => `<Relationship Id="${r(i)}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', ESTILOS],
    ...hojas.map((h, i) => [`xl/worksheets/sheet${i + 1}.xml`, hojaXml(h)] as [string, string]),
  ];
  return new Blob([zip(partes)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

// ---- zip sin compresión ----
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

function zip(partes: [string, string][]): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder(), d = new Date();
  const hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const dia = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const locales: Uint8Array[] = [], centrales: Uint8Array[] = [];
  let pos = 0;
  for (const [nombre, texto] of partes) {
    const n = enc.encode(nombre), b = enc.encode(texto), c = crc32(b);
    const l = new Uint8Array(30 + n.length + b.length), v = new DataView(l.buffer);
    v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0800, true); v.setUint16(8, 0, true);
    v.setUint16(10, hora, true); v.setUint16(12, dia, true); v.setUint32(14, c, true);
    v.setUint32(18, b.length, true); v.setUint32(22, b.length, true); v.setUint16(26, n.length, true); v.setUint16(28, 0, true);
    l.set(n, 30); l.set(b, 30 + n.length);
    const k = new Uint8Array(46 + n.length), w = new DataView(k.buffer);
    w.setUint32(0, 0x02014b50, true); w.setUint16(4, 20, true); w.setUint16(6, 20, true); w.setUint16(8, 0x0800, true);
    w.setUint16(10, 0, true); w.setUint16(12, hora, true); w.setUint16(14, dia, true); w.setUint32(16, c, true);
    w.setUint32(20, b.length, true); w.setUint32(24, b.length, true); w.setUint16(28, n.length, true);
    w.setUint32(42, pos, true); k.set(n, 46);
    locales.push(l); centrales.push(k); pos += l.length;
  }
  const tc = centrales.reduce((t, x) => t + x.length, 0), fin = new Uint8Array(22), f = new DataView(fin.buffer);
  f.setUint32(0, 0x06054b50, true); f.setUint16(8, partes.length, true); f.setUint16(10, partes.length, true);
  f.setUint32(12, tc, true); f.setUint32(16, pos, true);
  const out = new Uint8Array(pos + tc + 22);
  let o = 0;
  for (const x of [...locales, ...centrales, fin]) { out.set(x, o); o += x.length; }
  return out;
}
