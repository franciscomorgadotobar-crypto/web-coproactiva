(function () {
  'use strict';

  /* Propiedades en arriendo y venta.
   *
   * Se administran en la app Gestión diaria (área Propiedades) y se leen desde
   * acá directo en Supabase, con la clave pública. Lo que se guarda en la app
   * aparece en el sitio sin volver a publicarlo. La base solo entrega las
   * propiedades publicadas y sus datos públicos: el propietario, su contacto y
   * la dirección exacta no llegan al navegador.
   *
   * Todo el contenido que viene de la base se inserta como texto
   * (textContent), nunca como HTML. */

  const CONFIG = window.COPROACTIVA_PROPIEDADES || {};
  const SUPABASE_URL = String(CONFIG.url || '').replace(/\/+$/, '');
  const SUPABASE_CLAVE = CONFIG.clave || '';
  const WHATSAPP = '56935647135';
  const SCRIPT_URL = document.currentScript && document.currentScript.src
    ? document.currentScript.src
    : window.location.href;
  const SITE_ROOT = new URL('../', SCRIPT_URL);

  // Columnas públicas. Pedir `*` o una columna privada con la clave pública
  // responde "permission denied": la base no las entrega.
  const COLUMNAS_COMUNES = 'codigo,operacion,tipo,estado,destacada,titulo,comuna,sector,precio,moneda,' +
    'gastos_comunes,dormitorios,banos,superficie_util,superficie_total,estacionamientos,publicada_en';
  // El listado solo necesita la portada, no todas las fotos.
  const COLUMNAS_LISTADO = COLUMNAS_COMUNES + ',portada:fotos->0';
  const COLUMNAS_FICHA = COLUMNAS_COMUNES + ',fotos,descripcion,bodegas,amoblada,mascotas,caracteristicas';

  const OPERACION = {
    arriendo: { plural: 'Arriendos', singular: 'Arriendo', frase: 'en arriendo' },
    venta: { plural: 'Ventas', singular: 'Venta', frase: 'en venta' }
  };
  const TIPO = {
    departamento: 'Departamento', casa: 'Casa', oficina: 'Oficina', local: 'Local comercial',
    bodega: 'Bodega', estacionamiento: 'Estacionamiento', terreno: 'Terreno', parcela: 'Parcela', otro: 'Propiedad'
  };
  const ESTADO = {
    reservada: { etiqueta: 'Reservada', aviso: 'Reservada: consulta si sigue disponible.' },
    arrendada: { etiqueta: 'Arrendada', aviso: 'Esta propiedad ya fue arrendada.' },
    vendida: { etiqueta: 'Vendida', aviso: 'Esta propiedad ya fue vendida.' }
  };
  // Disponibles primero; lo ya arrendado o vendido, al final.
  const RANGO_ESTADO = { disponible: 0, reservada: 1, arrendada: 2, vendida: 2 };

  const numeroCL = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 2 });
  const pesosCL = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 });

  /* ------------------------------------------------------------ Utilidades */

  function el(tag, atributos, hijos) {
    const nodo = document.createElement(tag);
    Object.keys(atributos || {}).forEach(function (clave) {
      const valor = atributos[clave];
      if (valor === null || valor === undefined || valor === false) return;
      if (clave === 'texto') nodo.textContent = valor;
      else if (clave === 'clase') nodo.className = valor;
      else nodo.setAttribute(clave, valor === true ? '' : valor);
    });
    (hijos || []).forEach(function (hijo) {
      if (hijo === null || hijo === undefined || hijo === false) return;
      nodo.appendChild(typeof hijo === 'string' ? document.createTextNode(hijo) : hijo);
    });
    return nodo;
  }

  function vaciar(nodo) {
    while (nodo.firstChild) nodo.removeChild(nodo.firstChild);
  }

  function siteHref(ruta) {
    return new URL(ruta, SITE_ROOT).href;
  }

  function urlFicha(codigo) {
    return siteHref('propiedades/ficha/?codigo=' + encodeURIComponent(codigo));
  }

  function urlListado(operacion) {
    return siteHref('propiedades/' + (operacion === 'venta' ? '?operacion=venta' : ''));
  }

  function urlFoto(ruta) {
    if (!ruta) return null;
    const segura = String(ruta).split('/').map(encodeURIComponent).join('/');
    return SUPABASE_URL + '/storage/v1/object/public/propiedades/' + segura;
  }

  function precio(p) {
    if (p.precio === null || p.precio === undefined) return 'Precio a consultar';
    return p.moneda === 'UF' ? 'UF ' + numeroCL.format(p.precio) : '$' + pesosCL.format(p.precio);
  }

  function lugar(p) {
    return [p.sector, p.comuna].filter(Boolean).join(' · ');
  }

  function metros(valor) {
    return numeroCL.format(valor) + ' m²';
  }

  function plural(n, uno, varios) {
    return n + ' ' + (n === 1 ? uno : varios);
  }

  function enlaceWhatsApp(texto) {
    return 'https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(texto);
  }

  function registrarEvento(nombre, datos) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(Object.assign({ event: nombre, page_path: window.location.pathname }, datos || {}));
  }

  function consultar(parametros) {
    if (!SUPABASE_URL || !SUPABASE_CLAVE) {
      console.warn('Propiedades: falta la URL o la clave pública de Supabase en propiedades/config.js.');
      return Promise.reject(new Error('sin_configurar'));
    }
    const control = typeof AbortController === 'function' ? new AbortController() : null;
    const limite = control ? setTimeout(function () { control.abort(); }, 12000) : null;
    return fetch(SUPABASE_URL + '/rest/v1/propiedades?' + parametros, {
      headers: { apikey: SUPABASE_CLAVE, Accept: 'application/json' },
      signal: control ? control.signal : undefined
    }).then(function (respuesta) {
      if (limite) clearTimeout(limite);
      if (!respuesta.ok) throw new Error('HTTP ' + respuesta.status);
      return respuesta.json();
    }, function (error) {
      if (limite) clearTimeout(limite);
      throw error;
    });
  }

  function mensaje(titulo, texto, acciones) {
    return el('div', { clase: 'prop-mensaje', role: 'status' }, [
      el('h2', { texto: titulo }),
      el('p', { texto: texto }),
      el('div', {}, acciones || [])
    ]);
  }

  function botonWhatsApp(texto, mensajeWhatsApp, ubicacion) {
    const enlace = el('a', {
      clase: 'button', href: enlaceWhatsApp(mensajeWhatsApp), target: '_blank', rel: 'noopener',
      'data-cta-location': ubicacion, texto: texto
    });
    enlace.addEventListener('click', function () {
      registrarEvento('click_whatsapp', { lead_method: 'whatsapp', cta_location: ubicacion });
    });
    return enlace;
  }

  /* La sección se enciende y apaga desde la app (secciones.*.js). Sin esa
   * respuesta se trata como apagada: la base tampoco entregaría propiedades. */
  function seccionVisible() {
    return Promise.resolve(window.COPROACTIVA_SECCIONES || {}).then(function (secciones) {
      return Boolean(secciones && secciones.propiedades);
    });
  }

  function mensajeSeccionApagada() {
    const robots = document.querySelector('meta[name="robots"]');
    if (robots) robots.setAttribute('content', 'noindex, follow');
    document.title = 'Propiedades | Coproactiva';
    return mensaje(
      'Esta sección no está disponible por ahora',
      'Si buscas una propiedad en arriendo o venta, escríbenos y te contamos qué tenemos.',
      [
        botonWhatsApp('Consultar por WhatsApp', 'Hola, quiero consultar por propiedades en arriendo o venta.', 'propiedades_apagada'),
        el('a', { clase: 'button secondary', href: siteHref('index.html'), texto: 'Volver al inicio' })
      ]
    );
  }

  function imagenSinFoto() {
    return el('div', { clase: 'prop-sin-foto' }, [
      el('img', { src: siteHref('assets/coproactiva-isotipo.svg'), alt: '', width: '120', height: '120' })
    ]);
  }

  /* --------------------------------------------------------------- Listado */

  function tarjeta(p) {
    const portada = p.portada;
    const media = el('div', { clase: 'prop-card-media' }, [
      portada
        ? el('img', {
          src: urlFoto(portada.mini || portada.ruta), alt: p.titulo, loading: 'lazy', decoding: 'async',
          width: '640', height: '480'
        })
        : imagenSinFoto()
    ]);
    const badges = [];
    if (ESTADO[p.estado]) badges.push(el('span', { clase: 'prop-badge ' + p.estado, texto: ESTADO[p.estado].etiqueta }));
    else if (p.destacada) badges.push(el('span', { clase: 'prop-badge destacada', texto: 'Destacada' }));
    if (badges.length) media.appendChild(el('div', { clase: 'prop-badges' }, badges));

    const datos = [];
    if (p.dormitorios !== null && p.dormitorios !== undefined) datos.push(plural(p.dormitorios, 'dormitorio', 'dormitorios'));
    if (p.banos !== null && p.banos !== undefined) datos.push(plural(p.banos, 'baño', 'baños'));
    if (p.superficie_util) datos.push(metros(p.superficie_util) + ' útiles');
    else if (p.superficie_total) datos.push(metros(p.superficie_total));
    if (p.estacionamientos) datos.push(plural(p.estacionamientos, 'estacionamiento', 'estacionamientos'));

    return el('a', { clase: 'prop-card', href: urlFicha(p.codigo) }, [
      media,
      el('div', { clase: 'prop-card-body' }, [
        el('p', { clase: 'prop-precio' }, [
          precio(p),
          p.operacion === 'arriendo' && p.precio !== null ? el('small', { texto: ' al mes' }) : null
        ]),
        el('h2', { texto: p.titulo }),
        el('p', { clase: 'prop-lugar', texto: [TIPO[p.tipo], lugar(p)].filter(Boolean).join(' · ') }),
        datos.length ? el('ul', { clase: 'prop-datos' }, datos.map(function (d) { return el('li', { texto: d }); })) : null,
        el('p', { clase: 'prop-codigo', texto: 'Código ' + p.codigo })
      ])
    ]);
  }

  function ordenar(lista, orden) {
    return lista.slice().sort(function (a, b) {
      if (orden === 'precio_asc' || orden === 'precio_desc') {
        const sinA = a.precio === null || a.precio === undefined;
        const sinB = b.precio === null || b.precio === undefined;
        if (sinA !== sinB) return sinA ? 1 : -1;
        // Pesos y UF no se comparan entre sí: primero unos, después los otros.
        if (a.moneda !== b.moneda) return a.moneda === 'CLP' ? -1 : 1;
        const diferencia = (a.precio || 0) - (b.precio || 0);
        if (diferencia) return orden === 'precio_asc' ? diferencia : -diferencia;
      }
      const estado = (RANGO_ESTADO[a.estado] || 0) - (RANGO_ESTADO[b.estado] || 0);
      if (estado) return estado;
      if (a.destacada !== b.destacada) return a.destacada ? -1 : 1;
      return String(b.publicada_en || '').localeCompare(String(a.publicada_en || ''));
    });
  }

  function opciones(select, valores, textoTodos) {
    const actual = select.value;
    vaciar(select);
    select.appendChild(el('option', { value: '', texto: textoTodos }));
    valores.forEach(function (v) { select.appendChild(el('option', { value: v[0], texto: v[1] })); });
    select.value = valores.some(function (v) { return v[0] === actual; }) ? actual : '';
  }

  function iniciarListado() {
    const grid = document.querySelector('[data-prop-grid]');
    const estado = document.querySelector('[data-prop-estado]');
    const resultados = document.querySelector('[data-prop-resultados]');
    const filtros = document.querySelector('[data-prop-filtros]');
    const fComuna = document.querySelector('[data-filtro="comuna"]');
    const fTipo = document.querySelector('[data-filtro="tipo"]');
    const fDormitorios = document.querySelector('[data-filtro="dormitorios"]');
    const fOrden = document.querySelector('[data-filtro="orden"]');
    const pestanas = Array.prototype.slice.call(document.querySelectorAll('[data-operacion]'));
    if (!grid || !estado) return;

    let operacion = new URLSearchParams(window.location.search).get('operacion') === 'venta' ? 'venta' : 'arriendo';
    let propiedades = null;

    function marcarPestanas() {
      pestanas.forEach(function (tab) {
        const activa = tab.getAttribute('data-operacion') === operacion;
        tab.setAttribute('aria-selected', activa ? 'true' : 'false');
        tab.setAttribute('tabindex', activa ? '0' : '-1');
      });
      document.title = 'Propiedades ' + OPERACION[operacion].frase + ' | Coproactiva';
    }

    function contar() {
      pestanas.forEach(function (tab) {
        const num = tab.querySelector('.prop-tab-num');
        if (!num) return;
        const op = tab.getAttribute('data-operacion');
        num.textContent = String(propiedades.filter(function (p) { return p.operacion === op; }).length);
        num.hidden = false;
      });
    }

    function prepararFiltros(lista) {
      const comunas = Array.from(new Set(lista.map(function (p) { return p.comuna; }).filter(Boolean)))
        .sort(function (a, b) { return a.localeCompare(b, 'es'); });
      const tipos = Array.from(new Set(lista.map(function (p) { return p.tipo; })))
        .sort(function (a, b) { return (TIPO[a] || a).localeCompare(TIPO[b] || b, 'es'); });
      opciones(fComuna, comunas.map(function (c) { return [c, c]; }), 'Todas');
      opciones(fTipo, tipos.map(function (t) { return [t, TIPO[t] || t]; }), 'Todos');
      // Con pocas propiedades los filtros solo estorban.
      filtros.hidden = lista.length <= 3;
    }

    function dibujar() {
      const deLaOperacion = propiedades.filter(function (p) { return p.operacion === operacion; });
      const minimo = Number(fDormitorios.value || 0);
      const lista = ordenar(deLaOperacion.filter(function (p) {
        return (!fComuna.value || p.comuna === fComuna.value)
          && (!fTipo.value || p.tipo === fTipo.value)
          && (!minimo || (p.dormitorios || 0) >= minimo);
      }), fOrden.value);

      vaciar(grid);
      vaciar(estado);
      resultados.hidden = true;

      if (!deLaOperacion.length) {
        const otra = operacion === 'arriendo' ? 'venta' : 'arriendo';
        const hayOtra = propiedades.some(function (p) { return p.operacion === otra; });
        estado.appendChild(mensaje(
          'Por ahora no hay propiedades ' + OPERACION[operacion].frase,
          'Escríbenos y te avisamos cuando publiquemos una que te sirva.',
          [
            botonWhatsApp('Consultar por WhatsApp',
              'Hola, busco una propiedad ' + OPERACION[operacion].frase + '. ¿Me pueden avisar cuando tengan una disponible?',
              'propiedades_vacio'),
            hayOtra ? el('a', { clase: 'button secondary', href: urlListado(otra), 'data-operacion-enlace': otra,
              texto: 'Ver propiedades ' + OPERACION[otra].frase }) : null
          ]
        ));
        return;
      }
      if (!lista.length) {
        const limpiar = el('button', { clase: 'button secondary', type: 'button', texto: 'Quitar filtros' });
        limpiar.addEventListener('click', function () {
          fComuna.value = '';
          fTipo.value = '';
          fDormitorios.value = '';
          dibujar();
        });
        estado.appendChild(mensaje('No hay propiedades con esos filtros', 'Prueba con otra comuna o menos dormitorios.', [limpiar]));
        return;
      }
      resultados.textContent = plural(lista.length, 'propiedad', 'propiedades') + ' ' + OPERACION[operacion].frase;
      resultados.hidden = false;
      lista.forEach(function (p) { grid.appendChild(tarjeta(p)); });
    }

    function cambiarOperacion(nueva) {
      if (nueva === operacion) return;
      operacion = nueva;
      history.replaceState(null, '', urlListado(operacion));
      marcarPestanas();
      if (!propiedades) return;
      // Todo a cero, orden incluido: la otra pestaña puede no mostrar la
      // barra de filtros, y un orden invisible confunde.
      fComuna.value = '';
      fTipo.value = '';
      fDormitorios.value = '';
      fOrden.value = '';
      prepararFiltros(propiedades.filter(function (p) { return p.operacion === operacion; }));
      dibujar();
    }

    pestanas.forEach(function (tab, i) {
      tab.addEventListener('click', function (evento) {
        evento.preventDefault();
        cambiarOperacion(tab.getAttribute('data-operacion'));
      });
      tab.addEventListener('keydown', function (evento) {
        if (evento.key !== 'ArrowRight' && evento.key !== 'ArrowLeft') return;
        const siguiente = pestanas[(i + (evento.key === 'ArrowRight' ? 1 : pestanas.length - 1)) % pestanas.length];
        siguiente.focus();
        cambiarOperacion(siguiente.getAttribute('data-operacion'));
      });
    });
    estado.addEventListener('click', function (evento) {
      const enlace = evento.target.closest('[data-operacion-enlace]');
      if (!enlace) return;
      evento.preventDefault();
      cambiarOperacion(enlace.getAttribute('data-operacion-enlace'));
    });
    [fComuna, fTipo, fDormitorios, fOrden].forEach(function (select) {
      select.addEventListener('change', dibujar);
    });

    function cargar() {
      vaciar(estado);
      grid.setAttribute('aria-busy', 'true');
      estado.appendChild(el('div', { clase: 'prop-cargando', 'aria-label': 'Cargando propiedades' },
        [el('span'), el('span'), el('span')]));
      seccionVisible()
        .then(function (visible) {
          if (visible) return consultar('select=' + COLUMNAS_LISTADO + '&publicada=is.true&order=publicada_en.desc.nullslast');
          grid.removeAttribute('aria-busy');
          vaciar(estado);
          const pestanasBarra = document.querySelector('.prop-tabs');
          if (pestanasBarra) pestanasBarra.hidden = true;
          estado.appendChild(mensajeSeccionApagada());
          return null;
        })
        .then(function (datos) {
          if (datos === null) return;
          propiedades = Array.isArray(datos) ? datos : [];
          grid.removeAttribute('aria-busy');
          contar();
          prepararFiltros(propiedades.filter(function (p) { return p.operacion === operacion; }));
          dibujar();
        })
        .catch(function (error) {
          console.error('Propiedades: no se pudo cargar el listado.', error);
          grid.removeAttribute('aria-busy');
          vaciar(estado);
          const reintentar = el('button', { clase: 'button secondary', type: 'button', texto: 'Reintentar' });
          reintentar.addEventListener('click', cargar);
          estado.appendChild(mensaje(
            'No pudimos cargar las propiedades',
            'Intenta de nuevo en unos minutos o escríbenos y te contamos qué tenemos disponible.',
            [botonWhatsApp('Consultar por WhatsApp', 'Hola, quiero consultar por propiedades en arriendo o venta.', 'propiedades_error'), reintentar]
          ));
        });
    }

    marcarPestanas();
    cargar();
  }

  /* ----------------------------------------------------------------- Ficha */

  function galeria(p) {
    const fotos = (p.fotos || []).filter(function (f) { return f && f.ruta; });
    const contenedor = el('div', { clase: 'prop-galeria' });
    if (!fotos.length) {
      contenedor.appendChild(el('div', { clase: 'prop-carrusel' }, [el('figure', {}, [imagenSinFoto()])]));
      return contenedor;
    }

    const carrusel = el('div', {
      clase: 'prop-carrusel', tabindex: '0', role: 'region',
      'aria-label': 'Fotos de la propiedad. Usa las flechas para recorrerlas.'
    }, fotos.map(function (f, i) {
      return el('figure', {}, [el('img', {
        src: urlFoto(f.ruta), alt: p.titulo + ' — foto ' + (i + 1) + ' de ' + fotos.length,
        loading: i === 0 ? 'eager' : 'lazy', decoding: 'async',
        width: f.ancho ? String(f.ancho) : null, height: f.alto ? String(f.alto) : null
      })]);
    }));
    const marco = el('div', { clase: 'prop-carrusel-marco' }, [carrusel]);
    contenedor.appendChild(marco);
    if (fotos.length === 1) return contenedor;

    const anterior = el('button', { clase: 'prop-flecha anterior', type: 'button', 'aria-label': 'Foto anterior', texto: '‹' });
    const siguiente = el('button', { clase: 'prop-flecha siguiente', type: 'button', 'aria-label': 'Foto siguiente', texto: '›' });
    const contador = el('span', { clase: 'prop-contador', 'aria-live': 'polite' });
    marco.appendChild(anterior);
    marco.appendChild(siguiente);
    marco.appendChild(contador);

    const miniaturas = el('div', { clase: 'prop-miniaturas' }, fotos.map(function (f, i) {
      const boton = el('button', { type: 'button', 'aria-label': 'Ver foto ' + (i + 1) }, [
        el('img', { src: urlFoto(f.mini || f.ruta), alt: '', loading: 'lazy', decoding: 'async' })
      ]);
      boton.addEventListener('click', function () { ir(i); });
      return boton;
    }));
    contenedor.appendChild(miniaturas);

    let actual = 0;
    function ir(i) {
      const destino = Math.max(0, Math.min(fotos.length - 1, i));
      carrusel.scrollTo({ left: destino * carrusel.clientWidth, behavior: 'smooth' });
    }
    function actualizar() {
      actual = Math.round(carrusel.scrollLeft / Math.max(1, carrusel.clientWidth));
      contador.textContent = (actual + 1) + ' / ' + fotos.length;
      anterior.disabled = actual === 0;
      siguiente.disabled = actual === fotos.length - 1;
      Array.prototype.forEach.call(miniaturas.children, function (b, i) {
        b.setAttribute('aria-current', i === actual ? 'true' : 'false');
      });
    }
    anterior.addEventListener('click', function () { ir(actual - 1); });
    siguiente.addEventListener('click', function () { ir(actual + 1); });
    carrusel.addEventListener('scroll', function () { window.requestAnimationFrame(actualizar); }, { passive: true });
    carrusel.addEventListener('keydown', function (evento) {
      if (evento.key === 'ArrowRight') { evento.preventDefault(); ir(actual + 1); }
      if (evento.key === 'ArrowLeft') { evento.preventDefault(); ir(actual - 1); }
    });
    window.addEventListener('resize', function () { ir(actual); });
    actualizar();
    return contenedor;
  }

  function tablaDatos(p) {
    const filas = [];
    function fila(nombre, valor) {
      if (valor === null || valor === undefined || valor === '') return;
      filas.push(el('div', {}, [el('dt', { texto: nombre }), el('dd', { texto: String(valor) })]));
    }
    fila('Tipo', TIPO[p.tipo]);
    fila('Dormitorios', p.dormitorios);
    fila('Baños', p.banos);
    fila('Superficie útil', p.superficie_util ? metros(p.superficie_util) : null);
    fila('Superficie total', p.superficie_total ? metros(p.superficie_total) : null);
    fila('Estacionamientos', p.estacionamientos);
    fila('Bodegas', p.bodegas);
    fila('Gastos comunes', p.gastos_comunes ? '$' + pesosCL.format(p.gastos_comunes) : null);
    if (p.amoblada) fila('Amoblada', 'Sí');
    if (p.mascotas === true) fila('Mascotas', 'Se aceptan');
    if (p.mascotas === false) fila('Mascotas', 'No se aceptan');
    return el('dl', { clase: 'prop-tabla' }, filas);
  }

  function fijarMeta(selector, atributo, valor) {
    const nodo = document.querySelector(selector);
    if (nodo && valor) nodo.setAttribute(atributo, valor);
  }

  function compartir(p, aviso) {
    const url = urlFicha(p.codigo);
    if (navigator.share) {
      navigator.share({ title: p.titulo, text: p.titulo + ' — ' + precio(p), url: url }).catch(function () {});
      return;
    }
    const listo = function () { aviso.textContent = 'Enlace copiado.'; };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(listo, function () { window.prompt('Copia el enlace:', url); });
    } else {
      window.prompt('Copia el enlace:', url);
    }
  }

  function iniciarFicha() {
    const raiz = document.querySelector('[data-prop-ficha]');
    const migaOperacion = document.querySelector('[data-miga-operacion]');
    const migaCodigo = document.querySelector('[data-miga-codigo]');
    if (!raiz) return;
    const codigo = (new URLSearchParams(window.location.search).get('codigo') || '').trim().toUpperCase();

    function noDisponible() {
      vaciar(raiz);
      raiz.removeAttribute('aria-busy');
      raiz.className = 'page-wrap prop-ficha-vacia';
      document.title = 'Propiedad no disponible | Coproactiva';
      const robots = document.querySelector('meta[name="robots"]');
      if (robots) robots.setAttribute('content', 'noindex, follow');
      raiz.appendChild(mensaje(
        'Esta propiedad no está disponible',
        'Puede que ya no esté publicada o que el enlace esté incompleto.',
        [
          el('a', { clase: 'button', href: urlListado('arriendo'), texto: 'Ver arriendos' }),
          el('a', { clase: 'button secondary', href: urlListado('venta'), texto: 'Ver ventas' })
        ]
      ));
    }

    function dibujar(p) {
      const op = OPERACION[p.operacion] || OPERACION.arriendo;
      const titulo = p.titulo + ' | Propiedades Coproactiva';
      const descripcion = [op.singular + ' · ' + (TIPO[p.tipo] || 'Propiedad'), lugar(p), precio(p)].filter(Boolean).join(' · ');
      document.title = titulo;
      fijarMeta('meta[name="description"]', 'content', descripcion);
      fijarMeta('meta[property="og:title"]', 'content', titulo);
      fijarMeta('meta[property="og:description"]', 'content', descripcion);
      fijarMeta('meta[property="og:url"]', 'content', urlFicha(p.codigo));
      if (!document.querySelector('link[rel="canonical"]')) {
        document.head.appendChild(el('link', { rel: 'canonical', href: urlFicha(p.codigo) }));
      }
      if (p.fotos && p.fotos[0]) fijarMeta('meta[property="og:image"]', 'content', urlFoto(p.fotos[0].ruta));
      if (migaOperacion) {
        migaOperacion.textContent = op.plural;
        migaOperacion.setAttribute('href', urlListado(p.operacion));
      }
      if (migaCodigo) migaCodigo.textContent = p.codigo;

      const disponible = !ESTADO[p.estado] || p.estado === 'reservada';
      const textoWhatsApp = disponible
        ? 'Hola, me interesa la propiedad ' + p.codigo + ' (' + p.titulo + ') que vi en coproactiva.cl. ¿Sigue disponible?'
        : 'Hola, vi la propiedad ' + p.codigo + ' en coproactiva.cl. ¿Tienen alguna similar disponible?';
      const aviso = el('p', { clase: 'prop-compartido', 'aria-live': 'polite' });
      const botonCompartir = el('button', { clase: 'button secondary', type: 'button', texto: 'Compartir' });
      botonCompartir.addEventListener('click', function () { compartir(p, aviso); });

      const resumen = el('aside', { clase: 'prop-resumen', 'aria-label': 'Resumen de la propiedad' }, [
        el('p', { clase: 'eyebrow', texto: op.singular + ' · ' + (TIPO[p.tipo] || 'Propiedad') }),
        el('h1', { texto: p.titulo }),
        lugar(p) ? el('p', { clase: 'prop-lugar', texto: lugar(p) }) : null,
        el('p', { clase: 'prop-precio' }, [
          precio(p),
          p.operacion === 'arriendo' && p.precio !== null ? el('small', { texto: ' al mes' }) : null
        ]),
        p.gastos_comunes ? el('p', { clase: 'prop-gc', texto: 'Gastos comunes aprox. $' + pesosCL.format(p.gastos_comunes) }) : null,
        ESTADO[p.estado] ? el('p', { clase: 'prop-estado-aviso', texto: ESTADO[p.estado].aviso }) : null,
        el('div', { clase: 'prop-acciones' }, [
          botonWhatsApp(disponible ? 'Consultar por WhatsApp' : 'Consultar por similares', textoWhatsApp, 'propiedad_ficha'),
          botonCompartir
        ]),
        aviso,
        el('p', { clase: 'prop-codigo', texto: 'Código ' + p.codigo })
      ]);

      const detalle = el('div', { clase: 'prop-detalle' }, [
        el('h2', { texto: 'Características' }),
        tablaDatos(p),
        p.caracteristicas && p.caracteristicas.length
          ? el('ul', { clase: 'prop-caracteristicas' }, p.caracteristicas.map(function (c) { return el('li', { texto: c }); }))
          : null,
        p.descripcion ? el('h2', { texto: 'Descripción' }) : null,
        p.descripcion ? el('p', { clase: 'prop-descripcion', texto: p.descripcion }) : null
      ]);

      vaciar(raiz);
      raiz.removeAttribute('aria-busy');
      raiz.appendChild(galeria(p));
      raiz.appendChild(resumen);
      raiz.appendChild(detalle);
    }

    if (!/^[A-Z0-9-]{1,20}$/.test(codigo)) {
      noDisponible();
      return;
    }
    seccionVisible()
      .then(function (visible) {
        if (visible) return consultar('select=' + COLUMNAS_FICHA + '&publicada=is.true&codigo=eq.' + encodeURIComponent(codigo) + '&limit=1');
        vaciar(raiz);
        raiz.removeAttribute('aria-busy');
        raiz.className = 'page-wrap prop-ficha-vacia';
        raiz.appendChild(mensajeSeccionApagada());
        return null;
      })
      .then(function (datos) {
        if (datos === null) return;
        if (Array.isArray(datos) && datos.length) dibujar(datos[0]);
        else noDisponible();
      })
      .catch(function (error) {
        console.error('Propiedades: no se pudo cargar la ficha.', error);
        vaciar(raiz);
        raiz.removeAttribute('aria-busy');
        raiz.className = 'page-wrap prop-ficha-vacia';
        const reintentar = el('button', { clase: 'button secondary', type: 'button', texto: 'Reintentar' });
        reintentar.addEventListener('click', function () { window.location.reload(); });
        raiz.appendChild(mensaje(
          'No pudimos cargar la propiedad',
          'Intenta de nuevo en unos minutos o escríbenos indicando el código ' + codigo + '.',
          [botonWhatsApp('Consultar por WhatsApp', 'Hola, quiero consultar por la propiedad ' + codigo + '.', 'propiedad_error'), reintentar]
        ));
      });
  }

  document.addEventListener('DOMContentLoaded', function () {
    const pagina = document.body.getAttribute('data-propiedades');
    if (pagina === 'listado') iniciarListado();
    if (pagina === 'ficha') iniciarFicha();
  });
})();
