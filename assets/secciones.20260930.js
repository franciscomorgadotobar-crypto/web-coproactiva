(function () {
  'use strict';

  /* Secciones del sitio que administración enciende y apaga desde la app
   * Gestión diaria (hoy, Propiedades), sin volver a publicar el sitio.
   *
   * Sus enlaces llevan data-seccion y quedan ocultos por CSS hasta que <html>
   * tenga la clase "seccion-<nombre>". Si no se puede saber el estado, siguen
   * ocultos: es preferible no mostrar el enlace a mostrar uno que lleva a una
   * sección apagada.
   *
   * El último estado conocido se guarda en este navegador. Un script en línea
   * en <head> lo aplica antes de pintar, así quien vuelve no ve aparecer el
   * enlace de golpe; este archivo lo confirma con Supabase. Para no consultar
   * en cada página, el estado se da por vigente un minuto, salvo en las
   * páginas de la propia sección, que siempre preguntan. */

  const CLAVE = 'coproactiva_secciones_v1';
  const VIGENCIA_MS = 60 * 1000;
  const config = window.COPROACTIVA_PROPIEDADES || {};
  const url = String(config.url || '').replace(/\/+$/, '');
  const clave = config.clave || '';
  const raiz = document.documentElement;

  function leer() {
    try {
      const guardado = JSON.parse(localStorage.getItem(CLAVE) || 'null');
      return guardado && typeof guardado.secciones === 'object' ? guardado : null;
    } catch (_) {
      return null;
    }
  }

  function guardar(secciones) {
    try {
      localStorage.setItem(CLAVE, JSON.stringify({ t: Date.now(), secciones: secciones }));
    } catch (_) {}
  }

  function aplicar(secciones) {
    raiz.classList.toggle('seccion-propiedades', Boolean(secciones && secciones.propiedades));
  }

  const guardado = leer();
  if (guardado) aplicar(guardado.secciones);

  const enLaSeccion = document.body && document.body.hasAttribute('data-propiedades');
  const vigente = guardado && Date.now() - guardado.t < VIGENCIA_MS;

  let estado;
  if (vigente && !enLaSeccion) {
    estado = Promise.resolve(guardado.secciones);
  } else if (!url || !clave) {
    estado = Promise.resolve(guardado ? guardado.secciones : {});
  } else {
    estado = fetch(url + '/rest/v1/secciones_sitio?select=seccion,visible', {
      headers: { apikey: clave, Accept: 'application/json' }
    })
      .then(function (respuesta) {
        if (!respuesta.ok) throw new Error('HTTP ' + respuesta.status);
        return respuesta.json();
      })
      .then(function (filas) {
        const secciones = {};
        (Array.isArray(filas) ? filas : []).forEach(function (fila) {
          secciones[fila.seccion] = fila.visible === true;
        });
        guardar(secciones);
        aplicar(secciones);
        return secciones;
      })
      .catch(function (error) {
        console.warn('Secciones: no se pudo confirmar qué secciones están visibles.', error);
        return guardado ? guardado.secciones : {};
      });
  }

  // Las páginas de Propiedades esperan esta respuesta antes de pedir datos.
  window.COPROACTIVA_SECCIONES = estado;
})();
