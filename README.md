# Web Coproactiva

Sitio estático de Coproactiva (exportado desde Netlify).

## Propiedades (`/propiedades/`)

Arriendos y ventas. No se editan acá: se administran en la app Gestión diaria
(área **Propiedades**) y el sitio las lee directo desde Supabase en el
navegador. Lo que se publica o cambia en la app aparece en el sitio al
recargar, sin volver a subir el sitio.

| Archivo | Qué hace |
|---|---|
| `propiedades/index.html` | Listado con pestañas Arriendos \| Ventas (`?operacion=venta`) |
| `propiedades/ficha/index.html` | Ficha de una propiedad (`?codigo=P0001`) |
| `propiedades/config.js` | URL del proyecto de Supabase y clave pública |
| `assets/propiedades.*.js` / `.css` | Lógica y estilos de las dos páginas |

**La clave va en `propiedades/config.js`.** Es la pública del proyecto
(Supabase → Project Settings → API Keys, "anon" o "publishable"), la misma que
usa la app. Sin ella las páginas muestran un aviso y el botón de WhatsApp.
La base solo entrega las propiedades publicadas y sus columnas públicas: el
propietario, su contacto y la dirección exacta no salen de la app.

`_headers` permite en la CSP (`connect-src` e `img-src`) el dominio del
proyecto de Supabase. Si el proyecto cambia, hay que cambiarlo ahí y en
`config.js`.
