# Factura electrónica (SIFEN) en CyS

Plan para que CyS emita facturas y notas de crédito electrónicas conectándose directo a los servicios web de la DNIT.
Está escrito a partir del Manual Técnico v150, las Notas Técnicas 001 a 027, la Guía de Pruebas y la Guía de Mejores Prácticas.

## 1. Estado

| Parte | Estado |
|---|---|
| Documentación oficial | Copiada en `Downloads/CyS_para_Codex/SIFEN-documentacion/`, fuera del repo. El MD5 del Manual coincide con el oficial. |
| CDC, DV, código de seguridad, QR, IVA y totales | Hecho y probado (`_sifen/cdc.ts`, `qr.ts`, `montos.ts`) |
| XML de factura y NC, firma, eventos, SOAP y lotes | Hecho (`_sifen/de.ts`, `firma.ts`, `eventos.ts`, `soap.ts`). Valida contra los XSD de nov-2026 y la firma se verifica con xml-crypto. |
| Base de datos | `db/13_sifen.sql` escrito y probado en una base local. **Falta aplicarlo en Supabase.** |
| Edge Function `sifen` | Escrita (`supabase/functions/sifen/`). **Falta desplegarla** y probar la conexión con certificado de cliente. |
| Web | KuDE en pantalla, en PDF e impreso (caja, cobro e historial). Pantalla «Factura electrónica» del administrador (Gestión). |
| Certificado real, CSC, timbrado electrónico | Los tiene que dar el negocio (sección 5). |

Pruebas: `node --test supabase/functions/_sifen/*.test.ts` (Node 24, sin instalar nada).
Usan los ejemplos del Manual: el CDC `0144 4444 0170 0100 1001 4528 2201 7012 5158 7326 0988`, el dígito verificador de los RUC y el hash del QR con el CSC de pruebas.

## 2. Documentación

- Manda, en este orden: **XSD vigentes**, **Notas Técnicas** (se aplican todas, en orden) y al final el **Manual v150**, que tiene partes desactualizadas.
- **Faltan, hay que bajarlos de la web de la DNIT** (los links están en `LEEME.txt`):
  - Nota Técnica 028 (04/12/2026): cambia la descripción de distrito y ciudad en emisor, receptor, autofactura, salida y entrega y eventos.
  - Los XSD actuales (`DE_v150.xsd`, `siRecepDE_v150.xsd` y los de departamentos, distritos, ciudades, unidades de medida).
- Revisar una vez por mes la página de documentación técnica de e-Kuatia: la DNIT cambia los XSD sin cambiarles el nombre.
- Hay una copia de los XSD de noviembre de 2026 en `SIFEN-documentacion/4-XSD-copia-nov-2026/`. Sirve para empezar a validar sin conexión, pero es anterior a la NT 028: hay que reemplazarla por la versión actual.
- El XML de ejemplo del paquete (`Estructura_xml_DE_ejemplo.xml`) sirve para ver la forma, pero sus valores no cierran. El dígito verificador de su CDC y su hash QR no coinciden con el algoritmo. Los ejemplos del texto del Manual sí cierran y son los que usan las pruebas.

## 3. Cómo encaja en CyS

### Dónde corre

Todo lo de SIFEN corre en el servidor. La web y la app nunca ven el certificado ni el CSC.

- Una Edge Function nueva, `sifen`, con el código de `supabase/functions/_sifen/`.
- Secretos de la función (nunca en la base ni en el repo):
  - `SIFEN_CERT_PEM`, `SIFEN_CLAVE_PEM`: el certificado y su clave en PEM (sección 11)
  - `SIFEN_ID_CSC`, `SIFEN_CSC`
  - `SIFEN_CRON`: clave larga al azar (32 letras o más) para que la tarea periódica llame a la función
  - `ORIGENES`: las direcciones de la web, igual que en `cuentas`
- El ambiente (apagado, pruebas, producción) se elige en la pantalla del administrador (`negocio.sifen_ambiente`).
- La conexión con SIFEN es SOAP 1.2 sobre TLS 1.2 con **autenticación mutua**: el mismo certificado firma el XML y abre la conexión.
- **Primera tarea técnica: confirmar que la Edge Function puede abrir esa conexión con certificado de cliente.** La forma de hacerlo es `Deno.createHttpClient({ cert, key })`. Si el entorno de Supabase no lo permite, el envío pasa a un servicio chico en Node, con las mismas funciones de `_sifen/`, y la Edge Function solo firma.
- Tarea `pg_cron` + `pg_net` cada 5 minutos (solo si el ambiente no está apagado) que llama a `sifen` → `trabajar`: firma lo pendiente, consulta lotes y sueltos, envía y manda los eventos.

### Flujo de una factura

1. **Emitir** (ya existe: `app.emitir`, db/03).
   - Además del número, guarda el código de seguridad y el CDC.
   - La fecha de emisión es `emitida_en` en hora de Asunción.
2. **Firmar.**
   - La web llama a `sifen` → `firmar` apenas se emite.
   - La función arma el XML, lo valida contra el XSD, lo firma y calcula el QR. Guarda XML, CDC, QR y fecha de firma.
   - Se firma enseguida porque el QR lleva el `DigestValue` de la firma y la factura impresa tiene que llevar el QR.
3. **Imprimir el KuDE.**
   - El modelo de SIFEN es de aprobación posterior: el KuDE se entrega antes de que la DNIT apruebe (Manual §6.2).
4. **Enviar.**
   - Una tarea cada 10 minutos junta lo firmado y lo manda en lotes: hasta 50 del mismo tipo y menos de 1000 KB.
   - También se puede mandar de a uno con `siRecepDE` (respuesta inmediata).
   - La Guía de Pruebas exige probar los dos caminos.
5. **Consultar el lote** a partir de los 10 minutos y después cada 10 minutos o más.
6. **Resultado:**
   - aprobado
   - aprobado con observación
   - rechazado: se corrige y se reenvía con el mismo CDC si el cambio no altera el CDC (Manual §6.5). Si lo altera, se inutiliza el número y se emite otra factura.

Estados por documento: `por_firmar → firmado → enviado → aprobado | rechazado`, más `por_cancelar → cancelado` y `por_inutilizar → inutilizado` por evento. «Aprobado con observación» cuenta como aprobado y guarda el mensaje.

### Reglas que el programa tiene que respetar

| Regla | Fuente |
|---|---|
| Enviar antes de 72 h desde la firma. Pasadas 720 h desde la emisión, se rechaza. | Manual §6.2 |
| Nunca reenviar un CDC que todavía se procesa, ni repetir un lote, ni mandar lotes vacíos. Bloquea el RUC de 10 a 60 minutos. | Mejores Prácticas |
| Lote: un solo RUC emisor y un solo tipo de documento. | Mejores Prácticas |
| Guardar el WSDL en caché: el ambiente de pruebas limita los pedidos. | Guía de implementación |
| XML sin espacios ni saltos entre etiquetas, sin prefijos de namespace, sin etiquetas vacías que no sean obligatorias. | Mejores Prácticas |
| Firma: XML-DSig enveloped, RSA-SHA256, canonicalización exclusiva `http://www.w3.org/2001/10/xml-exc-c14n#`. | Manual §7.6, NT 016 |
| Hora: sincronizar con `aravo1.set.gov.py` / `aravo2.set.gov.py`. | Manual §7.11 |

## 4. Decisiones que cambian reglas de CyS (tomadas; están en `db/13`)

1. **Anular una factura.**
   - En SIFEN, una factura aprobada solo se cancela por evento dentro de las **48 h** desde la aprobación.
   - Después de eso, la única forma es una **nota de crédito**.
   - `anular_factura` sigue igual dentro de las 48 h (manda el evento de cancelación). Pasado ese plazo, rechaza con `PASO_EL_PLAZO_PARA_ANULAR` y se usa devolución.
   - Mientras la DNIT no respondió, rechaza con `ESPERA_LA_RESPUESTA_DE_SIFEN`. Si nunca se aprobó (sin firmar, firmada o rechazada), el número se inutiliza.
2. **Devoluciones → nota de crédito electrónica.**
   - Cada `registrar_devolucion` genera una NC (tipo 5, motivo 2 "Devolución") asociada al CDC de la factura, con los ítems devueltos.
   - **La NC no puede ser a un receptor sin nombre** (NT 010): para devolver una venta de caja "sin nombre" hay que identificar al cliente (`LA_NOTA_DE_CREDITO_NECESITA_CLIENTE`). Solo se hace NC de facturas aprobadas (`LA_FACTURA_NO_ESTA_APROBADA_EN_SIFEN`).
3. **Venta sin nombre.**
   - Se manda como "innominado", solo para consumidor final.
   - **Prohibido desde 7.000.000 Gs.** de total (NT 024). La base la rechaza con `FALTA_EL_CLIENTE_POR_EL_MONTO`. Un RUC con DV mal rechaza con `RUC_DEL_CLIENTE_NO_VALIDO`.
4. **Condición de la operación.**
   - Venta en caja (pagada) → contado, con el detalle del pago. Los métodos de CyS se traducen así:
     - efectivo → 1
     - transferencia → 5
     - tarjeta de débito → 4
     - tarjeta de crédito → 3
     - crédito a favor → 14 "Compensación" (confirmar con el contador)
   - Factura de pedido (queda por cobrar) → crédito a plazo. El plazo se configura en «Datos para la DNIT» (30 días por defecto).
5. **Formas de venta (docena de 12, etc.).**
   - La tabla de unidades del Manual no las trae, pero el XSD (`Unidades_Medida`) sí:
     - 77 Unidad
     - 113 Docena
     - 121 Par
     - 131 Caja
     - 133 Paquete
     - 134 Bolsa
     - 137 Fardo
   - Cada producto y cada forma guarda su código (`unidad_sifen`). La línea va con la cantidad de formas, el precio de la forma y la unidad de la forma (p. ej. 2 docenas × 100.000, código 113). Sin decimales y tal como figura en la factura de CyS.
   - Confirmar con el prevalidador.
6. **Timbrado electrónico.**
   - Es uno nuevo, distinto del preimpreso. Trae número, fecha de inicio, establecimiento y punto. No tiene rango ni vencimiento como el de papel.
   - La numeración va de 1 a 9.999.999 por establecimiento y punto.
   - Números salteados (una factura que no llegó a firmarse) se inutilizan en los 15 días del mes siguiente.

## 5. Datos que tiene que dar el negocio

- Tal como figuran en el RUC:
  - RUC, DV, razón social, nombre de fantasía
  - tipo de contribuyente (física o jurídica) y régimen
  - dirección, número de casa, departamento, distrito y ciudad (con sus códigos)
  - teléfono, correo
  - actividades económicas (código y descripción)
- Del timbrado electrónico: número, fecha de inicio, establecimiento y punto de expedición (los asigna Marangatu al habilitar).
- El CSC y su IdCSC (los entrega la DNIT). En pruebas se usan los fijos: 0001 → `ABCD0000000000000000000000000000`.
- El certificado cualificado (.p12) con el RUC del negocio y uso `clientAuth`, y su clave. Se cargan como secretos, nunca por la web.

## 6. Base de datos (`db/13_sifen.sql`; la tabla es el plan original, ver el archivo)

| Tabla | Qué se agrega |
|---|---|
| `negocio` | dv, razón social, nombre de fantasía, tipo de contribuyente, régimen, número de casa, códigos y descripciones de departamento, distrito y ciudad, correo, actividades (jsonb), `sifen_ambiente` |
| `timbrados` | `electronico boolean`, `inicio date`, `serie text`; `hasta` y `vence_el` pasan a opcionales para el electrónico |
| `clientes` | tipo de contribuyente (física o jurídica) o tipo de documento (cédula, pasaporte…), correo. El DV sale del RUC que ya se guarda con guion. |
| `productos` | `unidad_sifen smallint` (código del XSD de unidades, 77 = UNI por defecto) |
| `producto_formas` | `unidad_sifen smallint` (113 docena, 131 caja, 133 paquete…) |
| `facturas` | `cdc char(44) unique`, `codigo_seguridad char(9)`, `sifen_estado`, `firmada_en`, `xml` (el firmado), `qr`, `lote_id`, `sifen_respuesta` (código y mensaje), `aprobada_en` |
| nueva `notas_credito` | una por devolución: número propio, CDC, estado, XML. Usa la misma numeración electrónica del punto. |
| nueva `sifen_lotes` | número de lote de la DNIT, tipo, enviado, consultado, resultado |
| nueva `sifen_eventos` | cancelación e inutilización: tipo, CDC o rango, motivo, XML, respuesta |

Reglas de siempre: nada de SIFEN se borra, y solo la función `sifen` (service_role) cambia el estado, el XML y la respuesta.
Se leen con las mismas reglas de visibilidad que las facturas.

## 7. De CyS al XML de la factura (campos principales)

| Campo XML | Sale de |
|---|---|
| `dVerFor` | 150 |
| `DE@Id`, `dDVId` | `armarCdc()` |
| `dFecFirma` | momento de la firma (antes del envío) |
| `dSisFact` | 1 (sistema propio) |
| `iTipEmi` / `dCodSeg` | 1 Normal / `codigoSeguridad()` |
| `iTiDE` | 1 factura, 5 nota de crédito |
| `dNumTim`, `dEst`, `dPunExp`, `dNumDoc`, `dFeIniT` | timbrado electrónico + `facturas.correlativo` (7 dígitos) |
| `dFeEmiDE` | `facturas.emitida_en`, hora de Asunción, `AAAA-MM-DDThh:mm:ss` |
| `iTipTra` | 1 Venta de mercadería |
| `iTImp` / `cMoneOpe` | 1 IVA / PYG (sin `dCondTiCam`) |
| `gEmis` | tabla `negocio` (sección 5). En pruebas, `dNomEmi` = texto obligatorio de ambiente de prueba |
| `gDatRec` con RUC | `iNatRec` 1, `iTiOpe` 1 (B2B), `dRucRec` + `dDVRec` de `cliente_ruc`, `iTiContRec` |
| `gDatRec` sin RUC | `iNatRec` 2, `iTiOpe` 2 (B2C), `iTipIDRec` 1 (cédula) o 5 (innominado, `dNomRec` "Sin Nombre", `dNumIDRec` 0) |
| `iIndPres` | 1 presencial |
| `gCamCond` | caja → 1 contado + `gPaConEIni` por cada pago. Pedido → 2 crédito + `gPagCred` plazo |
| `gCamItem` | por cada `factura_items`: `dCodInt` = código del producto, `dDesProSer` = descripción (+ forma y detalle), `cUniMed`, `dCantProSer`, `dPUniProSer`, `dTotBruOpeItem`, `dTotOpeItem` |
| `gCamIVA` | `ivaItem()` |
| `gTotSub` | `totales()` |
| `gCamFuFD/dCarQR` | `urlQr()`, con `&` escrito como `&amp;` |
| NC: `gCamNCDE` + `gCamDEAsoc` | motivo 2 Devolución + CDC de la factura (`iTipDocAso` 1 Electrónico) |

No se informa la dirección del receptor: es opcional, y si se informa obliga a mandar los códigos de departamento y ciudad.

## 8. Lo que ya se probó en la versión anterior de CyS

En noviembre de 2026, la app anterior (carpeta `distribuidora_cys/sistema_pedidos`, fuera de este repo; solo de referencia, no se edita) llegó a generar, firmar y poner el QR con un certificado de prueba propio, dentro de una Edge Function (`supabase/functions/fe/firmar.ts`).

- Usó las librerías comunitarias con versión fija:
  - `facturacionelectronicapy-xmlgen@1.0.283`
  - `facturacionelectronicapy-xmlsign@1.0.28`
  - `facturacionelectronicapy-qrgen@1.0.9`
- `xmlsign` lee el certificado de un archivo temporal, que se borra después de firmar.
- No sirven: `facturacionelectronicapy-setapi` (trae axios y node-forge con vulnerabilidades), `-kude`, y la firma en Java de `xmlsign`.
- No llegó a enviar a SIFEN: faltaba el certificado real.

Se puede tomar como punto de partida para la firma. Igual hay que revisar que las librerías estén al día con la NT 028 y comparar su CDC y su QR con las funciones probadas de `_sifen/`.

## 9. Tareas

### Sin certificado ni habilitación (se puede hacer ya)
- [x] Leer Manual, Notas 001–027 y guías
- [x] CDC, dígito verificador, código de seguridad, QR, IVA y totales, con pruebas
- [ ] Bajar la Nota Técnica 028 y los XSD vigentes; revisar si cambian algo de la sección 7
- [x] Responder las decisiones de la sección 4 y escribir `db/13_sifen.sql`
- [x] Armar el XML de factura y de nota de crédito, y validarlo contra los XSD sin conexión
- [ ] Probar el XML en el prevalidador: `https://ekuatia.set.gov.py/prevalidador/`
- [x] Firma con un certificado de prueba generado localmente (RSA 2048, SHA-256, exc-c14n), propia, sin las librerías de la sección 8
- [x] KuDE en PDF según Manual §13, con el QR (30 mm)
- [ ] Probar si la Edge Function puede conectarse con certificado de cliente; si no, el servicio en Node
- [x] Estados, envío por lote, consulta cada 10 min, refirma pasadas 70 h, avisos al administrador
- [x] Cancelación (48 h) e inutilización en la pantalla del administrador
- [ ] Aplicar `db/10`–`db/13` y desplegar `sifen`

### Con certificado real y habilitación en Marangatu
- [ ] Conectarse a los 6 servicios de prueba
- [ ] Batería mínima de la Guía de Pruebas:
  - síncronos y por lote, aprobados y rechazados
  - eventos del emisor y del receptor
  - consultas
  - KuDE y QR
- [ ] Cargar el timbrado electrónico y el CSC reales
- [ ] Pasar a las direcciones de producción y emitir la primera factura real

## 10. Direcciones

| Servicio | Pruebas | Producción |
|---|---|---|
| siRecepDE (1 documento) | `https://sifen-test.set.gov.py/de/ws/sync/recibe.wsdl` | `https://sifen.set.gov.py/de/ws/sync/recibe.wsdl` |
| siRecepLoteDE (lote) | `https://sifen-test.set.gov.py/de/ws/async/recibe-lote.wsdl` | `https://sifen.set.gov.py/de/ws/async/recibe-lote.wsdl` |
| siResultLoteDE | `https://sifen-test.set.gov.py/de/ws/consultas/consulta-lote.wsdl` | `https://sifen.set.gov.py/de/ws/consultas/consulta-lote.wsdl` |
| siConsDE (por CDC) | `https://sifen-test.set.gov.py/de/ws/consultas/consulta.wsdl` | `https://sifen.set.gov.py/de/ws/consultas/consulta.wsdl` |
| siRecepEvento | `https://sifen-test.set.gov.py/de/ws/eventos/evento.wsdl` | `https://sifen.set.gov.py/de/ws/eventos/evento.wsdl` |
| siConsRUC | `https://sifen-test.set.gov.py/de/ws/consultas/consulta-ruc.wsdl` | `https://sifen.set.gov.py/de/ws/consultas/consulta-ruc.wsdl` |
| QR | `https://ekuatia.set.gov.py/consultas-test/qr?` | `https://ekuatia.set.gov.py/consultas/qr?` |

El WSDL se pide agregando `?wsdl`. En el PDF del Manual, la dirección de prueba de siRecepDE tiene un error (`recibe.wsd`).
`siConsRUC` sirve para completar el tipo de contribuyente y la razón social del cliente a partir del RUC.

## 11. Puesta en marcha

1. Aplicar `db/13_sifen.sql` (después de `db/10`–`db/12`).
2. Pasar el certificado `.p12` a PEM, en la computadora del dueño y sin subirlo a ningún lado:
   `openssl pkcs12 -in cert.p12 -clcerts -nokeys -out cert.pem` y `openssl pkcs12 -in cert.p12 -nocerts -nodes -out clave.pem`.
   Borrar los PEM después de cargarlos.
3. Cargar los secretos de la función (sección 3) en Supabase → Edge Functions → Secrets, y desplegar `sifen`.
4. En Supabase → Vault, crear `sifen_url` (la dirección de la función) y `sifen_cron` (el mismo valor que `SIFEN_CRON`).
5. En la web, Gestión → Factura electrónica: «Datos para la DNIT» (ambiente en Pruebas) y «Timbrado electrónico».
6. Hacer la batería de la Guía de Pruebas. Recién después, ambiente en Producción con el CSC real.
