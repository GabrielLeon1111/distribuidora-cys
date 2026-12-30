# Web de CyS (cajero, preparador y administrador)

```
npm install
npm run dev
```

Por ahora usa datos de prueba (`src/datos/prueba.ts`). Para pasar a Supabase hay que escribir otra capa que cumpla `src/datos/tipos.ts`, sin tocar las pantallas.

Cuentas de prueba (contraseña `prueba`):

| Usuario | Rol |
|---|---|
| admin | Administrador |
| ana | Cajero |
| luis | Preparador |
| marcos | Vendedor (ve el aviso de usar la app) |
| pedro | Cuenta bloqueada |

- Tema: `src/tema.css` es el único archivo de tema. Copia el CSS del prototipo tal cual.
- Capturas del módulo 1: `capturas/modulo1/`. Los archivos `comparar-*.png` ponen el prototipo a la izquierda y la web a la derecha.
- Módulo 2, caja (`src/caja/`): entrar con `ana`. Capturas en `capturas/modulo2/`, con el comprobante de retiro impreso en `comprobante-retiro.pdf`.
  Lo agregado al prototipo, con el visto bueno del cliente: en el retiro se escribe quién se lleva el dinero y se imprime un comprobante con las dos firmas.
  Se quitó el usuario de ejemplo de la ventana "Caja en pausa" y el texto "Prototipo con artículos..." de la apertura.
