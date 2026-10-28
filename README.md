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

### Mostrar u ocultar la sección

Administración la enciende y apaga desde la app (Propiedades → "Mostrar en el
sitio" / "Ocultar del sitio"); queda en la tabla `secciones_sitio`. Parte
apagada.

- Los enlaces a la sección llevan `data-seccion="propiedades"` y quedan
  ocultos hasta que `<html>` tenga la clase `seccion-propiedades`. Esa regla
  y las del ancho del menú van en línea en el `<head>` de cada página
  (`<style id="menu-secciones">`): como archivo aparte eran una solicitud
  más que bloqueaba el renderizado.
- `assets/secciones.*.js` (en todas las páginas, después de `config.js`)
  consulta el estado y pone o quita esa clase. El último estado se guarda en
  el navegador y un script en línea en `<head>` lo aplica antes de pintar, para
  que el enlace no aparezca de golpe. Se reutiliza un minuto; las páginas de la
  sección siempre confirman.
- Apagada, `/propiedades/` y las fichas muestran "no disponible" y la base
  tampoco entrega propiedades a la clave pública.
- Un enlace nuevo a la sección debe llevar `data-seccion="propiedades"`, y una
  página nueva, el estilo y el script en línea de `<head>` y los dos scripts
  del final. Si cambian las reglas del menú, se cambian en todas las páginas.

## Formulario para compartir por WhatsApp (`/formulario/`)

Una página con solo el formulario de contacto (sin menú, sin botón flotante),
pensada para mandar el link por WhatsApp: `https://www.coproactiva.cl/formulario/`.
Al pegar el link en un chat, WhatsApp arma la vista previa con las etiquetas
`og:*` del `<head>`.

| Archivo | Qué hace |
|---|---|
| `formulario/index.html` | La página: estilos y scripts en línea; usa `assets/lead-form.js` |
| `_headers` | `/formulario/*` se revalida siempre y lleva `X-Robots-Tag: noindex` |

- **Va al mismo lugar que los otros formularios.** `assets/lead-form.js` envía a
  la función `contacto-web-crm` de Supabase, que crea el prospecto en el
  Pipeline de Gestión diaria y manda los correos. Se reconoce porque el
  prospecto queda con `Formulario: formulario_whatsapp` en las observaciones y
  la fuente `web_coproactiva_cl:whatsapp`.
- **Origen.** Si el link no trae `utm_source`, el envío sale marcado como
  `whatsapp` (y `utm_medium=mensaje`); la dirección que se ve en el navegador
  no cambia. Para distinguir una campaña, se agrega al link:
  `/formulario/?utm_campaign=primera_visita`. Si trae su propio `utm_source`
  (por ejemplo `?utm_source=correo`), se respeta.
- **No se indexa** (`noindex` y fuera del sitemap) ni carga Google Analytics ni
  el aviso de cookies: las visitas no se miden, cada envío queda en el Pipeline.
- Los campos son los del formulario de `diagnostico-condominio/`. Si cambian los
  nombres que espera `contacto-web-crm`, hay que cambiarlos también acá.
