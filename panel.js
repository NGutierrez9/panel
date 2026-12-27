/*
 * Panel personal: pinta un JSON en la página.
 *
 * - Datos, por este orden (ver «Carga y arranque», al final):
 *     1. window.PANEL_DATOS, si existe (página empaquetada en un solo fichero).
 *     2. Página alojada en GitHub Pages: el JSON se lee de un repositorio privado con
 *        una clave de solo lectura que se pega una vez en cada dispositivo.
 *     3. En local: fetch de ../datos/panel.json; ?datos=nombre carga ../datos/nombre.json.
 * - La compra (solo en la página alojada) va aparte y en vivo: se lee y se escribe
 *   directamente en otro repositorio privado, con su propia clave (ver «Compra en vivo»).
 * - Todo lo que viene de los datos se escribe como nodo de texto o atributo
 *   (nunca innerHTML): los textos salen de notas personales.
 * - Cualquier campo puede faltar: se pinta «—» o el estado «sin conectar».
 */
(function programaDelPanel() {
  'use strict';

  /* De dónde lee los datos la página alojada: repositorio privado y fichero dentro de él. */
  var REPO_DATOS = 'NGutierrez9/panel-datos';
  var RUTA_DATOS = 'datos/panel.json';
  /* Dónde vive la lista de la compra, que la app y esta página leen y escriben al momento. */
  var REPO_VIVO = 'NGutierrez9/panel-vivo';
  var RUTA_VIVO = 'compra.json';
  /* En ese mismo repositorio, lo que se ha puesto a mano en los huecos de la semana. */
  var RUTA_PLAN = 'plan.json';
  /* GitHub. Solo para pruebas en este mismo ordenador, ?api=local manda las peticiones al
     servidor que sirve la página; en la página alojada no se puede cambiar. */
  var API = (function () {
    var enCasa = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
    var pedido = new URLSearchParams(window.location.search).get('api') === 'local';
    return enCasa && pedido ? window.location.origin : 'https://api.github.com';
  })();

  var DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
  var DIAS_ABR = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
  var LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
    'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var MESES_ABR = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  var FRENTES = { universidad: 'Universidad', deporte: 'Deporte', proyectos: 'Proyectos', diaADia: 'Día a día' };
  /* Las pantallas del menú. A la de un frente van, además de su tarjeta, lo pendiente y lo que viene de ese frente. */
  var PANTALLAS = [
    { id: 'resumen', nombre: 'Resumen' }, { id: 'calendario', nombre: 'Calendario' },
    { id: 'estudio', nombre: 'Estudio', frente: 'universidad' }, { id: 'deporte', nombre: 'Deporte', frente: 'deporte' },
    { id: 'proyectos', nombre: 'Proyectos', frente: 'proyectos' }, { id: 'diaadia', nombre: 'Día a día', frente: 'diaADia' }
  ];
  var DE_FRENTE = PANTALLAS.filter(function (p) { return !!p.frente; });
  var VIENE_RESUMEN = 3;   // filas de «Lo que viene» en el resumen; el resto, en el calendario
  var PEND_RESUMEN = 3;    // líneas de «Pendiente de ti» en el resumen; el resto, tras un botón
  // Tipos de franja de la semana, en el orden de la leyenda.
  var TIPOS = { universidad: 'Universidad', deporte: 'Deporte', proyectos: 'Proyectos', diaADia: 'Día a día', trabajo: 'Trabajo', libre: 'Hueco libre' };
  var FRANJAS = [['manana', 'Mañana'], ['jornada', 'Jornada'], ['tarde', 'Tarde'], ['noche', 'Noche']];
  var ESTADOS = { hecho: 'hecho', previsto: 'previsto', 'sin-dato': 'sin dato del reloj', 'no-hecho': 'no hecho',
    elegido: 'elegido por ti', regla: 'lo propone el panel' };
  var FRANJAS_PLAN = { manana: 'Mañana', tarde: 'Tarde', noche: 'Noche' };
  var FUENTES = [['garmin', 'Garmin'], ['vault', 'Notas'], ['appListas', 'AppListas']];

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var ICONOS = {
    check: [['polyline', { points: '20 6 9 17 4 12' }]],
    aviso: [['path', { d: 'M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z' }],
      ['line', { x1: 12, y1: 9, x2: 12, y2: 13 }], ['line', { x1: 12, y1: 17, x2: 12.01, y2: 17 }]],
    luna: [['path', { d: 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z' }]],
    flecha: [['polyline', { points: '9 18 15 12 9 6' }]]
  };

  /* ───────── Utilidades de datos ───────── */

  function tiene(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function esObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
  function obj(x) { return esObj(x) ? x : {}; }
  function lista(x) { return Array.isArray(x) ? x : []; }
  function num(x) { return typeof x === 'number' && isFinite(x) ? x : null; }
  function txt(x) {
    if (typeof x === 'number' && isFinite(x)) return String(x);
    return typeof x === 'string' ? x.trim() : '';
  }
  function frente(x) { return tiene(FRENTES, x) ? x : 'neutro'; }
  function plural(n, uno, varios) { return n === 1 ? uno : varios; }
  function dec(x) { return String(Math.round(x * 10) / 10).replace('.', ','); }
  function dos(n) { return (n < 10 ? '0' : '') + n; }
  function mayus(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  /* Fechas: se trabaja con «AAAA-MM-DD» tal cual viene, sin husos horarios. */
  function deDias(n) {
    var f = new Date(n * 864e5);
    return { a: f.getUTCFullYear(), m: f.getUTCMonth(), d: f.getUTCDate(), n: n, dds: (f.getUTCDay() + 6) % 7 };
  }
  function fecha(s) {
    var m = typeof s === 'string' && /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (!m) return null;
    var f = deDias(Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5));
    return f.m === +m[2] - 1 && f.d === +m[3] ? f : null;
  }
  function fCorta(f, ref) { return f.d + ' ' + MESES_ABR[f.m] + (ref && ref.a !== f.a ? ' ' + f.a : ''); }
  function fDia(f) { return DIAS_ABR[f.dds] + ' ' + f.d; }
  function rangoFechas(a, b) {
    if (!a || !b) return '';
    if (a.a === b.a && a.m === b.m) return a.d + '–' + b.d + ' de ' + MESES[a.m];
    return a.d + ' ' + MESES_ABR[a.m] + ' – ' + b.d + ' ' + MESES_ABR[b.m];
  }
  /* «2026-01-15T07:30:00» → «jue 15 ene, 07:30», con la hora tal como viene escrita; '' si no es una fecha. */
  function fechaHora(s) {
    var g = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(typeof s === 'string' ? s : '');
    var f = g && fecha(g[1]);
    return f ? fDia(f) + ' ' + MESES_ABR[f.m] + ', ' + g[2] + ':' + g[3] : '';
  }
  function haceDias(n) { return n <= 0 ? 'hoy' : n === 1 ? 'ayer' : 'hace ' + n + ' días'; }
  function enDias(n) {
    if (n === null) return '';
    if (n < 0) return haceDias(-n);
    if (n === 0) return 'hoy';
    if (n === 1) return 'mañana';
    // Hasta un mes, el día exacto: a tres semanas de un examen «≈3 sem» no ayuda a planificar.
    return n <= 31 ? 'en ' + n + ' días' : '≈' + Math.round(n / 7) + ' sem';
  }

  /* Horas «HH:MM» → minutos del día. */
  function mins(s) {
    var m = typeof s === 'string' && /^(\d{1,2}):(\d{2})/.exec(s);
    if (!m) return null;
    var v = +m[1] * 60 + +m[2];
    return v <= 1440 ? v : null;
  }
  function hora(s) {
    var v = mins(s);
    return v === null ? '' : Math.floor(v / 60) + ':' + dos(v % 60);
  }
  function rango(a, b) {
    var x = hora(a), y = hora(b);
    return x && y ? x + '–' + y : (x || y);
  }
  /* «07:00»–«15:00» → «7–15 h» (para celdas estrechas); si hay minutos, el rango normal. */
  function rangoCorto(a, b) {
    var x = mins(a), y = mins(b);
    return x !== null && y !== null && x % 60 === 0 && y % 60 === 0 ? x / 60 + '–' + y / 60 + ' h' : rango(a, b);
  }

  /* ───────── Utilidades de DOM ───────── */

  function anadir(nodo, hijo) {
    if (hijo === null || hijo === undefined || hijo === false || hijo === '') return;
    if (Array.isArray(hijo)) { hijo.forEach(function (x) { anadir(nodo, x); }); return; }
    nodo.appendChild(hijo.nodeType ? hijo : document.createTextNode(String(hijo)));
  }
  function atributos(nodo, props) {
    for (var k in props) {
      if (!tiene(props, k)) continue;
      var v = props[k];
      if (v === null || v === undefined || v === false || v === '') continue;
      nodo.setAttribute(k, v === true ? '' : String(v));
    }
  }
  /* h('li', {class: 'x', title: t}, hijo, 'texto', [más hijos]) */
  function h(etiqueta, props) {
    var n = document.createElement(etiqueta);
    if (props) atributos(n, props);
    for (var i = 2; i < arguments.length; i++) anadir(n, arguments[i]);
    return n;
  }
  function svg(etiqueta, props) {
    var n = document.createElementNS(SVG_NS, etiqueta);
    if (props) atributos(n, props);
    for (var i = 2; i < arguments.length; i++) anadir(n, arguments[i]);
    return n;
  }
  function icono(nombre, lado) {
    return svg('svg', { class: 'ico', width: lado, height: lado, viewBox: '0 0 24 24', 'aria-hidden': 'true' },
      ICONOS[nombre].map(function (p) { return svg(p[0], p[1]); }));
  }
  function porId(id) { return document.getElementById(id); }
  /* Vacía el elemento y le pone el contenido nuevo. */
  function poner(id) {
    var n = porId(id);
    if (!n) return null;
    n.textContent = '';
    for (var i = 1; i < arguments.length; i++) anadir(n, arguments[i]);
    return n;
  }
  function oculto(texto) { return h('span', { class: 'vh' }, texto); }
  /* Texto largo de notas: 2 líneas con elipsis y el texto completo en title. */
  function recorte(texto, clase) {
    return h('span', { class: 'recorte' + (clase ? ' ' + clase : ''), title: texto }, texto);
  }
  function sinConectar(motivo, error) {
    motivo = txt(motivo); error = txt(error);
    return h('div', { class: 'sin-conectar' }, h('strong', null, 'Sin conectar'),
      motivo ? h('span', null, motivo) : null,
      error && error !== motivo ? h('small', null, (motivo ? 'Error: ' : '') + error) : null);
  }
  function aviso(contenido) {
    return h('p', { class: 'aviso' }, icono('aviso', 14), h('span', null, contenido));
  }
  function boton(texto, clase, alPulsar) {
    var b = h('button', { type: 'button', class: clase }, texto);
    b.addEventListener('click', alPulsar);
    return b;
  }
  /* Marca la tarjeta que contiene `id` como tenue (sin conectar) o normal. */
  function tenue(id, si) {
    var n = porId(id), t = n && n.closest('.tarjeta');
    if (t) t.classList.toggle('tenue', !!si);
  }

  /* ───────── Cabecera ───────── */

  function pintarCabecera(d, hoy) {
    fechaLarga = hoy ? mayus(DIAS[hoy.dds]) + ' ' + hoy.d + ' de ' + MESES[hoy.m] : 'Sin fecha';
    tituloPantalla();
    if (hoy) document.title = 'Panel · ' + fDia(hoy) + ' ' + MESES_ABR[hoy.m];

    // Indicadores opcionales: si llegan a null no se pintan.
    var ind = obj(d.indicadores), piezas = [];
    if (esObj(ind.pc)) {
      var ocupado = ind.pc.ocupado === true;
      piezas.push(h('li', { class: 'ind' + (ocupado ? ' ocupado' : '') },
        ocupado ? icono('luna', 14) : null,
        txt(ind.pc.texto) || (ocupado ? 'PC ocupado' : 'PC libre')));
    }
    if (esObj(ind.gastos) && num(ind.gastos.gastado) !== null) {
      var gastado = ind.gastos.gastado, limite = num(ind.gastos.limite);
      var relleno = h('span', { class: 'ind-relleno' });
      relleno.style.width = (limite > 0 ? Math.max(0, Math.min(100, gastado / limite * 100)) : 0) + '%';
      piezas.push(h('li', { class: 'ind ind-gastos' },
        h('span', { class: 'ind-rot' }, 'Gastos de la semana'),
        limite > 0 ? h('span', { class: 'ind-barra', 'aria-hidden': 'true' }, relleno) : null,
        h('span', { class: 'ind-num' }, dec(gastado), h('small', null, (limite !== null ? ' de ' + dec(limite) : '') + ' €'))));
    }
    var ul = poner('indicadores', piezas);
    if (ul) ul.hidden = !piezas.length;
  }

  /* ───────── Hoy ───────── */

  var DIA_INI = 6 * 60, DIA_FIN = 24 * 60;   // la barra del día va de 6 a 24 h
  function pct(m) { return (Math.max(DIA_INI, Math.min(DIA_FIN, m)) - DIA_INI) / (DIA_FIN - DIA_INI) * 100; }
  function tipoBloque(b) { return ({ despertar: 1, deporte: 1, trabajo: 1, libre: 1 })[b.tipo] === 1 ? b.tipo : 'otro'; }
  function momento(m) { return m === null ? 'Sin hora' : m < 13 * 60 ? 'Mañana' : m < 20 * 60 + 30 ? 'Tarde' : 'Noche'; }

  function pintarHoy(d) {
    var bloques = lista(obj(d.hoy).bloques).filter(esObj);
    var regla = esObj(d.estaNoche) ? d.estaNoche : null;
    var iso = txt(obj(d.hoy).fecha).slice(0, 10), huecos = huecosPlan();

    // El hueco libre que desemboca en «Esta noche»: el que empieza a su hora o, si no, el último.
    var libres = bloques.filter(function (b) { return b.tipo === 'libre'; });
    var hueco = (regla && libres.filter(function (b) { return b.desde === regla.desde; })[0]) ||
      libres[libres.length - 1] || null;

    // Lo que se haya puesto a mano para esta noche manda sobre la regla, si la noche es un hueco suyo.
    var deHoy = lista(obj(d.semana).dias).filter(function (x) { return esObj(x) && txt(x.fecha).slice(0, 10) === iso; })[0];
    var celdaNoche = deHoy ? franja(deHoy.noche) : null, tocable = !!(hueco && celdaNoche && celdaNoche.hueco);
    var mia = tocable ? huecos[iso + '/noche'] || null : null, noche = regla;
    if (mia) {
      noche = mia.frente === 'libre' ? null
        : { desde: hueco.desde, hasta: hueco.hasta, frente: mia.frente, titulo: mia.titulo, motivo: 'Elegido por ti' };
    }
    var proponia = mia && regla && txt(regla.titulo) ? txt(regla.titulo) : '';

    var fijos = bloques.length - libres.length;
    poner('hoy-resumen', bloques.length
      ? fijos + ' ' + plural(fijos, 'bloque fijo', 'bloques fijos') + ' · ' +
        libres.length + ' ' + plural(libres.length, 'hueco', 'huecos')
      : 'sin bloques');

    pintarBarra(bloques, hueco, noche);

    var filas = bloques.filter(function (b) { return b !== hueco; }).map(function (b) {
      var tipo = tipoBloque(b), horas = rango(b.desde, b.hasta), nota = txt(b.nota);
      return h('li', { class: 'bloque b-' + tipo },
        h('span', { class: 'bloque-hora', title: b.franja ? horas : null },
          b.franja ? momento(mins(b.desde)) : (horas || '—')),
        h('span', { class: 'punto', 'aria-hidden': 'true' }),
        h('span', { class: 'bloque-texto' }, txt(b.texto) || '—',
          nota ? h('span', { class: 'bloque-nota' }, ' · ' + nota) : null));
    });
    // Lo puesto a mano en la mañana o la tarde de hoy, si son huecos suyos.
    ['manana', 'tarde'].forEach(function (fr) {
      var a = huecos[iso + '/' + fr], c = deHoy ? franja(deHoy[fr]) : null;
      if (!a || a.frente === 'libre' || !c || !c.hueco) return;
      filas.push(h('li', { class: 'bloque b-plan', 'data-frente': frente(a.frente) },
        h('span', { class: 'bloque-hora' }, FRANJAS_PLAN[fr]),
        h('span', { class: 'punto', 'aria-hidden': 'true' }),
        h('span', { class: 'bloque-texto' }, a.titulo, h('span', { class: 'bloque-nota' }, ' · elegido por ti'))));
    });
    var ul = poner('hoy-bloques', filas);
    if (ul) ul.hidden = !filas.length;

    // Esta noche: recomendación (tarjeta de color) o «Noche libre» (borde discontinuo).
    var caja = porId('esta-noche');
    if (!caja) return;
    caja.textContent = '';
    var horario = (noche && rango(noche.desde, noche.hasta)) || (hueco && rango(hueco.desde, hueco.hasta)) || '';
    anadir(caja, h('div', { class: 'noche-cab' }, h('h3', null, 'Esta noche'),
      horario ? h('span', null, horario) : null));
    // Con el plan conectado, la noche se cambia también desde aquí.
    var cambiar = tocable && planUsable()
      ? h('button', { type: 'button', class: 'noche-cambiar', id: 'noche-cambiar' }, noche || mia ? 'Cambiar' : 'Elegir') : null;
    if (cambiar) cambiar.addEventListener('click', function () { abrirSelector(iso, 'noche', true); });
    if (noche) {
      caja.className = 'noche';
      caja.setAttribute('data-frente', frente(noche.frente));
      var titulo = [txt(noche.titulo), txt(noche.detalle)].filter(Boolean).join(' — ') || '—';
      anadir(caja, h('p', { class: 'noche-titulo' }, titulo));
      // Lo segundo en importancia, para no perderlo de vista.
      var tb = obj(noche.tambien), tbTexto = [txt(tb.titulo), txt(tb.detalle)].filter(Boolean).join(' — ');
      if (tbTexto) {
        anadir(caja, h('p', { class: 'noche-tambien' }, h('strong', null, 'Y también '), tbTexto,
          txt(tb.nota) ? h('span', null, ' · ' + txt(tb.nota)) : null));
      } else if (proponia) {
        anadir(caja, h('p', { class: 'noche-tambien' }, h('strong', null, 'El panel proponía '), proponia));
      }
      var motivo = txt(noche.motivo);
      if (motivo || noche.origen === 'regla' || cambiar) {
        anadir(caja, h('div', { class: 'noche-pie' },
          motivo ? h('p', { class: 'noche-motivo' }, motivo) : null,
          noche.origen === 'regla'
            ? h('span', { class: 'noche-origen', title: 'Elegido con una regla simple, sin inteligencia artificial' }, 'regla simple')
            : null,
          cambiar));
      }
    } else {
      caja.className = 'noche libre';
      caja.removeAttribute('data-frente');
      anadir(caja, h('p', { class: 'noche-titulo' }, hueco ? 'Noche libre' : 'Sin hueco esta noche'));
      if (mia || cambiar) {
        anadir(caja, h('div', { class: 'noche-pie' },
          h('p', { class: 'noche-motivo' }, mia ? 'Elegido por ti' + (proponia ? ' · el panel proponía ' + proponia : '') : ''),
          cambiar));
      }
    }
  }

  function pintarBarra(bloques, hueco, noche) {
    var segmentos = [], marcas = [{ m: DIA_INI, t: '6 h' }, { m: DIA_FIN, t: '24' }], leyenda = [];
    bloques.forEach(function (b) {
      var a = mins(b.desde), z = mins(b.hasta);
      if (a === null || z === null || z <= a) return;
      var x = pct(a), ancho = pct(z) - x;
      if (ancho <= 0) return;
      var s = h('span', { class: 'seg seg-' + tipoBloque(b) + (b.franja ? ' franja' : '') });
      if (b === hueco && noche) s.setAttribute('data-frente', frente(noche.frente));
      s.style.left = x + '%';
      s.style.width = 'calc(' + ancho + '% - 2px)';
      segmentos.push(s);
      leyenda.push((txt(b.texto) || tipoBloque(b)) + ' ' + (b.franja ? momento(a).toLowerCase() : rango(b.desde, b.hasta)));
      // Horas al pie: inicio y fin de los bloques largos con hora exacta.
      if (!b.franja && z - a >= 120) { marcas.push({ m: a }); marcas.push({ m: z }); }
    });

    // Se descartan las marcas que pisarían a otra (los extremos tienen prioridad).
    var puestas = [];
    marcas.forEach(function (k) {
      var p = pct(k.m);
      if (puestas.some(function (q) { return Math.abs(q.p - p) < 11; })) return;
      puestas.push({ p: p, t: k.t || Math.floor(k.m / 60) + (k.m % 60 ? ':' + dos(k.m % 60) : '') });
    });

    var escala = h('div', { class: 'barra-horas', 'aria-hidden': 'true' }, puestas.map(function (q) {
      var s = h('span', null, q.t);
      if (q.p >= 100) s.style.right = '0'; else s.style.left = q.p + '%';
      return s;
    }));
    poner('hoy-barra',
      h('div', { class: 'barra-dia', role: 'img', 'aria-label': 'Línea del día de 6 a 24 h' + (leyenda.length ? ': ' + leyenda.join(', ') : ', sin bloques con hora') }, segmentos),
      escala);
  }

  /* ───────── Pendiente de ti ───────── */

  /* Todo lo pendiente, en orden: los avisos del propio panel; detrás, lo atrasado de AppListas
     (lo importante primero) y, como un pendiente más, lo que falta por comprar; y luego el resto. */
  function pendientesDe(d) {
    var items = lista(d.pendientes).filter(esObj), falta = faltaCompra(), corte = 0;
    while (corte < items.length && items[corte].frente === 'sistema') corte++;
    var atrasadas = (tareasVivas(d) || []).filter(function (t) { return t.atrasada; })
      .sort(function (a, b) { return (b.importante ? 1 : 0) - (a.importante ? 1 : 0) || a.cuando - b.cuando; })
      .map(function (t) { return { frente: t.frente, texto: textoTarea(t), tarea: t }; });
    var ir = falta && falta.nombres.length ? [{ frente: 'diaADia', etiqueta: 'Compra', texto: textoCompra(falta), compra: true }] : [];
    return items.slice(0, corte).concat(atrasadas, ir, items.slice(corte));
  }

  var pendTodo = false;   // en el resumen, ¿se han pedido ver todos los pendientes?

  /* Pinta unos pendientes en la tarjeta `prefijo`: su contador es «prefijo-n» y su lista «prefijo-lista».
     Con `tope`, solo los primeros (van por orden de urgencia) y un botón «prefijo-mas» para ver todos. */
  function ponerPendientes(prefijo, items, tope) {
    var cuenta = items.filter(function (p) { return !(p.tarea && p.tarea.hecha); }).length;
    var n = poner(prefijo + '-n', String(cuenta), oculto(plural(cuenta, ' pendiente', ' pendientes')));
    if (n) n.hidden = !cuenta;
    var sobran = !!tope && items.length > tope, mas = porId(prefijo + '-mas');
    if (mas) {
      // El botón se vuelve a crear: si tenía el foco, lo recupera.
      var conFoco = mas.contains(document.activeElement);
      var b = sobran ? boton(pendTodo ? 'Ver menos' : 'Ver ' + (items.length - tope) + ' más', 'enlace', function () {
        pendTodo = !pendTodo;
        if (pintado) pintarPendientes(pintado);
      }) : null;
      if (b) b.setAttribute('aria-expanded', pendTodo ? 'true' : 'false');
      poner(prefijo + '-mas', b);
      mas.hidden = !sobran;
      if (b && conFoco) b.focus();
    }
    var vistos = sobran && !pendTodo ? items.slice(0, tope) : items;
    poner(prefijo + '-lista', vistos.length ? vistos.map(function (p) {
      var etq = txt(p.etiqueta) || (tiene(FRENTES, p.frente) ? FRENTES[p.frente] : '');
      var texto = recorte(txt(p.texto) || '—', 'pend-texto'), t = p.tarea;
      return h('li', { 'data-frente': frente(p.frente), class: t && t.hecha ? 'hecha' : null },
        etq ? h('span', { class: 'etq', title: etq }, h('span', null, etq)) : null,
        // Lo que falta por comprar lleva a su pantalla, donde está la lista.
        p.compra ? h('a', { class: 'pend-enlace', href: '#diaadia' }, texto)
          // De una tarea atrasada se dice debajo cuándo tocaba.
          : t ? h('span', { class: 'pend-tarea' }, texto, h('span', { class: 'pend-cuando' }, 'Tocaba ' + cuandoCompra(t.cuando))) : texto,
        t ? casillaTarea(t) : null);
    }) : h('li', { class: 'vacio' }, 'Nada pendiente'));
  }

  /* En el resumen, los más urgentes (y todos si se piden). En la pantalla de cada frente, lo suyo;
     sin nada suyo, la tarjeta no sale. */
  function pintarPendientes(d) {
    var items = pendientesDe(d);
    ponerPendientes('pend', items, PEND_RESUMEN);
    DE_FRENTE.forEach(function (p) {
      // La compra no se repite en su propia pantalla: allí está la lista entera.
      var suyos = items.filter(function (x) { return x.frente === p.frente && !x.compra; });
      var tarjeta = porId('pend-' + p.id);
      if (tarjeta) tarjeta.hidden = !suyos.length;
      ponerPendientes('pend-' + p.id, suyos);
    });
    ajustarFrentes();
  }

  /* Una pantalla de frente sin listas al lado: su tarjeta se queda sola y se compone distinto. */
  function ajustarFrentes() {
    DE_FRENTE.forEach(function (p) {
      var caja = porId('p-' + p.id), a = porId('pend-' + p.id), b = porId('viene-' + p.id);
      if (caja) caja.classList.toggle('sola', !!(a && a.hidden && b && b.hidden));
    });
  }

  /* ───────── Fichas del resumen: un número por frente ───────── */

  function ficha(clave, numero, unidad, rotulo) {
    poner('ficha-' + clave + '-num', numero, unidad ? h('small', null, ' ' + unidad) : null);
    poner('ficha-' + clave + '-rot', rotulo);
  }

  function pintarFichas(d) {
    var fr = obj(d.frentes);

    var uni = obj(fr.universidad), dias = num(obj(uni.principal).diasSinTocar);
    if (uni.conectado === true && dias !== null) ficha('universidad', String(dias), plural(dias, 'día', 'días'), 'sin tocar');
    else ficha('universidad', '—', '', uni.conectado === true ? 'sin datos' : 'sin conectar');

    var dep = obj(fr.deporte), sem = obj(dep.semana), fz = obj(sem.fuerza), ca = obj(sem.carreras);
    var hechas = (num(fz.hechas) || 0) + (num(ca.hechas) || 0);
    var objetivo = (num(fz.objetivo) || 0) + (num(ca.objetivo) || 0);
    if (dep.conectado === true) ficha('deporte', String(hechas), objetivo ? 'de ' + objetivo : '', 'sesiones');
    else ficha('deporte', '—', '', 'sin conectar');

    var pro = obj(fr.proyectos), nPro = lista(pro.items).length;
    if (pro.conectado === true) ficha('proyectos', String(nPro), '', plural(nPro, 'proyecto', 'proyectos'));
    else ficha('proyectos', '—', '', 'sin conectar');

    var dd = obj(fr.diaADia), falta = faltaCompra();
    if (falta) ficha('diaadia', String(falta.nombres.length), '', 'por comprar');
    else if (dd.conectado === true) ficha('diaadia', String(lista(dd.items).length), '', 'en listas');
    else ficha('diaadia', '—', '', 'sin conectar');
  }

  /* ───────── Semana ───────── */

  function franja(x) {
    if (!esObj(x)) return null;
    var tipo = tiene(TIPOS, x.tipo) ? x.tipo : 'otro';
    var c = {
      tipo: tipo,
      texto: txt(x.texto) || (tipo === 'libre' ? 'libre' : '—'),
      detalle: txt(x.detalle),
      horas: rango(x.desde, x.hasta), horasCortas: rangoCorto(x.desde, x.hasta),
      hecho: x.hecho, previsto: x.previsto === true, sinDato: x.sinDato === true,
      // Franjas que se pueden repartir a mano, y las que ha rellenado la regla.
      hueco: x.hueco === true || tipo === 'libre', regla: x.regla === true
    };
    c.clave = [c.tipo, c.texto, c.detalle, c.horas].join('|');
    return c;
  }

  /* Estado de una franja. «hecho: false» solo cuenta como «no hecho» en días ya pasados. */
  function estadoDe(c, pasado) {
    if (c.tipo === 'libre') return 'libre';
    if (c.elegido) return 'elegido';
    if (c.hecho === true) return 'hecho';
    if (c.sinDato) return 'sin-dato';
    if (c.previsto) return 'previsto';
    if (c.hecho === false && pasado) return 'no-hecho';
    // Lo que la regla propone para una noche que todavía no es la de hoy.
    if (c.regla && !c.deHoy) return 'regla';
    return 'normal';
  }

  /* Una celda de la semana (sirve para la rejilla de PC y para la lista del móvil).
     Con `alTocar`, la celda es un botón: un hueco que se puede cambiar. */
  function celda(c, cuando, nombreFranja, pasado, extra, estrecha, alTocar) {
    var estado = estadoDe(c, pasado), dicho = ESTADOS[estado];
    var segundo = c.detalle || c.horas;
    var titulo = mayus(cuando) + ' · ' + nombreFranja.toLowerCase() + ': ' + c.texto +
      (segundo ? ' · ' + segundo : '') + (dicho ? ' (' + dicho + ')' : '');
    var nodo = h(alTocar ? 'button' : 'div', {
      type: alTocar ? 'button' : null,
      class: 'celda t-' + c.tipo + ' e-' + estado + (pasado ? ' pasada' : '') + (extra ? ' ' + extra : '') + (alTocar ? ' tocable' : ''),
      title: titulo + (alTocar ? ' · toca para cambiarlo' : '')
    },
      oculto(mayus(cuando) + ', ' + nombreFranja.toLowerCase() + ': '),
      h('span', { class: 'c-texto' },
        estado === 'hecho' ? icono('check', 11) : null,
        estado === 'no-hecho' ? h('span', { class: 'c-marca', 'aria-hidden': 'true' }, '×') : null,
        estado === 'libre' && alTocar ? h('span', { class: 'c-mas', 'aria-hidden': 'true' }, '+') : null,
        h('span', null, c.texto),
        estado === 'sin-dato' ? h('span', { class: 'c-marca', 'aria-hidden': 'true' }, '?') : null),
      segundo ? h('span', { class: 'c-detalle' }, !c.detalle && estrecha ? c.horasCortas : segundo) : null,
      dicho ? oculto(', ' + dicho) : null,
      alTocar ? oculto('. Cambiar') : null);
    if (alTocar) nodo.addEventListener('click', alTocar);
    return nodo;
  }

  /* La franja tal como se enseña: si es un hueco suyo y ha puesto algo, eso; si no, lo que traen los datos. */
  function conLoElegido(dia, fr, huecos) {
    var c = dia[fr], a = dia.iso ? huecos[dia.iso + '/' + fr] : null;
    // Una noche ya pasada no viene en los datos, pero lo que se planeó para ella sí se enseña.
    var suyo = c ? c.hueco : fr === 'noche' && dia.pasado;
    if (!a || !suyo) return c;
    var libre = a.frente === 'libre';
    return {
      tipo: libre ? 'libre' : a.frente, texto: libre ? 'libre' : a.titulo,
      detalle: c && c.deHoy ? c.detalle : '', horas: '', horasCortas: '', clave: '',
      hueco: true, regla: false, elegido: true, deHoy: !!(c && c.deHoy), base: c
    };
  }

  /* Los días de una semana listos para pintar, con lo puesto a mano ya en su sitio. */
  function diasDe(crudos, hoy, huecos) {
    return lista(crudos).filter(esObj).slice(0, 7).map(function (x, i) {
      var f = fecha(x.fecha);
      var dia = {
        f: f, iso: f ? txt(x.fecha).slice(0, 10) : '',
        letra: f ? LETRAS[f.dds] : LETRAS[i],
        numero: f ? String(f.d) : '',
        nombre: f ? DIAS[f.dds] + ' ' + f.d : 'día ' + (i + 1),
        hoy: !!(f && hoy && f.n === hoy.n),
        pasado: !!(f && hoy && f.n < hoy.n),
        finde: !!f && f.dds >= 5,
        manana: franja(x.manana), jornada: franja(x.jornada), tarde: franja(x.tarde), noche: franja(x.noche)
      };
      if (dia.noche && dia.hoy) dia.noche.deHoy = true;
      ['manana', 'tarde', 'noche'].forEach(function (fr) { dia[fr] = conLoElegido(dia, fr, huecos); });
      return dia;
    });
  }

  /* Agrupa días consecutivos con la misma jornada: «L–J 8:00–17:00 · V 7:00–15:00». */
  function tramos(dias, distintivo) {
    var out = [], i = 0;
    function clave(dia) { return dia.jornada.clave + (distintivo ? '|' + distintivo(dia) : ''); }
    while (i < dias.length) {
      if (!dias[i].jornada) { i++; continue; }
      var k = i + 1;
      while (k < dias.length && dias[k].jornada && clave(dias[k]) === clave(dias[i])) k++;
      out.push({ de: i, a: k - 1, jornada: dias[i].jornada });
      i = k;
    }
    return out;
  }

  function colocar(nodo, col, fila, ancho, alto) {
    nodo.style.gridColumn = col + ' / span ' + (ancho || 1);
    nodo.style.gridRow = fila + ' / span ' + (alto || 1);
    return nodo;
  }

  /* Pinta una semana en su rejilla (tableta y PC) y en su lista (móvil). Con `usable`,
     los huecos de hoy en adelante son botones que abren el selector. */
  function dibujarSemana(dias, rej, lst, usable) {
    function pieza(dia, fr, rotulo, extra) {
      var c = dia[fr], toca = usable && !dia.pasado && c.hueco ? function () { abrirSelector(dia.iso, fr); } : null;
      var n = celda(c, dia.nombre, rotulo, dia.pasado, extra, false, toca);
      if (toca) n.setAttribute('data-hueco', dia.iso + '/' + fr);
      return n;
    }
    rej.textContent = '';
    lst.textContent = '';

    /* Rejilla (tableta y PC): columna 1 = rótulos; filas = cabecera + 4 franjas. */
    rej.style.setProperty('--dias', dias.length);
    dias.forEach(function (dia, i) {
      if (dia.hoy) anadir(rej, colocar(h('div', { class: 'sem-banda', 'aria-hidden': 'true' }), i + 2, 1, 1, 5));
    });
    dias.forEach(function (dia, i) {
      anadir(rej, colocar(h('div', {
        class: 'sem-dia' + (dia.hoy ? ' es-hoy' : '') + (dia.pasado ? ' pasado' : '') + (dia.finde ? ' finde' : ''),
        title: mayus(dia.nombre) + (dia.hoy ? ' (hoy)' : ''), 'aria-hidden': 'true'
      }, h('strong', null, dia.letra), dia.numero), i + 2, 1));
    });
    FRANJAS.forEach(function (fr, r) {
      anadir(rej, colocar(h('div', { class: 'sem-franja f-' + fr[0], 'aria-hidden': 'true' }, fr[1]), 1, r + 2));
    });
    dias.forEach(function (dia, i) {
      var col = i + 2, m = dia.manana, t = dia.tarde;
      if (!dia.jornada && m && t) {
        // Día sin jornada (fin de semana, festivo): mañana y tarde se reparten la columna. Si las
        // dos están libres y no se pueden tocar, un solo hueco de arriba abajo.
        var seTocan = usable && !dia.pasado;
        if (m.tipo === 'libre' && t.tipo === 'libre' && !seTocan) {
          anadir(rej, colocar(celda(m, dia.nombre, 'Mañana y tarde', dia.pasado), col, 2, 1, 3));
        } else {
          anadir(rej, colocar(h('div', { class: 'sem-doble' },
            pieza(dia, 'manana', 'Mañana'), pieza(dia, 'tarde', 'Tarde')), col, 2, 1, 3));
        }
      } else {
        if (m) anadir(rej, colocar(pieza(dia, 'manana', 'Mañana'), col, 2));
        if (t) anadir(rej, colocar(pieza(dia, 'tarde', 'Tarde'), col, 4));
      }
      if (dia.noche) anadir(rej, colocar(pieza(dia, 'noche', 'Noche', 'c-noche' + (dia.hoy ? ' es-hoy' : '')), col, 5));
    });
    // Jornada: los días seguidos con el mismo horario se funden en una sola pieza;
    // si no hay nada por la mañana, la jornada ocupa también esa fila.
    tramos(dias, function (dia) { return dia.manana ? 'm' : '-'; }).forEach(function (t) {
      var sube = !dias[t.de].manana, n = t.a - t.de + 1;
      var cuando = n > 1 ? dias[t.de].nombre + ' a ' + dias[t.a].nombre : dias[t.de].nombre;
      anadir(rej, colocar(celda(t.jornada, cuando, 'Jornada', dias[t.a].pasado, n > 1 ? 'c-ancha' : '', n === 1),
        t.de + 2, sube ? 2 : 3, n, sube ? 2 : 1));
    });

    /* Lista compacta (móvil): día → mañana / tarde / noche. */
    anadir(lst, h('li', { class: 'sem-cab', 'aria-hidden': 'true' },
      h('span'), h('span', null, 'Mañana'), h('span', null, 'Tarde'), h('span', null, 'Noche')));
    dias.forEach(function (dia) {
      anadir(lst, h('li', { class: 'sem-fila' + (dia.hoy ? ' es-hoy' : '') + (dia.pasado ? ' pasado' : '') },
        h('span', { class: 'sem-etq', 'aria-hidden': 'true' }, h('strong', null, dia.letra), ' ' + dia.numero),
        [['manana', 'Mañana'], ['tarde', 'Tarde'], ['noche', 'Noche']].map(function (fr) {
          return dia[fr[0]]
            ? pieza(dia, fr[0], fr[1], fr[0] === 'noche' ? 'c-noche' : '')
            : h('span', { class: 'celda vacia', 'aria-hidden': 'true' }, '—');
        })));
    });
  }

  var sigAbierta = null;   // si en esta visita se ha abierto o cerrado «Semana que viene»

  /* La semana siguiente, plegada: abierta de entrada cuando a esta le queda poco (de viernes a domingo). */
  function pintarSiguiente(sig, hoy, usable) {
    var det = porId('sem-sig'), rej = porId('sem-rejilla-2'), lst = porId('sem-lista-2');
    if (!det || !rej || !lst) return;
    det.hidden = !sig.length;
    if (!sig.length) return;
    poner('sem-sig-rango', rangoFechas(sig[0].f, sig[sig.length - 1].f));
    dibujarSemana(sig, rej, lst, usable);
    var abierta = sigAbierta !== null ? sigAbierta : !!hoy && hoy.dds >= 4;
    if (det.open !== abierta) det.open = abierta;
    if (!det.getAttribute('data-oye')) {
      det.setAttribute('data-oye', '1');
      det.addEventListener('toggle', function () { sigAbierta = det.open; });
    }
  }

  /* Debajo de la semana: cómo se usa o, si algo va mal al guardar, qué pasa. */
  function pintarEstadoPlan(usable) {
    var p = porId('sem-estado');
    if (!p) return;
    var n = plan.cola.length, texto = '', mal = false;
    if (plan.activa && leer(CLAVE_VIVO)) {
      mal = plan.estado === 'version' || plan.estado === 'ilegible' || plan.estado === 'clave';
      if (plan.estado === 'version') texto = 'El plan usa un formato más nuevo que esta página: recárgala. Mientras, no se guarda nada.';
      else if (plan.estado === 'ilegible') texto = 'El fichero del plan no se entiende. No se guarda nada hasta que se arregle.';
      else if (plan.estado === 'clave') texto = 'GitHub no deja leer el plan con la clave de la compra.';
      else if (plan.estado === 'sinConexion') texto = 'Sin conexión' + (n ? ' · ' + n + plural(n, ' cambio', ' cambios') + ' del plan por subir' : ' · se ve el último plan guardado');
      else if (n) texto = 'Guardando…';
      else if (usable) texto = 'Toca un hueco para decidir qué haces en él.';
    }
    p.textContent = texto;
    p.hidden = !texto;
    p.classList.toggle('mal', mal);
  }

  function pintarSemana(d, hoy) {
    var sem = obj(d.semana), huecos = huecosPlan(), usable = planUsable();
    var dias = diasDe(sem.dias, hoy, huecos), sig = diasDe(sem.siguiente, hoy, huecos);

    var rej = porId('sem-rejilla'), lst = porId('sem-lista'), trabajo = poner('sem-trabajo');
    poner('sem-leyenda');
    poner('sem-rango', dias.length ? rangoFechas(dias[0].f, dias[dias.length - 1].f) : '');
    pintarSiguiente(dias.length ? sig : [], hoy, usable);
    pintarEstadoPlan(usable);
    if (!rej || !lst) return;
    if (!dias.length) {
      rej.textContent = '';
      lst.textContent = '';
      rej.hidden = true;
      if (trabajo) trabajo.hidden = true;
      anadir(lst, h('li', { class: 'vacio' }, 'Sin datos de la semana'));
      lst.classList.add('siempre');
      return;
    }
    rej.hidden = false;
    lst.classList.remove('siempre');
    dibujarSemana(dias, rej, lst, usable);

    // El trabajo, en móvil, como una línea al pie.
    var tr = tramos(dias);
    if (trabajo) {
      trabajo.hidden = !tr.length;
      if (tr.length) {
        var comun = tr.every(function (t) { return t.jornada.texto === tr[0].jornada.texto; });
        anadir(trabajo, [h('span', { class: 'muestra t-trabajo', 'aria-hidden': 'true' }),
          (comun ? tr[0].jornada.texto + ': ' : '') + tr.map(function (t) {
            var quien = t.de === t.a ? dias[t.de].letra : dias[t.de].letra + '–' + dias[t.a].letra;
            return [quien, comun ? '' : t.jornada.texto, t.jornada.horas].filter(Boolean).join(' ');
          }).join(' · ')]);
      }
    }

    // Leyenda: solo los colores y marcas que aparecen en lo que se ve.
    var tipos = {}, estados = {};
    dias.concat(sig).forEach(function (dia) {
      FRANJAS.forEach(function (fr) {
        var c = dia[fr[0]];
        if (!c) return;
        tipos[c.tipo] = true;
        estados[estadoDe(c, dia.pasado)] = true;
      });
    });
    var ley = [];
    Object.keys(TIPOS).forEach(function (t) {
      if (tipos[t]) ley.push(h('li', { class: 'ley-tipo' }, h('span', { class: 'muestra t-' + t, 'aria-hidden': 'true' }), TIPOS[t]));
    });
    if (estados.hecho) ley.push(h('li', null, h('span', { class: 'muestra e-hecho', 'aria-hidden': 'true' }, icono('check', 9)), 'hecho'));
    if (estados.previsto) ley.push(h('li', null, h('span', { class: 'muestra e-previsto', 'aria-hidden': 'true' }), 'previsto'));
    if (estados['sin-dato']) ley.push(h('li', null, h('span', { class: 'muestra e-sin-dato', 'aria-hidden': 'true' }, '?'), 'sin dato del reloj'));
    if (estados['no-hecho']) ley.push(h('li', null, h('span', { class: 'muestra e-no-hecho', 'aria-hidden': 'true' }, '×'), 'no hecho'));
    if (estados.regla) ley.push(h('li', null, h('span', { class: 'muestra e-regla', 'aria-hidden': 'true' }), 'lo propone el panel'));
    if (estados.elegido) ley.push(h('li', null, h('span', { class: 'muestra e-elegido', 'aria-hidden': 'true' }), 'elegido por ti'));
    poner('sem-leyenda', ley);
  }

  /* ───────── Lo que viene ───────── */

  /* Todo lo que tiene fecha y aún no ha llegado, por orden: lo que traen los motores y lo de AppListas. */
  function loQueViene(d, hoy) {
    var v = obj(d.loQueViene), conectado = v.conectado === true, deVerdad = hoyDeVerdad();
    var tareas = (tareasVivas(d) || []).filter(function (t) { return !t.atrasada; });
    var items = (conectado ? lista(v.items) : []).filter(esObj).map(function (x) {
      var f = fecha(x.fecha), en = num(x.enDias);
      if (en === null && f && hoy) en = f.n - hoy.n;
      return { f: f, en: en, texto: txt(x.texto) || '—', frente: frente(x.frente), cuando: 0 };
    }).concat(tareas.map(function (t) {
      return { f: t.dia, en: t.dia.n - deVerdad.n, texto: textoTarea(t), frente: t.frente, cuando: t.cuando, tarea: t };
    }));
    items.sort(function (a, b) { return (a.f ? a.f.n : Infinity) - (b.f ? b.f.n : Infinity) || a.cuando - b.cuando; });
    return { items: items, vacio: !conectado && !tareas.length, motivo: v.motivo, error: v.error };
  }

  /* El cuerpo de una tarjeta «Lo que viene». Con `tira`, la tira de 14 días delante; con `tope`,
     solo las primeras filas y un enlace al calendario para las demás. */
  function cuerpoViene(items, hoy, tira, tope) {
    var filas = tope ? items.slice(0, tope) : items, resto = items.length - filas.length;
    var hayCasillas = filas.some(function (it) { return it.tarea && it.tarea.marcable; });
    var piezas = [];
    if (hoy && tira) {
      // Tira de 14 días con un punto en los que tienen algo (se enseñe o no su fila aquí).
      var dias = [];
      for (var k = 0; k < 14; k++) {
        var f = deDias(hoy.n + k);
        var toca = items.filter(function (it) { return it.f && it.f.n === f.n && !(it.tarea && it.tarea.hecha); })[0];
        dias.push(h('li', { class: (k === 0 ? 'es-hoy' : '') + (f.dds >= 5 ? ' finde' : '') },
          h('span', { class: 'tira-letra' }, LETRAS[f.dds]),
          h('span', { class: 'tira-num' }, String(f.d)),
          h('span', { class: 'tira-punto' + (toca ? ' hay' : ''), 'data-frente': toca ? toca.frente : null })));
      }
      piezas.push(h('ul', { class: 'tira', 'aria-hidden': 'true' }, dias));
    }
    piezas.push(h('ul', { class: 'viene-lista' }, filas.length ? filas.map(function (it) {
      var t = it.tarea;
      return h('li', { 'data-frente': it.frente, class: t && t.hecha ? 'hecha' : null },
        // Dentro de las dos semanas de la tira, «vie 15»; más allá, «15 feb».
        // El año solo hace falta si queda casi un año: «13 ene» en diciembre no se confunde con nada.
        h('span', { class: 'viene-fecha' }, !it.f ? '—' : it.en === null || it.en <= 13 ? fDia(it.f)
          : it.en < 330 ? it.f.d + ' ' + MESES_ABR[it.f.m] : fCorta(it.f, hoy)),
        recorte(it.texto, 'viene-texto'),
        // De una tarea de hoy o de mañana importa la hora.
        h('span', { class: 'viene-en' }, enDias(it.en) + (t && it.en <= 1 ? ' ' + t.hora : '')),
        // Con casillas en la lista, las filas sin ella guardan su sitio: así todo queda alineado.
        hayCasillas ? (t && casillaTarea(t)) || h('span', { class: 'tarea-sitio' }) : null);
    }) : h('li', { class: 'vacio' }, 'Nada a la vista')));
    if (resto) piezas.push(h('p', { class: 'viene-mas' }, h('a', { href: '#calendario' }, 'Y ' + resto + ' más en el calendario')));
    return piezas;
  }

  /* En el resumen, lo más cercano. En el calendario, todo. En la pantalla de cada frente, lo suyo. */
  function pintarLoQueViene(d, hoy) {
    var q = loQueViene(d, hoy);
    [['viene', VIENE_RESUMEN], ['cal-viene', 0]].forEach(function (par) {
      var id = par[0];
      tenue(id + '-cuerpo', q.vacio);
      if (q.vacio) {
        poner(id + '-nota');
        poner(id + '-cuerpo', sinConectar(q.motivo, q.error));
        return;
      }
      poner(id + '-nota', par[1] ? (hoy ? '14 días' : '') : q.items.length + plural(q.items.length, ' fecha', ' fechas'));
      poner(id + '-cuerpo', cuerpoViene(q.items, hoy, true, par[1]));
    });
    DE_FRENTE.forEach(function (p) {
      var suyos = q.items.filter(function (it) { return it.frente === p.frente; });
      var tarjeta = porId('viene-' + p.id);
      if (tarjeta) tarjeta.hidden = !suyos.length;
      poner('viene-' + p.id + '-nota', suyos.length ? suyos.length + plural(suyos.length, ' fecha', ' fechas') : '');
      poner('viene-' + p.id + '-cuerpo', cuerpoViene(suyos, hoy, false, 0));
    });
    ajustarFrentes();
  }

  /* ───────── Frente: Universidad ───────── */

  /* Cuenta atrás de un examen, siempre en días exactos: es con lo que se planifica. */
  function faltan(n) {
    if (n === null) return null;
    if (n < 0) return h('span', { class: 'fila-dias pasado' }, 'pasado');
    var clase = 'fila-dias' + (n <= 21 ? ' cerca' : '');
    if (n === 0) return h('span', { class: clase }, 'hoy');
    if (n === 1) return h('span', { class: clase }, 'mañana');
    return h('span', { class: clase }, h('b', null, String(n)), ' días');
  }

  /* El bloque de lo principal: los días sin tocar y sus pasos (lo último hecho y lo siguiente). */
  function bloquePrincipal(p, hoy) {
    var dias = num(p.diasSinTocar), estado = txt(p.estado), act = fecha(p.actualizado);
    var pasos = [];
    if (estado) {
      pasos.push(h('li', { class: 'paso ya' }, icono('check', 15), recorte(estado, 'paso-texto'),
        act ? h('span', { class: 'paso-nota' }, fCorta(act, hoy)) : null));
    }
    lista(p.siguiente).map(txt).filter(Boolean).slice(0, 3).forEach(function (s, i) {
      pasos.push(h('li', { class: 'paso' + (i === 0 ? ' siguiente' : '') },
        h('span', { class: 'aro', 'aria-hidden': 'true' }),
        h('span', { class: 'paso-texto', title: s }, s),
        i === 0 ? h('span', { class: 'paso-nota' }, 'siguiente') : null));
    });
    if (!pasos.length) pasos.push(h('li', { class: 'vacio' }, 'Sin estado anotado'));
    return [
      h('div', { class: 'cifra' },
        h('span', { class: 'cifra-num' }, dias === null ? '—' : String(dias)),
        h('strong', null, plural(dias, 'día sin tocar', 'días sin tocar'))),
      h('ul', { class: 'pasos' }, pasos)];
  }

  function pintarUniversidad(d, hoy) {
    var u = obj(obj(d.frentes).universidad), conectado = u.conectado === true;
    tenue('universidad-cuerpo', !conectado);
    if (!conectado) {
      poner('universidad-nota');
      poner('universidad-cuerpo', sinConectar(u.motivo, u.error));
      return;
    }
    var p = obj(u.principal), nombre = txt(p.nombre);
    poner('universidad-nota', nombre ? h('span', { class: 'etq' }, nombre) : null);

    // Lo principal y cada asignatura llevan a su pantalla, donde está todo lo suyo.
    var cosas = {};
    cosasEstudio(d).forEach(function (c) { cosas[c.nombre] = c; });
    var cp = cosas[nombre];

    var asig = obj(u.asignaturas), filas;
    if (asig.conectado === true) {
      var its = lista(asig.items).filter(esObj);
      filas = h('ul', { class: 'filas' }, its.length ? its.map(function (x) {
        var f = fecha(x.fecha), en = num(x.enDias), estado = txt(x.estado);
        if (en === null && f && hoy) en = f.n - hoy.n;
        var cuando = [txt(x.tipo), f ? fDia(f) + ' ' + MESES_ABR[f.m] : txt(x.detalle), f ? txt(x.hora) : '']
          .filter(Boolean).join(' · ');
        var c = cosas[txt(x.nombre)], dentro = c ? resumenCosa(c) : '';
        var fila = [
          h('span', { class: 'fila-texto' },
            h('strong', null, txt(x.nombre) || txt(x.texto) || '—'),
            cuando ? h('span', { class: 'fila-cuando' }, cuando) : null,
            estado ? h('span', { class: 'fila-estado', title: estado }, estado) : null,
            dentro ? h('span', { class: 'fila-dentro' }, dentro) : null),
          faltan(en),
          c ? icono('flecha', 16) : null];
        return h('li', null, c ? h('a', { class: 'fila-enlace', href: '#estudio/' + c.clave }, fila) : fila);
      }) : h('li', { class: 'vacio' }, 'Sin fechas de asignaturas'));
    } else {
      filas = h('p', { class: 'fila-tenue' }, h('span', null, 'Asignaturas'),
        h('span', null, txt(asig.motivo) || txt(asig.error) || 'sin conectar'));
    }

    poner('universidad-cuerpo',
      h(cp ? 'a' : 'div', { class: 'uni-principal' + (cp ? ' uni-enlace' : ''), href: cp ? '#estudio/' + cp.clave : null },
        bloquePrincipal(p, hoy),
        cp ? h('span', { class: 'uni-mas' }, h('span', null, resumenCosa(cp) || 'Ver todo lo pendiente'), icono('flecha', 16)) : null),
      filas);
  }

  /* ───────── Estudio por dentro: una asignatura o lo principal ─────────
   *
   * Cada cosa de Estudio tiene su pantalla (#estudio/su-nombre) con todo lo suyo: cómo va,
   * su plan (una lista que se escribe aquí y se va marcando), sus incidencias de GitHub si
   * las lleva allí y sus tareas con fecha de AppListas.
   */

  var REPO_OK = /^[A-Za-z0-9-]{1,39}\/(?!\.{1,2}$)[A-Za-z0-9_.-]{1,100}$/;
  var det = { datos: null, hoy: null, actual: null };   // lo último pintado y la cosa que se está viendo por dentro

  /* «Física II» → «fisica-ii»: el nombre con el que va en la dirección y se guarda su plan. */
  function clavePlan(nombre) {
    return claveNombre(nombre).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  }

  /* Lo que tiene pantalla propia dentro de Estudio: lo principal y cada asignatura. */
  function cosasEstudio(d) {
    var uni = obj(obj(obj(d).frentes).universidad), out = [], vistas = {};
    if (uni.conectado !== true) return out;
    function una(x, principal) {
      x = obj(x);
      var nombre = txt(x.nombre), clave = clavePlan(nombre), repo = txt(x.issues);
      if (!clave || vistas[clave]) return;
      vistas[clave] = true;
      out.push({ clave: clave, nombre: nombre, principal: principal, x: x, repo: REPO_OK.test(repo) ? repo : '' });
    }
    una(uni.principal, true);
    if (obj(uni.asignaturas).conectado === true) lista(uni.asignaturas.items).forEach(function (a) { una(a, false); });
    return out;
  }

  /* Lo que hay dentro de una cosa, en una línea: sus incidencias abiertas y cómo va su plan. */
  function resumenCosa(c) {
    var trozos = [], r = c.repo && incid.activa ? incid.repos[c.repo] : null;
    if (r && r.items) {
      var ab = r.items.filter(function (i) { return i.abierta; }).length;
      trozos.push(ab + plural(ab, ' issue abierto', ' issues abiertos'));
    }
    var pl = cuentaPlan(c.clave);
    if (pl.total) trozos.push('Plan: ' + pl.hechas + ' de ' + pl.total);
    return trozos.join(' · ');
  }

  function barraProgreso(hechas, total, que) {
    var relleno = h('span');
    relleno.style.width = (total > 0 ? Math.round(hechas / total * 100) : 0) + '%';
    return h('div', { class: 'progreso', role: 'img', 'aria-label': hechas + ' de ' + total + ' ' + que }, relleno);
  }

  /* Qué caja se ve: la de la pantalla o, dentro de Estudio, la de la cosa pedida (si existe). */
  function verCajas() {
    var ver = pantalla === 'estudio' && det.actual ? 'estudio/*' : pantalla;
    var cajas = document.querySelectorAll('.pantalla');
    for (var i = 0; i < cajas.length; i++) cajas[i].hidden = cajas[i].getAttribute('data-pantalla') !== ver;
  }

  function pintarDetalle(d, hoy) {
    det.datos = d;
    det.hoy = hoy;
    var c = pantalla === 'estudio' && detalle ? cosasEstudio(d).filter(function (x) { return x.clave === detalle; })[0] : null;
    det.actual = c || null;
    verCajas();
    tituloPantalla();
    if (!c) return;

    var x = c.x, sin = num(x.diasSinTocar);
    poner('t-detalle', c.principal ? 'Cómo va' : 'Examen');
    poner('detalle-nota', sin === null ? '' : sin === 0 ? 'tocado hoy' : sin + plural(sin, ' día', ' días') + ' sin tocar');
    if (c.principal) {
      poner('detalle-cuerpo', h('div', { class: 'uni-principal' }, bloquePrincipal(x, hoy)));
    } else {
      var f = fecha(x.fecha), en = num(x.enDias), estado = txt(x.estado);
      if (en === null && f && hoy) en = f.n - hoy.n;
      var cuando = f ? [mayus(DIAS[f.dds]) + ' ' + f.d + ' de ' + MESES[f.m], txt(x.hora)].filter(Boolean).join(' · ') : '';
      var grande = en === null || en < 0 ? '—' : en === 0 ? 'Hoy' : en === 1 ? 'Mañana' : String(en);
      var rotulo = en === null ? (txt(x.detalle) || 'Sin fecha de examen') : en < 0 ? 'Examen ya hecho'
        : en <= 1 ? 'es el examen' : 'días para el examen';
      poner('detalle-cuerpo',
        h('div', { class: 'cifra' },
          h('span', { class: 'cifra-num' }, grande),
          h('span', { class: 'cifra-texto' }, h('strong', null, rotulo), cuando ? h('span', null, cuando) : null)),
        estado ? h('p', { class: 'det-estado' }, h('small', null, 'Según tus notas'), estado) : null);
    }
    pintarIssuesDe(c);
    pintarPlanDe(c);
    pintarTareasDe(c, d, hoy);
  }

  /* Sus tareas con fecha de AppListas: las que cuelgan de una carpeta que se llama como ella. */
  function pintarTareasDe(c, d, hoy) {
    var tarjeta = porId('det-tareas'), deVerdad = hoyDeVerdad(), nombre = claveNombre(c.nombre);
    var suyas = (tareasVivas(d) || []).filter(function (t) { return t.carpetas.indexOf(nombre) >= 0; })
      .map(function (t) { return { f: t.dia, en: t.dia.n - deVerdad.n, texto: textoTarea(t), frente: t.frente, cuando: t.cuando, tarea: t }; });
    if (tarjeta) tarjeta.hidden = !suyas.length;
    poner('det-tareas-nota', suyas.length ? 'de AppListas' : '');
    poner('det-tareas-cuerpo', cuerpoViene(suyas, hoy, false, 0));
  }

  /* ·· El plan ·· */

  function pintarPlanDe(c) {
    var items = est.activa ? planDe(c.clave) : [], cuenta = cuentaPlan(c.clave);
    poner('det-plan-nota', cuenta.total ? cuenta.hechas + ' de ' + cuenta.total : '');
    if (!est.activa) {
      poner('det-plan-cuerpo', h('p', { class: 'vacio' }, 'El plan se escribe y se guarda en la página alojada.'));
      return;
    }
    if (!leer(CLAVE_VIVO)) {
      poner('det-plan-cuerpo', h('p', { class: 'vacio' }, 'Para escribir tu plan aquí hace falta la clave de la compra. ',
        h('a', { href: '#diaadia' }, 'Ponla en Día a día'), '.'));
      return;
    }
    // Con el editor abierto no se rehace nada: se perdería lo que se está escribiendo.
    if (tiene(est.borradores, c.clave)) {
      var montado = porId('plan-editor');
      if (!montado || montado.getAttribute('data-plan') !== c.clave) montarEditor(c, items);
      return;
    }
    var mal = est.estado === 'version' || est.estado === 'ilegible' || est.estado === 'clave';
    var estado = est.estado === 'version' ? 'El plan lo ha guardado una versión más nueva del panel: recarga la página.'
      : est.estado === 'ilegible' ? 'El fichero del plan no se puede leer.'
      : est.estado === 'clave' ? 'GitHub no acepta la clave de la compra.'
      : est.cola.length ? (est.estado === 'sinConexion' ? 'Sin conexión · ' : '') + est.cola.length + plural(est.cola.length, ' cambio por subir', ' cambios por subir')
      : est.estado === 'sinConexion' ? 'Sin conexión' : '';
    poner('det-plan-cuerpo',
      cuenta.total ? barraProgreso(cuenta.hechas, cuenta.total, 'hechos') : null,
      items.length ? h('ul', { class: 'plan-lista' }, items.map(function (it) {
        if (it.titulo) return h('li', { class: 'plan-titulo' }, it.texto);
        var b = h('button', { type: 'button', class: 'compra-marca', 'data-plan-id': it.id, 'aria-pressed': it.hecho ? 'true' : 'false', disabled: mal },
          h('span', { class: 'compra-caja' }, icono('check', 14)),
          h('span', { class: 'compra-nombre' }, it.texto));
        b.addEventListener('click', function () {
          cambiarEstudio({ op: 'hecho', plan: c.clave, id: it.id, hecho: !it.hecho, cuando: sello(it.modificado) });
        });
        return h('li', null, b);
      })) : h('p', { class: 'vacio' }, 'Aún no hay plan. Escribe los temas o los pasos, uno por línea, y ve marcándolos.'),
      h('div', { class: 'plan-pie' },
        mal ? null : boton(items.length ? 'Editar el plan' : 'Escribir el plan', items.length ? 'enlace' : 'boton', function () {
          var base = planDe(c.clave);
          est.borradores[c.clave] = { texto: textoDelPlan(base), base: base };
          pintarPlanDe(c);
          var area = porId('plan-editor');
          if (area) area.focus();
        }),
        estado ? h('span', { class: 'plan-estado' + (mal ? ' mal' : ''), role: 'status' }, estado) : null));
  }

  /* El plan como texto, una línea por cosa: «# Bloque», «[x] hecha», «por hacer». */
  function textoDelPlan(items) {
    return items.map(function (it) { return (it.titulo ? '# ' : it.hecho ? '[x] ' : '') + it.texto; }).join('\n');
  }

  /* Del texto del editor a las líneas del plan. Una línea que ya estaba conserva su identidad. */
  function lineasDelPlan(texto, items) {
    var libres = items.slice(), out = [];
    String(texto).split(/\r?\n/).forEach(function (cruda) {
      var s = cruda.trim().replace(/^[-*•]\s+/, '');   // admite listas pegadas de otro sitio
      var titulo = /^#+\s*/.test(s);
      if (titulo) s = s.replace(/^#+\s*/, '');
      var marca = /^\[([ xX]?)\]\s*/.exec(s), hecho = false;
      if (marca) { hecho = /x/i.test(marca[1]); s = s.slice(marca[0].length); }
      s = s.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXTO_PLAN);
      if (!s || out.length >= MAX_LINEAS_PLAN) return;
      var k = -1;
      for (var i = 0; i < libres.length && k < 0; i++) if (libres[i].texto === s && libres[i].titulo === titulo) k = i;
      var vieja = k >= 0 ? libres.splice(k, 1)[0] : null;
      var l = { id: vieja ? vieja.id : nuevoId(), texto: s, titulo: titulo };
      if (!titulo && (!vieja || vieja.hecho !== hecho)) l.hecho = hecho;
      out.push(l);
    });
    return out;
  }

  /* El editor: todo el plan en un cuadro de texto, para escribirlo, ordenarlo y corregirlo de una vez. */
  function montarEditor(c, items) {
    var area = h('textarea', { id: 'plan-editor', class: 'plan-area', 'data-plan': c.clave, rows: String(Math.max(8, Math.min(22, items.length + 4))),
      'aria-label': 'Plan de ' + c.nombre, 'aria-describedby': 'plan-ayuda', autocapitalize: 'sentences' });
    var borrador = est.borradores[c.clave];
    area.value = borrador.texto;
    area.addEventListener('input', function () { borrador.texto = area.value; });
    function cerrar() {
      delete est.borradores[c.clave];
      pintarPlanDe(c);
      var b = document.querySelector('#det-plan-cuerpo .plan-pie button');
      if (b) b.focus();
    }
    poner('det-plan-cuerpo',
      area,
      h('p', { class: 'plan-ayuda', id: 'plan-ayuda' }, 'Una línea por tema o paso, en el orden en que los quieres seguir. ',
        'Empieza la línea con # para poner el título de un bloque.'),
      h('div', { class: 'plan-pie' },
        boton('Guardar', 'boton', function () {
          // Se compara con lo que había al abrir el editor, no con lo de ahora: lo que otro aparato
          // haya añadido o marcado entretanto no estaba a la vista y no se toca.
          cambiarEstudio({ op: 'plan', plan: c.clave, cuando: new Date().toISOString(),
            lineas: lineasDelPlan(area.value, borrador.base), vistos: borrador.base.map(function (it) { return it.id; }) });
          cerrar();
        }),
        boton('Cancelar', 'enlace', cerrar)));
  }

  /* ·· Las incidencias ·· */

  function filaIssue(i) {
    var dentro = [
      i.abierta ? h('span', { class: 'issue-aro', 'aria-hidden': 'true' }) : icono('check', 16),
      h('span', { class: 'issue-n' }, '#' + i.n),
      h('span', { class: 'issue-cuerpo' },
        h('span', { class: 'issue-titulo' }, i.titulo, oculto(i.abierta ? ' (abierto)' : ' (cerrado)')),
        i.abierta && i.etiquetas.length ? h('span', { class: 'issue-etqs' }, i.etiquetas.slice(0, 5).map(function (e) {
          return h('span', { class: 'issue-etq' }, e);
        })) : null)];
    var clase = 'issue' + (i.abierta ? '' : ' cerrada');
    // Tocar la fila abre la incidencia en GitHub, en otra pestaña.
    return h('li', null, /^https:\/\/github\.com\//.test(i.url)
      ? h('a', { class: clase, href: i.url, target: '_blank', rel: 'noopener noreferrer' }, dentro)
      : h('span', { class: clase }, dentro));
  }

  function pintarIssuesDe(c) {
    var tarjeta = porId('det-issues');
    if (tarjeta) tarjeta.hidden = !c.repo;
    if (!c.repo) return;
    if (!incid.activa) {
      poner('det-issues-nota');
      poner('det-issues-cuerpo', h('p', { class: 'vacio' }, 'Los issues se leen de GitHub: solo se ven en la página alojada.'));
      return;
    }
    var r = repoIssues(c.repo), items = (r.items || []).filter(esObj);
    if (!r.items) {
      poner('det-issues-nota');
      poner('det-issues-cuerpo', r.estado === 'clave'
        ? h('div', { class: 'sin-conectar' }, h('strong', null, 'Sin conectar'),
          h('span', null, 'La clave de solo lectura de este panel no llega al repositorio de los issues.'),
          h('small', null, 'En GitHub, añade ese repositorio a la clave con permiso de lectura de «Issues».'))
        : h('p', { class: 'vacio' }, r.estado === 'sinConexion' ? 'No se han podido leer los issues: sin conexión con GitHub.' : 'Leyendo los issues…'));
      return;
    }
    var abiertas = items.filter(function (i) { return i.abierta; }).length, total = items.length;
    poner('det-issues-nota', total ? abiertas + plural(abiertas, ' abierto', ' abiertos') + ' de ' + total : '');

    // Por hitos, en su orden; lo que no tiene hito, al final.
    var grupos = [], porClave = {};
    items.forEach(function (i) {
      var k = i.hito ? 'h' + i.hitoN + ':' + i.hito : '';
      if (!porClave[k]) grupos.push(porClave[k] = { k: k, nombre: i.hito || 'Sin hito', n: i.hito ? num(i.hitoN) : null, items: [] });
      porClave[k].items.push(i);
    });
    grupos.sort(function (a, b) {
      return (a.n === null ? 1 : 0) - (b.n === null ? 1 : 0) || a.nombre.localeCompare(b.nombre, 'es', { numeric: true }) || a.n - b.n;
    });
    var soloUno = grupos.length === 1 && !grupos[0].k;

    var viejo = r.estado !== 'alDia' && r.estado !== 'cargando';
    poner('det-issues-cuerpo',
      viejo ? aviso((r.estado === 'clave' ? 'La clave ya no llega al repositorio' : 'Sin conexión con GitHub') + ' · lista ' + haceRato(r.cuando)) : null,
      total ? barraProgreso(total - abiertas, total, 'cerrados') : h('p', { class: 'vacio' }, 'Este repositorio no tiene issues.'),
      grupos.map(function (g) {
        var ab = g.items.filter(function (i) { return i.abierta; }), ce = g.items.filter(function (i) { return !i.abierta; });
        var plegado = null;
        if (ce.length) {
          plegado = h('details', { class: 'compra-hechos', open: incid.abiertos[c.repo + '|' + g.k] === true },
            h('summary', null, ab.length ? ce.length + plural(ce.length, ' cerrado', ' cerrados') : 'Todo cerrado · ' + ce.length),
            h('ul', { class: 'issues' }, ce.map(filaIssue)));
          plegado.addEventListener('toggle', function () { incid.abiertos[c.repo + '|' + g.k] = plegado.open; });
        }
        return h('section', { class: 'hito' + (ab.length ? '' : ' hecho') },
          soloUno ? null : h('h3', { class: 'hito-cab' }, h('span', null, g.nombre), h('small', null, ce.length + ' de ' + g.items.length)),
          ab.length ? h('ul', { class: 'issues' }, ab.map(filaIssue)) : null,
          plegado);
      }));
  }

  /* «hace 5 min», «de las 18:40», «del 12 ene» */
  function haceRato(t) {
    var min = Math.round((Date.now() - t) / 60000), f = new Date(t);
    if (!t) return 'guardada';
    if (min < 60) return 'de hace ' + Math.max(1, min) + ' min';
    return min < 20 * 60 ? 'de las ' + dos(f.getHours()) + ':' + dos(f.getMinutes()) : 'del ' + f.getDate() + ' ' + MESES_ABR[f.getMonth()];
  }

  /* ───────── Frente: Deporte ───────── */

  function anillo(nombre, x, extra) {
    x = obj(x);
    var hechas = num(x.hechas), objetivo = num(x.objetivo);
    var parte = hechas !== null && objetivo > 0 ? Math.max(0, Math.min(1, hechas / objetivo)) : 0;   // nunca más del 100 %
    var largo = 2 * Math.PI * 24;
    var dibujo = svg('svg', { class: 'anillo-svg', viewBox: '0 0 60 60', 'aria-hidden': 'true' },
      svg('circle', { class: 'anillo-fondo', cx: 30, cy: 30, r: 24 }),
      parte > 0 ? svg('circle', {
        class: 'anillo-arco', cx: 30, cy: 30, r: 24, transform: 'rotate(-90 30 30)',
        'stroke-dasharray': (parte * largo).toFixed(1) + ' ' + largo.toFixed(1)
      }) : null);
    return h('div', { class: 'anillo' }, dibujo,
      h('span', { class: 'anillo-txt' },
        h('span', { class: 'anillo-num' }, hechas === null ? '—' : String(hechas),
          objetivo !== null ? h('small', null, ' de ' + objetivo) : null),
        h('span', { class: 'anillo-rot' }, nombre + (extra ? ' · ' + extra : ''))));
  }

  /* Un mini-indicador de «Cómo estoy». Si el dato tiene más de 2 días, va atenuado con su fecha. */
  function indicador(nombre, valor, pie, cuando, hoy) {
    var f = fecha(cuando), viejo = !!(f && hoy && hoy.n - f.n > 2);
    var hay = valor !== null;
    return h('li', { class: 'estoy' + (viejo ? ' viejo' : '') + (hay ? '' : ' nulo'), title: f && hay ? nombre + ' · dato del ' + fCorta(f, hoy) : null },
      h('span', { class: 'estoy-num' }, hay ? valor : '—'),
      h('span', { class: 'estoy-nom' }, nombre),
      h('span', { class: 'estoy-pie' }, !hay ? 'sin dato' : viejo ? fCorta(f, hoy) : (pie || '\u00a0')));
  }

  function pintarDeporte(d, hoy) {
    var dep = obj(obj(d.frentes).deporte), conectado = dep.conectado === true;
    var fuente = txt(dep.fuente) || 'Garmin';
    tenue('deporte-cuerpo', !conectado);
    if (!conectado) {
      poner('deporte-nota');
      poner('deporte-cuerpo', sinConectar(dep.motivo, dep.error));
      return;
    }
    var piezas = [];

    // Datos atrasados: aviso bien visible.
    var sinDatos = num(dep.diasSinDatos), ultimo = fecha(dep.ultimoDato);
    var atrasado = sinDatos !== null && sinDatos > 2;
    if (atrasado) {
      piezas.push(aviso(['Último dato de ' + fuente + ': ', h('strong', null, 'hace ' + sinDatos + ' días'),
        ultimo ? ' (' + fCorta(ultimo, hoy) + ')' : null]));
    }
    poner('deporte-nota', !atrasado && sinDatos !== null
      ? 'datos de ' + ['hoy', 'ayer', 'anteayer'][Math.max(0, Math.min(2, Math.round(sinDatos)))] : '');

    // Carrera apuntada: cuenta atrás, o bloque tenue si no hay.
    var c = dep.carrera;
    if (esObj(c)) {
      var semanas = num(c.semanas), fc = fecha(c.fecha), faltan = fc && hoy ? fc.n - hoy.n : null;
      var cifra = semanas !== null && semanas >= 1 ? ['≈' + dec(semanas), h('small', null, ' sem')]
        : faltan !== null && faltan >= 0 ? [String(faltan), h('small', null, plural(faltan, ' día', ' días'))] : '—';
      piezas.push(h('div', { class: 'carrera' },
        h('span', { class: 'carrera-num' }, cifra),
        h('span', { class: 'carrera-txt' }, h('strong', null, txt(c.nombre) || 'Carrera'),
          fc ? h('span', null, fDia(fc) + ' ' + MESES_ABR[fc.m] + (hoy && hoy.a !== fc.a ? ' ' + fc.a : '')) : null)));
    } else {
      piezas.push(h('p', { class: 'carrera vacia' }, 'Sin carrera apuntada'));
    }

    // Esta semana: dos anillos.
    var sem = obj(dep.semana), km = num(obj(sem.carreras).km);
    piezas.push(h('div', { class: 'dep-bloque' },
      h('div', { class: 'dep-rot' }, h('span', null, 'Esta semana'),
        sem.objetivoProvisional === true ? h('span', { class: 'pastilla' }, 'objetivo provisional') : null),
      h('div', { class: 'anillos' },
        anillo('fuerza', sem.fuerza),
        anillo('carreras', sem.carreras, km !== null ? dec(km) + ' km' : ''))));

    // Cómo estoy: cuatro mini-indicadores.
    var ce = obj(dep.comoEstoy), su = obj(ce.sueno), pu = obj(ce.pulsoReposo), vf = obj(ce.vfc), bb = obj(ce.bodyBattery);
    var horas = num(su.mediaHoras), sueno = null;
    if (horas !== null) {
      var minutos = Math.round(horas * 60 / 5) * 5;   // 7,3 h → «7 h 20»
      sueno = [String(Math.floor(minutos / 60)), h('small', null, ' h '), dos(minutos % 60)];
    }
    var noches = num(su.noches);
    piezas.push(h('div', { class: 'dep-bloque sep' },
      h('div', { class: 'dep-rot' }, h('span', null, 'Cómo estoy'), h('span', { class: 'pastilla' }, fuente)),
      h('ul', { class: 'estoy-lista' },
        indicador('Sueño', sueno, noches !== null ? 'media ' + noches + plural(noches, ' noche', ' noches') : 'media', su.hasta, hoy),
        indicador('Pulso', num(pu.valor) === null ? null : [String(pu.valor), h('small', null, ' ppm')], 'en reposo', pu.fecha, hoy),
        indicador('VFC', num(vf.valor) === null ? null : [String(vf.valor), h('small', null, ' ms')], txt(vf.estado), vf.fecha, hoy),
        indicador('Body Battery', num(bb.valor) === null ? null : String(bb.valor), 'de 100', bb.fecha, hoy))));

    // Últimas semanas: barras de km y, debajo, sesiones de fuerza.
    var semanas8 = lista(dep.ultimasSemanas).filter(esObj).slice(-8);
    if (semanas8.length) {
      var maximo = Math.max.apply(null, semanas8.map(function (w) { return num(w.km) || 0; }));
      var lunes = fecha(sem.lunes);
      var rej = h('div', { class: 'semanas' });
      rej.style.setProperty('--n', semanas8.length);
      anadir(rej, h('span', { class: 'sw-rot', 'aria-hidden': 'true' }, 'km'));
      semanas8.forEach(function (w) {
        var k = num(w.km) || 0, fz = num(w.fuerza), ca = num(w.carreras), f = fecha(w.lunes);
        var barra = h('span', { class: 'sw-barra' + (k > 0 ? '' : ' cero') });
        if (k > 0 && maximo > 0) barra.style.height = Math.max(10, k / maximo * 100) + '%';
        var dicho = (f ? 'Semana del ' + fCorta(f, hoy) : 'Semana') + ': ' + dec(k) + ' km' +
          (ca !== null ? ' en ' + ca + plural(ca, ' carrera', ' carreras') : '') +
          (fz !== null ? ' · ' + fz + plural(fz, ' sesión', ' sesiones') + ' de fuerza' : '');
        anadir(rej, h('span', { class: 'sw-col' + (f && lunes && f.n === lunes.n ? ' actual' : ''), title: dicho }, barra, oculto(dicho + '. ')));
      });
      anadir(rej, h('span', { class: 'sw-rot', 'aria-hidden': 'true' }, 'fuerza'));
      semanas8.forEach(function (w) {
        var fz = num(w.fuerza);
        anadir(rej, h('span', { class: 'sw-fz' + (fz ? '' : ' cero'), 'aria-hidden': 'true' }, fz === null ? '—' : String(fz)));
      });
      piezas.push(h('div', { class: 'dep-bloque sep' },
        h('div', { class: 'dep-rot' },
          h('span', null, plural(semanas8.length, 'Última semana', 'Últimas ' + semanas8.length + ' semanas')),
          maximo > 0 ? h('span', { class: 'dep-rot-nota' }, 'máx. ' + dec(maximo) + ' km') : null),
        rej));
    }

    lista(dep.avisos).map(txt).filter(Boolean).forEach(function (a) { piezas.push(aviso(a)); });

    var hito = obj(dep.ultimoHito);
    if (txt(hito.texto) || txt(hito.marca)) {
      var fh = fecha(hito.fecha);
      piezas.push(h('p', { class: 'hito sep' },
        h('span', { class: 'hito-rot' }, 'Último hito'),
        h('span', null, txt(hito.texto),
          txt(hito.marca) ? [txt(hito.texto) ? ' · ' : '', h('strong', null, txt(hito.marca))] : null,
          fh ? ' · ' + fCorta(fh, hoy) : null)));
    }
    poner('deporte-cuerpo', piezas);
  }

  /* ───────── Frentes: Proyectos y Día a día ───────── */

  function pintarProyectos(d) {
    var p = obj(obj(d.frentes).proyectos), conectado = p.conectado === true;
    tenue('proyectos-cuerpo', !conectado);
    if (!conectado) {
      poner('proyectos-nota');
      poner('proyectos-cuerpo', sinConectar(p.motivo, p.error));
      return;
    }
    var items = lista(p.items).filter(esObj);
    poner('proyectos-nota', items.length + ' ' + plural(items.length, 'proyecto', 'proyectos'));
    poner('proyectos-cuerpo', h('ul', { class: 'proyectos' }, items.length ? items.map(function (x) {
      var dias = num(x.diasSinTocar), sig = txt(lista(x.siguiente)[0]), estado = txt(x.estado);
      return h('li', null,
        h('div', { class: 'proy-cab' },
          h('strong', null, txt(x.nombre) || '—'),
          dias !== null && dias > 60 ? h('span', { class: 'pastilla', title: 'La nota de este proyecto lleva más de 60 días sin cambios' }, 'sin novedad') : null,
          dias !== null ? h('span', { class: 'proy-hace' }, haceDias(dias)) : null),
        estado ? recorte(estado, 'proy-estado') : null,
        sig ? h('span', { class: 'proy-sig', title: sig }, 'Siguiente: ' + sig) : null);
    }) : h('li', { class: 'vacio' }, 'Sin proyectos')));
  }

  function pintarDiaADia(d) {
    var dd = obj(obj(d.frentes).diaADia), conectado = dd.conectado === true;
    var items = conectado ? lista(dd.items).filter(esObj) : [];
    // Lo que llega por los motores (más lento): hoy nada; será lo que no sea la compra.
    var lento = conectado ? h('ul', { class: 'dia-lista' }, items.length ? items.map(function (x) {
      return h('li', null,
        h('div', { class: 'dia-cab' },
          h('span', { class: 'dia-tipo' }, txt(x.tipo) || 'Lista'),
          txt(x.cuando) ? h('strong', null, txt(x.cuando)) : null),
        recorte(txt(x.texto) || '—', 'dia-texto'));
    }) : h('li', { class: 'vacio' }, 'Nada en las listas')) : null;

    if (compra.activa) {
      // Página alojada: la compra llega en vivo, sin pasar por los motores.
      var falta = faltaCompra();
      tenue('diaadia-cuerpo', false);
      poner('diaadia-nota', !falta ? '' : falta.nombres.length ? falta.nombres.length + ' por comprar' : 'nada que comprar');
      pintarCompra(lento);
      return;
    }
    tenue('diaadia-cuerpo', !conectado);
    poner('diaadia-nota', conectado && items.length ? String(items.length) + ' en listas' : '');
    poner('diaadia-cuerpo', conectado ? lento : sinConectar(dd.motivo, dd.error));
  }

  /* ───────── Pie ───────── */

  function pintarPie(d) {
    // Fecha y hora tal como las escribió el generador (su hora local).
    var cuando = fechaHora(d.generado);
    poner('pie-actualizado', 'Actualizado ', cuando ? h('time', { datetime: d.generado }, cuando) : '—');
    var fuentes = obj(d.fuentes);
    poner('pie-fuentes', FUENTES.map(function (par) {
      var x = obj(fuentes[par[0]]), ok = x.ok === true;
      var estado = ok ? 'al día' : (txt(x.error) || 'sin datos');
      // AppListas no pasa por los motores: llega en vivo, y su luz dice cómo va eso.
      if (par[0] === 'appListas' && compra.activa && leer(CLAVE_VIVO)) {
        ok = compra.estado === 'alDia';
        estado = ok ? 'en vivo' : compra.estado === 'cargando' ? 'cargando' : compra.estado === 'sinConexion' ? 'sin conexión' : 'no se puede leer';
      }
      return h('li', { title: par[1] + ': ' + estado },
        h('span', { class: 'luz' + (ok ? ' ok' : ''), 'aria-hidden': 'true' }),
        par[1], oculto(': ' + estado));
    }));
  }

  /* ───────── Pantallas y menú ─────────
   *
   * Cada pantalla es una caja de la página; solo se ve una. Cuál, lo dice la dirección
   * (#deporte…): así el menú son enlaces normales, «atrás» vuelve a la pantalla anterior y
   * una recarga se queda donde estaba. Todas se pintan siempre, se vean o no.
   */

  var pantalla = 'resumen', detalle = '', fechaLarga = '';

  /* «#estudio/fisica-ii» → { id: 'estudio', sub: 'fisica-ii' }. Solo Estudio tiene pantallas por dentro. */
  function rutaDe(hash) {
    var partes = String(hash || '').replace(/^#/, '').split('/');
    var id = PANTALLAS.some(function (p) { return p.id === partes[0]; }) ? partes[0] : 'resumen';
    return { id: id, sub: id === 'estudio' && partes.length === 2 && /^[a-z0-9-]{1,60}$/.test(partes[1]) ? partes[1] : '' };
  }

  /* En el resumen manda la fecha; en las demás, el nombre de la pantalla, con la fecha encima;
     dentro de Estudio, el nombre de lo que se está viendo, con «Estudio» encima. */
  function tituloPantalla() {
    if (!fechaLarga) return;   // sin panel pintado (cargando, fallo) se queda el «Mi panel» de la página
    var ante = porId('antetitulo'), titulo = porId('titulo-fecha'), enResumen = pantalla === 'resumen';
    var nombre = PANTALLAS.filter(function (p) { return p.id === pantalla; })[0].nombre;
    var dentro = pantalla === 'estudio' && det.actual ? det.actual.nombre : '';
    if (ante) ante.textContent = enResumen ? 'Mi panel' : dentro ? nombre : fechaLarga;
    if (titulo) titulo.textContent = enResumen ? fechaLarga : dentro || nombre;
  }

  function mostrarPantalla(ruta, arriba) {
    pantalla = ruta.id;
    detalle = ruta.sub;
    var i, enlaces = document.querySelectorAll('.menu a');
    for (i = 0; i < enlaces.length; i++) {
      if (enlaces[i].getAttribute('data-pantalla') === pantalla) enlaces[i].setAttribute('aria-current', 'page');
      else enlaces[i].removeAttribute('aria-current');
    }
    // Lo de dentro de Estudio se pinta al entrar. Sin datos todavía, se ve la pantalla de fuera.
    if (det.datos) pintarDetalle(det.datos, det.hoy);
    else { verCajas(); tituloPantalla(); }
    if (arriba) window.scrollTo(0, 0);
    if (detalle) sincronizarIssues();
  }

  function iniciarMenu() {
    mostrarPantalla(rutaDe(window.location.hash), false);
    window.addEventListener('hashchange', function () {
      // Un diálogo abierto (el selector de un hueco) no se queda encima de otra pantalla.
      var abiertos = document.querySelectorAll('dialog[open]');
      for (var i = 0; i < abiertos.length; i++) abiertos[i].close();
      mostrarPantalla(rutaDe(window.location.hash), true);
    });
    // Tocar la pantalla en la que ya se está la sube arriba del todo.
    var menu = porId('menu');
    if (menu) menu.addEventListener('click', function (ev) {
      var a = ev.target.closest ? ev.target.closest('a') : null;
      if (a && a.getAttribute('data-pantalla') === pantalla) window.scrollTo(0, 0);
    });
  }

  /* ───────── Carga y arranque ───────── */

  var BLOQUES = [
    ['cabecera', pintarCabecera], ['hoy', pintarHoy], ['pendientes', pintarPendientes],
    ['fichas', pintarFichas], ['semana', pintarSemana], ['lo que viene', pintarLoQueViene],
    ['universidad', pintarUniversidad], ['estudio por dentro', pintarDetalle], ['deporte', pintarDeporte], ['proyectos', pintarProyectos],
    ['día a día', pintarDiaADia], ['pie', pintarPie]
  ];

  function pintar(d) {
    var hoy = fecha(obj(d.hoy).fecha);
    BLOQUES.forEach(function (b) {
      // Un bloque con datos raros no debe tumbar el resto de la página.
      try { b[1](d, hoy); } catch (e) { console.error('Panel: no se pudo pintar «' + b[0] + '»', e); }
    });
  }

  /* Deja el panel en uno de sus estados: 'fallo', 'conexion' o '' (pintado). Arranca en 'cargando'. */
  function estado(nombre) {
    var panel = porId('panel');
    panel.classList.remove('cargando', 'fallo', 'conexion');
    if (nombre) panel.classList.add(nombre);
    panel.removeAttribute('aria-busy');
    var menu = porId('menu');
    if (menu) menu.hidden = !!nombre;
  }
  function mostrar(d) {
    pintar(d);
    estado('');
  }
  /* Sustituye el panel por un aviso de error; `extra` es lo que va debajo del mensaje. */
  function fallo(mensaje, extra) {
    estado('fallo');
    var caja = poner('aviso-carga', h('strong', null, 'No se han podido cargar los datos'), h('span', null, mensaje), extra);
    if (caja) caja.setAttribute('role', 'alert');
  }

  /* ── Modo local: el JSON está junto a la página ── */

  function cargarLocal() {
    var nombre = 'panel';
    var pedido = new URLSearchParams(window.location.search).get('datos');
    if (pedido !== null) {
      if (!/^[a-z0-9_-]+$/.test(pedido)) return Promise.reject(new Error('El parámetro «datos» solo admite letras minúsculas, cifras, guion y guion bajo.'));
      nombre = pedido;
    }
    var url = '../datos/' + nombre + '.json';
    return fetch(url, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error(url + ' respondió ' + r.status + '.');
      return r.json().catch(function () { throw new Error(url + ' no es un JSON válido.'); });
    }, function () {
      throw new Error('No se pudo leer ' + url + ' (sin conexión, o página abierta sin servidor).');
    }).then(function (d) {
      if (!esObj(d)) throw new Error(url + ' no contiene un objeto JSON.');
      return d;
    });
  }

  function iniciarLocal() {
    cargarLocal().then(mostrar).catch(function (e) {
      console.error('Panel: no se pudieron cargar los datos', e);
      fallo((e && e.message) || 'Error desconocido.',
        h('span', null, 'Comprueba que el generador ha escrito el JSON y vuelve a cargar la página.'));
    });
  }

  /* ── Modo GitHub: página alojada en GitHub Pages ──
   *
   * El JSON está en un repositorio privado. Para leerlo hace falta una clave de solo
   * lectura, que se pega una vez en la pantalla de conexión y se guarda en localStorage.
   *
   * Cuidados con la clave:
   *   - Solo sale de la página en pedirDatos(), dentro de la cabecera Authorization de
   *     una petición a https://api.github.com (además, la política de index.html no deja
   *     conectar con ningún otro sitio).
   *   - No se pone en la URL, no se escribe en la consola y no se vuelve a pintar.
   */

  var CLAVE = 'panel.clave';         // localStorage: la clave de solo lectura
  var COPIA = 'panel.copia';         // localStorage: texto del último JSON recibido, por si falla la red
  var CADUCA_MS = 10 * 60 * 1000;    // con la página a la vista, se piden datos nuevos cada 10 minutos
  var VIEJO_MS = 12 * 3600 * 1000;   // con datos de hace más de 12 horas se avisa arriba
  var CLAVE_RECHAZADA = 'La clave no vale o ha caducado.';
  var ultimaPeticion = 0;            // cuándo se pidieron los datos por última vez (Date.now())
  var pintado = null;                // los datos que hay ahora en el panel; null si no hay ninguno

  /* localStorage puede fallar (almacenamiento bloqueado o lleno): que no tumbe la página. */
  function leer(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function guardar(k, v) { try { window.localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function borrar(k) { try { window.localStorage.removeItem(k); } catch (e) { /* no había nada que borrar */ } }
  function copia() {
    try { var d = JSON.parse(leer(COPIA)); return esObj(d) ? d : null; } catch (e) { return null; }
  }

  /*
   * Pide el JSON a GitHub con la clave dada. Nunca rechaza; resuelve con una de estas formas:
   *   { datos: {…}, texto: '…' }   respuesta 200 con un JSON válido
   *   { fallo: 'clave' }           GitHub no acepta la clave (401, 403 o 404)
   *   { fallo: 'temporal' }        sin red, cupo de peticiones agotado, 429, 5xx o respuesta ilegible
   */
  function pedirDatos(clave) {
    ultimaPeticion = Date.now();
    return fetch(API + '/repos/' + REPO_DATOS + '/contents/' + RUTA_DATOS, {
      cache: 'no-store',
      headers: {
        Authorization: 'Bearer ' + clave,
        Accept: 'application/vnd.github.raw+json',
        'X-GitHub-Api-Version': '2022-11-28'
      }
    }).then(function (r) {
      if (r.status === 200) {
        return r.text().then(function (texto) {
          var d = JSON.parse(texto);
          if (!esObj(d)) throw new Error('El JSON no es un objeto.');
          return { datos: d, texto: texto };
        });
      }
      // Un 403 con el cupo de peticiones agotado no dice nada sobre la clave.
      var sinCupo = r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0';
      var rechazada = (r.status === 401 || r.status === 403 || r.status === 404) && !sinCupo;
      return { fallo: rechazada ? 'clave' : 'temporal' };
    }).catch(function () {
      return { fallo: 'temporal' };
    });
  }

  /* Aviso de arriba («Sin conexión · copia del…»). Sin texto, lo quita. */
  function avisoRed(texto) {
    var viejo = porId('aviso-red');
    if (viejo) viejo.remove();
    if (!texto) return;
    var indicadores = porId('indicadores');
    indicadores.parentNode.insertBefore(
      h('p', { class: 'aviso aviso-red', id: 'aviso-red', role: 'status' }, icono('aviso', 14), h('span', null, texto)),
      indicadores);
  }

  /* Han llegado datos nuevos: se pintan y desaparecen la pantalla de conexión y el aviso. */
  function alDia(d) {
    var conexion = porId('conexion');
    if (conexion) conexion.remove();   // con ella se va el campo donde se tecleó la clave
    mostrar(d);
    pintado = d;
    avisoRed(viejo(d));
    sincronizarIssues();
  }

  /* Si lo último publicado tiene más de 12 horas, se dice: ningún motor está actualizando el panel. */
  function viejo(d) {
    var t = Date.parse(txt(d.generado));
    if (isNaN(t) || Date.now() - t < VIEJO_MS) return '';
    var horas = Math.round((Date.now() - t) / 3600000);
    return 'Datos de hace ' + (horas < 48 ? horas + ' h' : Math.round(horas / 24) + ' días') + ': el panel no se está actualizando';
  }

  /* Fallo temporal: se queda lo que había (o la copia guardada) con el aviso. Sin nada que enseñar, error. */
  function sinConexion() {
    if (!pintado) {
      var d = copia();
      if (!d) {
        fallo('No hay conexión con GitHub y este dispositivo aún no tiene una copia guardada.',
          boton('Reintentar', 'boton', function (ev) {
            ev.currentTarget.disabled = true;
            ev.currentTarget.textContent = 'Reintentando…';
            cargarGitHub();
          }));
        return;
      }
      mostrar(d);
      pintado = d;
    }
    var cuando = fechaHora(pintado.generado);
    avisoRed('Sin conexión · ' + (cuando ? 'copia del ' + cuando : 'copia guardada'));
  }

  /* Pide los datos con la clave guardada y deja la página como toque. Devuelve una promesa que nunca rechaza. */
  function cargarGitHub() {
    var clave = leer(CLAVE);
    if (!clave) {
      pantallaConexion('');
      return Promise.resolve();
    }
    return pedirDatos(clave).then(function (r) {
      if (leer(CLAVE) !== clave) return;   // entretanto se ha olvidado o cambiado la clave: esta respuesta ya no vale
      if (r.datos) {
        guardar(COPIA, r.texto);
        alDia(r.datos);
      } else if (r.fallo === 'clave') {
        pantallaConexion(CLAVE_RECHAZADA);   // la clave guardada no se borra aquí
      } else {
        sinConexion();
      }
    });
  }

  /* Pantalla de conexión: ocupa el sitio del panel hasta que se guarda una clave que GitHub acepta. */
  function pantallaConexion(mensaje) {
    var vieja = porId('conexion');
    if (vieja) vieja.remove();

    // El campo no lleva «name» y el formulario no lleva «action»: la clave no puede acabar en una URL.
    var campo = h('input', {
      id: 'clave', type: 'password', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off',
      spellcheck: 'false', 'aria-describedby': 'clave-error'
    });
    var error = h('p', { class: 'conectar-error', id: 'clave-error', role: 'alert' }, mensaje);
    var enviar = h('button', { type: 'submit', class: 'boton' }, 'Guardar en este dispositivo');
    var form = h('form', { class: 'conectar-form' },
      h('label', { for: 'clave' }, 'Clave de solo lectura'), campo, error, enviar);

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var clave = campo.value.trim();
      // Solo caracteres ASCII visibles: es lo único que cabe en una cabecera HTTP.
      if (!/^[\x21-\x7e]+$/.test(clave)) {
        error.textContent = clave ? 'La clave no lleva espacios ni tildes. Cópiala otra vez, entera.' : 'Pega la clave antes de guardar.';
        return;
      }
      enviar.disabled = true;
      enviar.textContent = 'Comprobando…';
      error.textContent = '';
      // La clave se prueba con la petición de verdad y solo se guarda si GitHub responde con los datos.
      pedirDatos(clave).then(function (r) {
        if (!form.isConnected) return;   // la pantalla ya no es esta
        var problema = '';
        if (r.fallo === 'clave') problema = CLAVE_RECHAZADA;
        else if (r.fallo) problema = 'No se ha podido comprobar la clave: no hay conexión o GitHub no responde. Inténtalo otra vez.';
        else if (!guardar(CLAVE, clave)) problema = 'Este navegador no deja guardar la clave (¿navegación privada?).';

        if (problema) {
          enviar.disabled = false;
          enviar.textContent = 'Guardar en este dispositivo';
          error.textContent = problema;
          return;
        }
        guardar(COPIA, r.texto);
        alDia(r.datos);
      });
    });

    anadir(porId('panel'), h('section', { class: 'tarjeta conectar', id: 'conexion', 'aria-labelledby': 't-conexion' },
      h('p', { class: 'antetitulo' }, 'Mi panel'),
      h('h1', { id: 't-conexion' }, 'Conectar este dispositivo'),
      h('p', { class: 'conectar-frase' }, 'Pega la clave de solo lectura del panel. Se guarda solo en este dispositivo.'),
      form,
      // Si hay una clave guardada que GitHub ya no acepta, aquí se puede olvidar (el pie está oculto).
      leer(CLAVE) ? boton('Olvidar las claves de este dispositivo', 'enlace', olvidar) : null));
    estado('conexion');
    campo.focus();
  }

  function olvidar() {
    var n = compra.cola.length + plan.cola.length + est.cola.length;
    var sinSubir = n ? '\n\nOjo: hay ' + n + plural(n, ' cambio', ' cambios') + ' sin subir, que se perderán.' : '';
    if (!window.confirm('¿Olvidar las claves de este dispositivo?\n\nPara volver a ver el panel aquí tendrás que pegarlas otra vez.' + sinSubir)) return;
    borrar(CLAVE);
    borrar(COPIA);
    olvidarCompra();
    olvidarIssues();
    pintar({});   // los datos tampoco se quedan en la página
    pintado = null;
    avisoRed('');
    pantallaConexion('');
  }

  function iniciarGitHub() {
    var actualizar = boton('Actualizar', 'enlace', function () {
      actualizar.disabled = true;
      actualizar.textContent = 'Actualizando…';
      cargarGitHub().then(function () {
        actualizar.disabled = false;
        actualizar.textContent = 'Actualizar';
      });
    });
    anadir(porId('pie-fuentes').parentNode, h('span', { class: 'pie-acciones' },
      actualizar, boton('Olvidar las claves de este dispositivo', 'enlace', olvidar)));

    // Con la página a la vista: la compra se mira cada 15 segundos y el resto cada 10 minutos (también
    // al volver a primer plano). El panel no se toca hasta que llega la respuesta, así que no parpadea.
    // En la pantalla de conexión no se hace nada.
    function ronda() {
      if (document.visibilityState !== 'visible' || porId('conexion')) return;
      if (Date.now() - ultimaPeticion > CADUCA_MS) cargarGitHub();
      if (compra.estado !== 'sinClave' && compra.estado !== 'clave') {
        sincronizarCompra();
        sincronizarPlan();
        // El plan de estudio se mira igual de seguido solo con su pantalla delante.
        if (pantalla === 'estudio' || Date.now() - est.mirado > ESTUDIO_MS) sincronizarEstudio();
      }
      sincronizarIssues();
    }
    document.addEventListener('visibilitychange', ronda);
    window.addEventListener('online', ronda);
    window.setInterval(ronda, CADA_MS);

    iniciarCompra();
    iniciarPlan();
    iniciarEstudio();
    incid.activa = true;
    cargarGitHub();
    iniciarVersion();
  }

  /* ── Compra en vivo ──
   *
   * La lista de la compra de AppListas vive en otro repositorio privado (REPO_VIVO), en un
   * solo fichero que la app y esta página leen y escriben directamente. Hace falta una
   * segunda clave, que solo vale para ese repositorio y deja escribir en él.
   *
   * Cómo se escribe sin pisar a nadie: cada cambio hecho aquí se apunta en una cola; para
   * subirlo se lee el fichero, se le aplica la cola y se escribe diciendo qué versión se
   * leyó (su «sha»). Si entretanto escribió la app, GitHub lo rechaza y se repite.
   *
   * Reglas del fichero (las mismas que sigue la app): nada se borra, se marca «borrado»;
   * en cada producto gana el cambio más reciente; lo que esta página no entiende se
   * conserva tal cual; un fichero de una versión más nueva no se toca.
   *
   * La clave de la compra tiene los mismos cuidados que la otra: solo viaja a GitHub, en
   * la cabecera Authorization, y no se pinta ni se escribe en la consola.
   */

  var CLAVE_VIVO = 'panel.claveVivo';   // localStorage: la clave de la compra (lee y escribe)
  var COPIA_VIVO = 'panel.copiaVivo';   // localStorage: el último fichero leído, por si falla la red
  var COLA_VIVO = 'panel.colaVivo';     // localStorage: cambios hechos aquí que aún no han subido
  var CADA_MS = 15 * 1000;              // con la página a la vista, se mira si hay cambios cada 15 segundos
  var compra = {
    activa: false,        // solo en la página alojada hay compra en vivo
    doc: null,            // lo último leído de GitHub
    sha: null,            // su versión: hay que decirla al escribir
    etiqueta: null,       // para preguntar «¿ha cambiado?» sin descargar
    previa: null,         // { sha, hasta }: la versión que se acaba de sustituir, por si GitHub aún la sirve
    cola: [],             // cambios por subir, en orden
    estado: 'sinClave',   // 'sinClave' | 'cargando' | 'alDia' | 'sinConexion' | 'clave' | 'version' | 'ilegible'
    cuando: 0,            // última vez que GitHub contestó bien
    ocupada: false, otraVez: false,
    cara: '',             // qué hay montado en la tarjeta: 'conexion' o 'lista'
    abiertas: {},         // listas con «comprados» desplegado
    mensaje: ''           // aviso breve junto al campo («ya está en la lista»)
  };

  function ms(s) { var n = Date.parse(txt(s)); return isNaN(n) ? 0 : n; }
  function copiaDe(x) { return JSON.parse(JSON.stringify(x)); }
  /* Como la app: «Plátanos», «platanos » y «PLÁTANOS» son el mismo producto. */
  function claveNombre(s) { return txt(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  /* Un sello posterior al del dato que se está viendo, aunque el reloj de este aparato vaya atrasado. */
  function sello(modificado) { return new Date(Math.max(Date.now(), ms(modificado) + 1)).toISOString(); }
  /* Identificador nuevo, en mayúsculas como los escribe la app. */
  function nuevoId() {
    var c = window.crypto;
    if (c.randomUUID) return c.randomUUID().toUpperCase();
    var b = c.getRandomValues(new Uint8Array(16)), hx = '';
    b[6] = b[6] & 15 | 64;
    b[8] = b[8] & 63 | 128;
    for (var i = 0; i < 16; i++) hx += (b[i] < 16 ? '0' : '') + b[i].toString(16);
    return (hx.slice(0, 8) + '-' + hx.slice(8, 12) + '-' + hx.slice(12, 16) + '-' + hx.slice(16, 20) + '-' + hx.slice(20)).toUpperCase();
  }
  function aBase64(texto) {
    var bytes = new TextEncoder().encode(texto), s = '';
    for (var i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return window.btoa(s);
  }
  function deBase64(b64) {
    var s = window.atob(String(b64).replace(/\s+/g, '')), bytes = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  /* El mismo objeto con las claves en orden alfabético: así el historial del fichero se lee bien. */
  function ordenado(x) {
    if (Array.isArray(x)) return x.map(ordenado);
    if (!esObj(x)) return x;
    var o = {};
    Object.keys(x).sort().forEach(function (k) { o[k] = ordenado(x[k]); });
    return o;
  }
  /* ¿Es un fichero que esta página sabe leer? 'ok', 'version' (más nuevo que ella) o 'ilegible'. */
  function validez(doc) {
    if (!esObj(doc) || typeof doc.version !== 'number') return 'ilegible';
    if (doc.version > 1) return 'version';
    return esObj(doc.listas) && esObj(doc.productos) ? 'ok' : 'ilegible';
  }

  /* ·· Hablar con GitHub ·· */

  function cabecerasVivo(clave) {
    return { Authorization: 'Bearer ' + clave, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  }
  /* GitHub no acepta la clave ('clave') o es algo pasajero ('temporal': sin red, cupo agotado, 5xx). */
  function tipoFallo(r) {
    var sinCupo = (r.status === 403 || r.status === 429) && r.headers.get('x-ratelimit-remaining') === '0';
    return (r.status === 401 || r.status === 403 || r.status === 404) && !sinCupo ? 'clave' : 'temporal';
  }

  /*
   * Lee un fichero del repositorio en vivo. Nunca rechaza; resuelve con una de estas formas:
   *   { igual: true }              no ha cambiado desde `etiqueta`
   *   { doc, sha, etiqueta }       el fichero y su versión
   *   { falta: true }              el fichero todavía no existe (solo con `puedeFaltar`)
   *   { fallo: 'clave' | 'temporal' | 'version' | 'ilegible' }
   * `valida(doc)` dice si es un fichero que esta página sabe leer: 'ok', 'version' o 'ilegible'.
   */
  function leerVivo(ruta, clave, etiqueta, valida, puedeFaltar) {
    var cab = cabecerasVivo(clave);
    if (etiqueta) cab['If-None-Match'] = etiqueta;
    return fetch(API + '/repos/' + REPO_VIVO + '/contents/' + ruta, { cache: 'no-store', headers: cab }).then(function (r) {
      if (r.status === 304) return { igual: true };
      if (r.status === 404 && puedeFaltar) return { falta: true };
      if (r.status !== 200) return { fallo: tipoFallo(r) };
      return r.json().then(function (j) {
        var doc;
        try { doc = JSON.parse(deBase64(j.content)); } catch (e) { return { fallo: 'ilegible' }; }
        var v = valida(doc);
        return v === 'ok' && txt(j.sha) ? { doc: doc, sha: txt(j.sha), etiqueta: r.headers.get('ETag') } : { fallo: v === 'ok' ? 'ilegible' : v };
      });
    }).catch(function () { return { fallo: 'temporal' }; });
  }
  function leerCompra(clave, etiqueta) { return leerVivo(RUTA_VIVO, clave, etiqueta, validez); }

  /* Escribe un fichero diciendo qué versión se leyó (sin `sha`, lo crea). Resuelve con { sha } o
     { fallo: 'choque' | 'clave' | 'temporal' }. */
  function escribirVivo(ruta, clave, doc, sha, mensaje) {
    var cab = cabecerasVivo(clave), cuerpo = { message: mensaje, content: aBase64(JSON.stringify(ordenado(doc), null, 1) + '\n') };
    cab['Content-Type'] = 'application/json';
    if (sha) cuerpo.sha = sha;
    return fetch(API + '/repos/' + REPO_VIVO + '/contents/' + ruta, {
      method: 'PUT', cache: 'no-store', headers: cab, body: JSON.stringify(cuerpo)
    }).then(function (r) {
      if (r.status === 200 || r.status === 201) {
        return r.json().then(function (j) {
          var nuevo = txt(obj(j.content).sha);
          return nuevo ? { sha: nuevo } : { fallo: 'temporal' };
        });
      }
      // 409: otro escribió entretanto y la versión que dijimos ya no es la última.
      return { fallo: r.status === 409 || r.status === 422 ? 'choque' : tipoFallo(r) };
    }).catch(function () { return { fallo: 'temporal' }; });
  }
  function escribirCompra(clave, doc, sha) { return escribirVivo(RUTA_VIVO, clave, doc, sha, 'Compra: cambio desde el panel'); }

  /* ·· Los cambios ·· */

  /*
   * Aplica al fichero un cambio de la cola (lo modifica). Devuelve false si ya no procede:
   * ya estaba hecho, el producto ya no existe o alguien lo cambió después.
   *   { op: 'alta',  id, lista, nombre, cuando }
   *   { op: 'marca', id, comprado, cuando }
   *   { op: 'baja',  id, cuando }
   *   { op: 'tarea', id, hecha, cuando }     lo único que se cambia aquí de una tarea de AppListas
   */
  function aplicarCambio(doc, c) {
    if (typeof c.id !== 'string' || !c.id || !ms(c.cuando)) return false;
    if (c.op === 'tarea') {
      var t = obj(doc.tareas)[c.id];
      if (!esObj(t) || t.borrado === true || ms(t.modificado) >= ms(c.cuando)) return false;
      if ((t.hecha === true) === (c.hecha === true)) return false;
      t.hecha = c.hecha === true;
      t.modificado = c.cuando;
      return true;
    }
    var p = doc.productos[c.id];
    if (c.op === 'alta') {
      var l = doc.listas[c.lista];
      if (p !== undefined || !txt(c.nombre) || !esObj(l) || l.borrado === true) return false;
      doc.productos[c.id] = { lista: c.lista, nombre: txt(c.nombre), cantidad: '', comprado: false, orden: 0, creado: c.cuando, modificado: c.cuando };
      return true;
    }
    // En cada producto gana el cambio más reciente.
    if (!esObj(p) || p.borrado === true || ms(p.modificado) >= ms(c.cuando)) return false;
    if (c.op === 'marca') {
      if (p.comprado === (c.comprado === true)) return false;
      p.comprado = c.comprado === true;
    } else if (c.op === 'baja') {
      p.borrado = true;
    } else {
      return false;
    }
    p.modificado = c.cuando;
    return true;
  }

  function guardarCola() { guardar(COLA_VIVO, JSON.stringify(compra.cola)); }

  /* Un cambio hecho aquí: se ve al instante y sube en cuanto se pueda. */
  function cambiarCompra(c) {
    compra.cola.push(c);
    guardarCola();
    compra.mensaje = '';
    repintarCompra();
    sincronizarCompra();
  }

  /* Trae lo que haya en GitHub y sube la cola. Nunca rechaza. */
  function sincronizarCompra() {
    var clave = leer(CLAVE_VIVO);
    if (!compra.activa || !clave) return Promise.resolve();
    if (compra.ocupada) { compra.otraVez = true; return Promise.resolve(); }
    compra.ocupada = true;
    return pasadaCompra(clave, 4).then(function (estado) {
      compra.ocupada = false;
      if (leer(CLAVE_VIVO) !== clave) return;   // entretanto se ha olvidado o cambiado la clave
      compra.estado = estado;
      if (estado === 'alDia') compra.cuando = Date.now();
      repintarCompra();
      if (compra.otraVez) { compra.otraVez = false; return sincronizarCompra(); }
    });
  }

  /* Leer, aplicar la cola y escribir; si hay choque, otra vez. Resuelve con el estado en que queda la compra. */
  function pasadaCompra(clave, intentos) {
    return leerCompra(clave, compra.etiqueta).then(function (r) {
      if (r.fallo) return r.fallo === 'temporal' ? 'sinConexion' : r.fallo;
      // Justo después de escribir, GitHub puede servir todavía la versión anterior: no se le hace caso.
      var atrasada = r.doc && compra.previa && r.sha === compra.previa.sha && Date.now() < compra.previa.hasta;
      if (r.doc && !atrasada) {
        compra.doc = r.doc;
        compra.sha = r.sha;
        compra.etiqueta = r.etiqueta;
        guardar(COPIA_VIVO, JSON.stringify(r.doc));
      }
      if (!compra.sha) return 'sinConexion';
      if (!compra.cola.length) return 'alDia';

      var n = compra.cola.length, nuevo = copiaDe(compra.doc), cambia = false, leido = compra.sha;
      compra.cola.forEach(function (c) { if (aplicarCambio(nuevo, c)) cambia = true; });
      function hecho() {
        compra.cola = compra.cola.slice(n);   // mientras subía se ha podido apuntar algo más
        guardarCola();
        return compra.cola.length && intentos > 1 ? pasadaCompra(clave, intentos - 1) : 'alDia';
      }
      if (!cambia) return hecho();
      return escribirCompra(clave, nuevo, leido).then(function (w) {
        if (w.sha) {
          compra.previa = { sha: leido, hasta: Date.now() + 30000 };
          compra.doc = nuevo;
          compra.sha = w.sha;
          compra.etiqueta = null;
          guardar(COPIA_VIVO, JSON.stringify(nuevo));
          return hecho();
        }
        if (w.fallo === 'choque') {
          compra.etiqueta = null;   // hay que leer de nuevo sí o sí
          return intentos > 1 ? pasadaCompra(clave, intentos - 1) : 'sinConexion';
        }
        return w.fallo === 'temporal' ? 'sinConexion' : w.fallo;
      });
    });
  }

  /* ·· Lo que se enseña ·· */

  /* Lo último leído con los cambios de la cola ya puestos. null si aún no hay nada. */
  function vistaCompra() {
    if (!compra.doc) return null;
    if (!compra.cola.length) return compra.doc;
    var v = copiaDe(compra.doc);
    compra.cola.forEach(function (c) { aplicarCambio(v, c); });
    return v;
  }
  function listasCompra(v) {
    return Object.keys(v.listas).filter(function (id) {
      return esObj(v.listas[id]) && v.listas[id].borrado !== true;
    }).map(function (id) {
      var l = v.listas[id];
      return { id: id, nombre: txt(l.nombre) || 'Compra', orden: num(l.orden) || 0, fecha: ms(l.fecha) };
    }).sort(function (a, b) { return a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es'); });
  }
  function productosDe(v, listaId) {
    return Object.keys(v.productos).filter(function (id) {
      var p = v.productos[id];
      return esObj(p) && p.borrado !== true && p.lista === listaId && txt(p.nombre);
    }).map(function (id) {
      var p = v.productos[id];
      return { id: id, nombre: txt(p.nombre), cantidad: txt(p.cantidad), comprado: p.comprado === true,
        orden: num(p.orden) || 0, creado: ms(p.creado), modificado: p.modificado };
    }).sort(function (a, b) {
      // Como en la app: primero los colocados a mano; el resto, por orden de llegada.
      if ((a.orden > 0) !== (b.orden > 0)) return a.orden > 0 ? -1 : 1;
      return a.orden - b.orden || a.creado - b.creado || a.nombre.localeCompare(b.nombre, 'es');
    });
  }

  /* Lo que falta por comprar: { nombres, fecha } (fecha = el día de compra más próximo, en ms; 0 si no hay). null sin compra en vivo. */
  function faltaCompra() {
    var v = compra.activa ? vistaCompra() : null;
    if (!v) return null;
    var nombres = [], fecha = 0;
    listasCompra(v).forEach(function (l) {
      var faltan = productosDe(v, l.id).filter(function (p) { return !p.comprado; });
      faltan.forEach(function (p) { nombres.push(p.nombre); });
      if (faltan.length && l.fecha && (!fecha || l.fecha < fecha)) fecha = l.fecha;
    });
    return { nombres: nombres, fecha: fecha };
  }
  /* ·· Lo que tiene fecha en AppListas ··
   *
   * Viaja en el fichero de la compra, en `tareas`. Lo sube la app (tareas sueltas, listas y
   * líneas con fecha) y aquí se enseña. Lo único que esta página escribe en una tarea es
   * «hecha»: la app lo recibe y hace lo demás (completarla o pasarla a su siguiente fecha).
   */

  var recienHechas = {};   // las marcadas aquí en esta visita: siguen a la vista, tachadas, por si fue sin querer

  /* El día de hoy según este aparato (el de los datos puede ser de la última vez que se generaron). */
  function hoyDeVerdad() {
    var f = new Date();
    return fecha(f.getFullYear() + '-' + dos(f.getMonth() + 1) + '-' + dos(f.getDate()));
  }

  /* De qué es una tarea, por sus carpetas de la app (de la del inicio a la más cercana): por el
     nombre de la carpeta o porque se llama como algo que ya sale en el panel. */
  function frenteTarea(carpetas, d) {
    var fr = obj(obj(d).frentes), uni = obj(fr.universidad);
    function nombres(xs) { return xs.map(function (x) { return claveNombre(obj(x).nombre); }).filter(Boolean); }
    var deUni = nombres(lista(obj(uni.asignaturas).items).concat([uni.principal]));
    var deProyectos = nombres(lista(obj(fr.proyectos).items));
    for (var i = 0; i < carpetas.length; i++) {
      var c = claveNombre(carpetas[i]);
      if (/^(uni|estudi)/.test(c) || deUni.indexOf(c) >= 0) return 'universidad';
      if (/^proyecto/.test(c) || deProyectos.indexOf(c) >= 0) return 'proyectos';
      if (/^(deporte|entren|gimnasio)/.test(c)) return 'deporte';
    }
    return 'diaADia';
  }

  /* Las tareas con fecha, de la más próxima a la más lejana: sin hacer, o recién marcadas aquí.
     null sin compra en vivo. */
  function tareasVivas(d) {
    var v = compra.activa ? vistaCompra() : null;
    if (!v) return null;
    var todas = obj(v.tareas), ahora = Date.now();
    return Object.keys(todas).map(function (id) {
      var x = todas[id], cuando = esObj(x) ? ms(x.fecha) : 0;
      if (!cuando || x.borrado === true || !txt(x.titulo)) return null;
      // Este panel es de la vida personal: lo que cuelga de una carpeta «Trabajo» del inicio no se enseña.
      if (claveNombre(lista(x.carpetas)[0]) === 'trabajo') return null;
      var f = new Date(cuando);
      return { id: id, titulo: txt(x.titulo), deLista: txt(x.lista), cuando: cuando,
        dia: fecha(f.getFullYear() + '-' + dos(f.getMonth() + 1) + '-' + dos(f.getDate())),
        hora: dos(f.getHours()) + ':' + dos(f.getMinutes()),
        hecha: x.hecha === true, importante: x.importante === true, atrasada: cuando < ahora,
        // Una lista entera no se marca desde aquí: se completa en la app, línea a línea.
        marcable: x.tipo === 'tarea' || x.tipo === 'linea',
        frente: frenteTarea(lista(x.carpetas).map(txt), d), carpetas: lista(x.carpetas).map(claveNombre), modificado: x.modificado };
    }).filter(function (t) { return t && t.dia && (!t.hecha || recienHechas[t.id] === true); })
      .sort(function (a, b) { return a.cuando - b.cuando || a.titulo.localeCompare(b.titulo, 'es'); });
  }
  /* Una línea se nombra con su lista: «Reservar hotel · Viaje». */
  function textoTarea(t) { return t.titulo + (t.deLista ? ' · ' + t.deLista : ''); }

  /* La casilla de una tarea. Marcarla aquí la da por hecha en la app. */
  function casillaTarea(t) {
    if (!t.marcable || compra.estado === 'version' || compra.estado === 'ilegible') return null;
    var b = h('button', { type: 'button', class: 'tarea-marca', 'data-tarea': t.id, 'aria-pressed': t.hecha ? 'true' : 'false',
      'aria-label': (t.hecha ? 'Desmarcar: ' : 'Marcar como hecha: ') + t.titulo, title: t.hecha ? 'Desmarcar' : 'Marcar como hecha' },
      h('span', { class: 'compra-caja' }, icono('check', 14)));
    b.addEventListener('click', function () {
      recienHechas[t.id] = true;
      cambiarCompra({ op: 'tarea', id: t.id, hecha: !t.hecha, cuando: sello(t.modificado) });
    });
    return b;
  }

  /* «hoy 18:00», «mañana 10:30», «sáb 2 18:00» */
  function cuandoCompra(t) {
    var f = new Date(t), hoy = new Date();
    function dia0(x) { return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); }
    var dif = Math.round((dia0(f) - dia0(hoy)) / 86400000);
    var dia = dif === 0 ? 'hoy' : dif === 1 ? 'mañana' : dif === -1 ? 'ayer'
      : DIAS_ABR[(f.getDay() + 6) % 7] + ' ' + f.getDate() + (dif < -1 || dif > 6 ? ' ' + MESES_ABR[f.getMonth()] : '');
    return dia + ' ' + dos(f.getHours()) + ':' + dos(f.getMinutes());
  }
  function textoCompra(falta) {
    var n = falta.nombres, texto;
    if (n.length === 1) texto = n[0];
    else if (n.length <= 3) texto = n.slice(0, -1).join(', ') + ' y ' + n[n.length - 1];
    else texto = n.slice(0, 3).join(', ') + ' y ' + (n.length - 3) + ' más';
    return 'Comprar: ' + texto + (falta.fecha ? ' · ' + cuandoCompra(falta.fecha) : '');
  }
  function textoEstado() {
    var n = compra.cola.length;
    var porSubir = n ? ' · ' + n + plural(n, ' cambio', ' cambios') + ' por subir' : '';
    if (compra.estado === 'alDia') {
      var f = new Date(compra.cuando);
      return n ? 'Subiendo…' : 'Al día · comprobado a las ' + dos(f.getHours()) + ':' + dos(f.getMinutes());
    }
    if (compra.estado === 'sinConexion') return 'Sin conexión' + (porSubir || ' · se ve la última copia');
    if (compra.estado === 'version') return 'La compra usa un formato más nuevo que esta página: recárgala. Mientras, no se guarda nada.';
    if (compra.estado === 'ilegible') return 'El fichero de la compra no se entiende. No se guarda nada hasta que se arregle.';
    return 'Cargando…';
  }

  /* ·· La tarjeta ·· */

  function filaProducto(p) {
    var marca = h('button', { type: 'button', class: 'compra-marca', 'aria-pressed': p.comprado ? 'true' : 'false' },
      h('span', { class: 'compra-caja' }, icono('check', 14)),
      h('span', { class: 'compra-nombre' }, p.nombre, p.cantidad ? h('span', { class: 'compra-cant' }, ' · ' + p.cantidad) : null));
    marca.addEventListener('click', function () {
      cambiarCompra({ op: 'marca', id: p.id, comprado: !p.comprado, cuando: sello(p.modificado) });
    });
    var quitar = h('button', { type: 'button', class: 'compra-quitar', 'aria-label': 'Quitar ' + p.nombre, title: 'Quitar de la lista' }, '×');
    quitar.addEventListener('click', function () {
      cambiarCompra({ op: 'baja', id: p.id, cuando: sello(p.modificado) });
    });
    return h('li', null, marca, quitar);
  }

  function bloqueLista(v, l) {
    var todos = productosDe(v, l.id);
    var faltan = todos.filter(function (p) { return !p.comprado; });
    var hechos = todos.filter(function (p) { return p.comprado; });
    var plegado = null;
    if (hechos.length) {
      plegado = h('details', { class: 'compra-hechos', open: compra.abiertas[l.id] === true },
        h('summary', null, hechos.length + plural(hechos.length, ' comprado', ' comprados')),
        h('ul', { class: 'compra-items' }, hechos.map(filaProducto)));
      plegado.addEventListener('toggle', function () { compra.abiertas[l.id] = plegado.open; });
    }
    return h('div', { class: 'compra-lista' },
      h('div', { class: 'dia-cab' },
        h('span', { class: 'dia-tipo' }, l.nombre),
        l.fecha ? h('strong', null, cuandoCompra(l.fecha)) : null),
      h('ul', { class: 'compra-items' }, faltan.length ? faltan.map(filaProducto)
        : h('li', { class: 'vacio' }, hechos.length ? 'Todo comprado' : 'Nada que comprar')),
      plegado);
  }

  /* El formulario para conectar la compra en este dispositivo. */
  function caraConexion() {
    // Como el de la otra clave: sin «name» ni «action», la clave no puede acabar en una URL.
    var campo = h('input', {
      id: 'clave-compra', type: 'password', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off',
      spellcheck: 'false', 'aria-describedby': 'clave-compra-error'
    });
    var error = h('p', { class: 'conectar-error', id: 'clave-compra-error', role: 'alert' },
      compra.estado === 'clave' ? 'GitHub ya no acepta la clave de la compra, o no deja escribir. Pega una nueva.' : '');
    var enviar = h('button', { type: 'submit', class: 'boton' }, 'Conectar la compra');
    var form = h('form', { class: 'conectar-form compra-conectar' },
      h('p', { class: 'compra-frase' }, 'Tu lista de la compra de AppListas, aquí y al momento: lo que apuntes en un sitio aparece en el otro.'),
      h('label', { for: 'clave-compra' }, 'Clave de la compra'), campo, error, enviar);

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var clave = campo.value.trim();
      if (!/^[\x21-\x7e]+$/.test(clave)) {
        error.textContent = clave ? 'La clave no lleva espacios ni tildes. Cópiala otra vez, entera.' : 'Pega la clave antes de conectar.';
        return;
      }
      enviar.disabled = true;
      enviar.textContent = 'Comprobando…';
      error.textContent = '';
      // Se prueba leyendo el fichero de verdad y solo se guarda si GitHub lo da.
      leerCompra(clave, null).then(function (r) {
        if (!form.isConnected) return;
        var problema = '';
        if (r.fallo === 'clave') problema = 'GitHub no acepta esta clave para la compra.';
        else if (r.fallo === 'version') problema = 'La compra usa un formato más nuevo que esta página: recárgala y prueba otra vez.';
        else if (r.fallo) problema = 'No se ha podido comprobar la clave: no hay conexión o GitHub no responde. Inténtalo otra vez.';
        else if (!guardar(CLAVE_VIVO, clave)) problema = 'Este navegador no deja guardar la clave (¿navegación privada?).';
        if (problema) {
          enviar.disabled = false;
          enviar.textContent = 'Conectar la compra';
          error.textContent = problema;
          return;
        }
        compra.doc = r.doc;
        compra.sha = r.sha;
        compra.etiqueta = r.etiqueta;
        compra.estado = 'alDia';
        compra.cuando = Date.now();
        guardar(COPIA_VIVO, JSON.stringify(r.doc));
        repintarCompra();
        sincronizarCompra();   // por si quedaban cambios sin subir de antes
        sincronizarPlan();     // el plan de los huecos va con la misma clave
        sincronizarEstudio();  // y el de estudio
      });
    });
    return form;
  }

  /* El campo para apuntar algo; se crea una vez y no se toca al refrescar, para no cortar lo que se está escribiendo. */
  function caraLista() {
    var campo = h('input', {
      id: 'compra-campo', type: 'text', maxlength: 80, autocomplete: 'off', enterkeyhint: 'done',
      placeholder: 'Apuntar algo…', 'aria-label': 'Apuntar en la compra'
    });
    var donde = h('select', { id: 'compra-donde', 'aria-label': 'En qué lista' });
    var form = h('form', { class: 'compra-nuevo', id: 'compra-nuevo' }, campo, donde, h('button', { type: 'submit', class: 'boton' }, 'Añadir'));
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var nombre = campo.value.trim().replace(/\s+/g, ' '), v = vistaCompra();
      if (!nombre || !v || !donde.value) return;
      campo.value = '';
      var igual = productosDe(v, donde.value).filter(function (p) { return claveNombre(p.nombre) === claveNombre(nombre); })[0];
      if (igual && !igual.comprado) {
        var dicho = compra.mensaje = '«' + igual.nombre + '» ya estaba en la lista.';
        repintarCompra();
        window.setTimeout(function () {
          if (compra.mensaje !== dicho) return;
          compra.mensaje = '';
          repintarCompra();
        }, 4000);
      } else if (igual) {
        // Estaba como comprado: vuelve a la lista en vez de duplicarse.
        cambiarCompra({ op: 'marca', id: igual.id, comprado: false, cuando: sello(igual.modificado) });
      } else {
        cambiarCompra({ op: 'alta', id: nuevoId(), lista: donde.value, nombre: nombre, cuando: new Date().toISOString() });
      }
    });
    return h('div', { class: 'compra', id: 'compra' },
      h('div', { class: 'compra-listas', id: 'compra-listas' }),
      form,
      h('p', { class: 'compra-estado', id: 'compra-estado', role: 'status' }));
  }

  /* Pinta la compra dentro de la tarjeta «Día a día». `lento` es lo que llega por los motores (o null). */
  function pintarCompra(lento) {
    var v = vistaCompra();
    var cara = !leer(CLAVE_VIVO) || compra.estado === 'clave' ? 'conexion' : 'lista';
    if (cara === 'conexion') {
      // El formulario se monta una vez por estado: refrescarlo borraría lo que se esté pegando.
      if (compra.cara !== 'conexion:' + compra.estado) poner('diaadia-cuerpo', caraConexion(), lento);
      compra.cara = 'conexion:' + compra.estado;
      return;
    }
    if (compra.cara !== 'lista' || !porId('compra')) {
      poner('diaadia-cuerpo', caraLista(), h('div', { id: 'diaadia-lento' }));
      compra.cara = 'lista';
    }
    poner('diaadia-lento', lento);

    var listas = v ? listasCompra(v) : [];
    poner('compra-listas', !v ? null : listas.length ? listas.map(function (l) { return bloqueLista(v, l); })
      : h('p', { class: 'vacio' }, 'Aún no hay listas. En AppListas, mantén pulsada una lista de la Compra y elige «Conectar con el panel».'));

    // El selector de lista solo se rehace si las listas han cambiado, para no perder la elegida.
    var donde = porId('compra-donde'), firma = JSON.stringify(listas.map(function (l) { return [l.id, l.nombre]; }));
    if (donde.getAttribute('data-firma') !== firma) {
      var elegida = donde.value;
      donde.textContent = '';
      listas.forEach(function (l) { anadir(donde, h('option', { value: l.id }, l.nombre)); });
      if (listas.some(function (l) { return l.id === elegida; })) donde.value = elegida;
      donde.setAttribute('data-firma', firma);
    }
    donde.hidden = listas.length < 2;
    porId('compra-nuevo').hidden = !listas.length || compra.estado === 'version' || compra.estado === 'ilegible';

    var mal = compra.estado === 'version' || compra.estado === 'ilegible';
    var estado = poner('compra-estado', compra.mensaje ? compra.mensaje + ' ' : '', textoEstado());
    estado.classList.toggle('mal', mal);
  }

  /* La compra ha cambiado: se repintan los tres sitios donde sale. Sin cambios, no se toca nada. */
  function repintarCompra() {
    if (!pintado) return;
    var firma = JSON.stringify([vistaCompra(), compra.estado, compra.cola.length, compra.mensaje, Math.floor(compra.cuando / 60000), leer(CLAVE_VIVO) ? 1 : 0]);
    if (firma === compra.firma) return;
    compra.firma = firma;
    // Las casillas de las tareas se vuelven a crear: la que tenía el foco lo recupera.
    var foco = document.activeElement && document.activeElement.getAttribute('data-tarea');
    pintarPendientes(pintado);
    pintarFichas(pintado);
    pintarLoQueViene(pintado, fecha(obj(pintado.hoy).fecha));
    pintarDiaADia(pintado);
    pintarPie(pintado);
    if (det.actual) {
      pintarPlanDe(det.actual);   // por si se acaba de poner o quitar la clave de la compra
      pintarTareasDe(det.actual, pintado, fecha(obj(pintado.hoy).fecha));
    }
    if (foco) {
      // La misma tarea sale en varias pantallas: el foco vuelve a la casilla de la que se está viendo.
      var caja = pantalla === 'estudio' && det.actual ? 'p-detalle' : 'p-' + pantalla;
      var casillas = document.querySelectorAll('#' + caja + ' .tarea-marca');
      for (var i = 0; i < casillas.length; i++) if (casillas[i].getAttribute('data-tarea') === foco) { casillas[i].focus(); break; }
    }
  }

  function iniciarCompra() {
    compra.activa = true;
    try { var cola = JSON.parse(leer(COLA_VIVO)); if (Array.isArray(cola)) compra.cola = cola.filter(esObj); } catch (e) { /* cola ilegible: se empieza sin ella */ }
    try { var doc = JSON.parse(leer(COPIA_VIVO)); if (validez(doc) === 'ok') compra.doc = doc; } catch (e) { /* sin copia */ }
    compra.estado = leer(CLAVE_VIVO) ? 'cargando' : 'sinClave';
    sincronizarCompra();
  }

  /* Deja la compra como si este dispositivo nunca se hubiera conectado. */
  function olvidarCompra() {
    borrar(CLAVE_VIVO);
    borrar(COPIA_VIVO);
    borrar(COLA_VIVO);
    compra.doc = null;
    compra.sha = null;
    compra.etiqueta = null;
    compra.previa = null;
    compra.cola = [];
    compra.estado = 'sinClave';
    compra.cara = '';
    compra.firma = '';
    compra.mensaje = '';
    olvidarPlan();
    olvidarEstudio();
  }

  /* ── El plan de los huecos, en vivo ──
   *
   * Lo que se pone a mano en un hueco de la semana vive en otro fichero del repositorio de la
   * compra (RUTA_PLAN) y se lee y se escribe con su misma clave y del mismo modo: una cola de
   * cambios, leer, aplicar y escribir diciendo qué versión se leyó.
   *
   * El fichero: { version: 1, huecos: { 'AAAA-MM-DD/franja': { titulo, frente, modificado } } },
   * con franja = manana | tarde | noche. Reglas: nada se borra, se marca «borrado»; en cada hueco
   * gana el cambio más reciente; lo que esta página no entiende se conserva; un fichero de una
   * versión más nueva no se toca. `frente: 'libre'` deja libre un hueco que la regla había rellenado.
   */

  var COPIA_PLAN = 'panel.copiaPlan';   // localStorage: el último plan leído, por si falla la red
  var COLA_PLAN = 'panel.colaPlan';     // localStorage: cambios hechos aquí que aún no han subido
  var plan = {
    activa: false,        // solo en la página alojada
    doc: null, sha: null, etiqueta: null, previa: null,
    cola: [],
    estado: 'cargando',   // 'cargando' | 'alDia' | 'sinConexion' | 'clave' | 'version' | 'ilegible'
    ocupada: false, otraVez: false, firma: ''
  };

  function planVacio() { return { version: 1, huecos: {} }; }
  function validezPlan(doc) {
    if (!esObj(doc) || typeof doc.version !== 'number') return 'ilegible';
    if (doc.version > 1) return 'version';
    return esObj(doc.huecos) ? 'ok' : 'ilegible';
  }

  /*
   * Aplica al plan un cambio de la cola (lo modifica). Devuelve false si ya no procede.
   *   { hueco, titulo, frente, cuando }    poner algo en el hueco
   *   { hueco, quitar: true, cuando }      quitar lo puesto
   */
  function aplicarPlan(doc, c) {
    if (typeof c.hueco !== 'string' || !/^\d{4}-\d{2}-\d{2}\/(manana|tarde|noche)$/.test(c.hueco) || !ms(c.cuando)) return false;
    var a = doc.huecos[c.hueco], habia = esObj(a);
    // En cada hueco gana el cambio más reciente.
    if (habia && ms(a.modificado) >= ms(c.cuando)) return false;
    if (c.quitar === true) {
      if (!habia || a.borrado === true) return false;
      a.borrado = true;
      a.modificado = c.cuando;
      return true;
    }
    var libre = c.frente === 'libre', titulo = libre ? '' : txt(c.titulo);
    if (!libre && (!titulo || typeof c.frente !== 'string')) return false;
    doc.huecos[c.hueco] = { titulo: titulo, frente: c.frente, modificado: c.cuando };
    return true;
  }

  /* El plan tal como se enseña: lo último leído con los cambios de la cola ya puestos. */
  function vistaPlan() {
    var v = copiaDe(plan.doc || planVacio());
    plan.cola.forEach(function (c) { aplicarPlan(v, c); });
    return v;
  }

  /* Lo puesto a mano, hueco a hueco: { 'AAAA-MM-DD/franja': { titulo, frente, modificado } }. */
  function huecosPlan() {
    var out = {};
    if (!plan.activa) return out;
    var v = vistaPlan().huecos;
    Object.keys(v).forEach(function (k) {
      var a = v[k];
      if (!esObj(a) || a.borrado === true) return;
      var libre = a.frente === 'libre', titulo = txt(a.titulo).slice(0, 80);
      if (!libre && !titulo) return;
      out[k] = { titulo: titulo, frente: libre ? 'libre' : tiene(FRENTES, a.frente) ? a.frente : 'otro', modificado: txt(a.modificado) };
    });
    return out;
  }

  /* ¿Se pueden tocar los huecos? Hace falta la clave de la compra y un fichero que se entienda. */
  function planUsable() {
    return plan.activa && !!leer(CLAVE_VIVO) && typeof window.HTMLDialogElement === 'function' &&
      plan.estado !== 'version' && plan.estado !== 'ilegible' && plan.estado !== 'clave';
  }

  function guardarColaPlan() { guardar(COLA_PLAN, JSON.stringify(plan.cola)); }

  /* Un cambio hecho aquí: se ve al instante y sube en cuanto se pueda. */
  function cambiarPlan(c) {
    plan.cola.push(c);
    guardarColaPlan();
    repintarPlan();
    sincronizarPlan();
  }

  /* Trae lo que haya en GitHub y sube la cola. Nunca rechaza. */
  function sincronizarPlan() {
    var clave = leer(CLAVE_VIVO);
    if (!plan.activa || !clave) return Promise.resolve();
    if (plan.ocupada) { plan.otraVez = true; return Promise.resolve(); }
    plan.ocupada = true;
    return pasadaPlan(clave, 4).then(function (estado) {
      plan.ocupada = false;
      if (leer(CLAVE_VIVO) !== clave) return;   // entretanto se ha olvidado o cambiado la clave
      plan.estado = estado;
      repintarPlan();
      if (plan.otraVez) { plan.otraVez = false; return sincronizarPlan(); }
    });
  }

  /* Leer, aplicar la cola y escribir; si hay choque, otra vez. Resuelve con el estado en que queda el plan. */
  function pasadaPlan(clave, intentos) {
    return leerVivo(RUTA_PLAN, clave, plan.etiqueta, validezPlan, true).then(function (r) {
      if (r.fallo) return r.fallo === 'temporal' ? 'sinConexion' : r.fallo;
      // Justo después de escribir, GitHub puede servir todavía lo anterior (o decir que el fichero
      // recién creado no existe): no se le hace caso.
      var atrasada = r.doc && plan.previa && r.sha === plan.previa.sha && Date.now() < plan.previa.hasta;
      if (r.falta && !plan.sha) {
        plan.doc = planVacio();
      } else if (r.doc && !atrasada) {
        plan.doc = r.doc;
        plan.sha = r.sha;
        plan.etiqueta = r.etiqueta;
        guardar(COPIA_PLAN, JSON.stringify(r.doc));
      }
      if (!plan.doc) return 'sinConexion';
      if (!plan.cola.length) return 'alDia';

      var n = plan.cola.length, nuevo = copiaDe(plan.doc), cambia = false, leido = plan.sha;
      plan.cola.forEach(function (c) { if (aplicarPlan(nuevo, c)) cambia = true; });
      function hecho() {
        plan.cola = plan.cola.slice(n);   // mientras subía se ha podido apuntar algo más
        guardarColaPlan();
        return plan.cola.length && intentos > 1 ? pasadaPlan(clave, intentos - 1) : 'alDia';
      }
      if (!cambia) return hecho();
      return escribirVivo(RUTA_PLAN, clave, nuevo, leido, 'Plan: cambio desde el panel').then(function (w) {
        if (w.sha) {
          plan.previa = leido ? { sha: leido, hasta: Date.now() + 30000 } : null;
          plan.doc = nuevo;
          plan.sha = w.sha;
          plan.etiqueta = null;
          guardar(COPIA_PLAN, JSON.stringify(nuevo));
          return hecho();
        }
        if (w.fallo === 'choque') {
          plan.etiqueta = null;   // hay que leer de nuevo sí o sí
          return intentos > 1 ? pasadaPlan(clave, intentos - 1) : 'sinConexion';
        }
        return w.fallo === 'temporal' ? 'sinConexion' : w.fallo;
      });
    });
  }

  /* El plan ha cambiado: se repintan los dos sitios donde sale. Sin cambios, no se toca nada. */
  function repintarPlan() {
    if (!pintado) return;
    var firma = JSON.stringify([huecosPlan(), planUsable(), plan.estado, plan.cola.length]);
    if (firma === plan.firma) return;
    plan.firma = firma;
    // Al repintar se rehacen los botones: el foco vuelve al mismo hueco.
    var foco = document.activeElement, marca = '';
    if (foco && foco.getAttribute) marca = foco.id === 'noche-cambiar' ? foco.id : foco.getAttribute('data-hueco') || '';
    pintarHoy(pintado);
    pintarSemana(pintado, fecha(obj(pintado.hoy).fecha));
    if (marca) enfocarHueco(marca);
  }

  /* Pone el foco en el botón de un hueco («AAAA-MM-DD/franja») o en «Cambiar» de esta noche. */
  function enfocarHueco(marca) {
    var donde = marca === 'noche-cambiar' ? [porId('noche-cambiar')]
      : Array.prototype.slice.call(document.querySelectorAll('[data-hueco="' + marca + '"]'));
    var b = donde.filter(function (n) { return n && n.offsetParent !== null; })[0];
    if (b) b.focus({ preventScroll: true });
  }

  function iniciarPlan() {
    plan.activa = true;
    try { var cola = JSON.parse(leer(COLA_PLAN)); if (Array.isArray(cola)) plan.cola = cola.filter(esObj); } catch (e) { /* cola ilegible: se empieza sin ella */ }
    try { var doc = JSON.parse(leer(COPIA_PLAN)); if (validezPlan(doc) === 'ok') plan.doc = doc; } catch (e) { /* sin copia */ }
    sincronizarPlan();
  }

  /* Deja el plan como si este dispositivo nunca se hubiera conectado. */
  function olvidarPlan() {
    borrar(COPIA_PLAN);
    borrar(COLA_PLAN);
    plan.doc = null;
    plan.sha = null;
    plan.etiqueta = null;
    plan.previa = null;
    plan.cola = [];
    plan.estado = 'cargando';
    plan.firma = '';
    if (selector && selector.open) selector.close();
  }

  /* ·· El selector: qué se hace en un hueco ·· */

  var selector = null;      // el <dialog>; se crea la primera vez que hace falta
  var selVuelve = '';       // a qué botón vuelve el foco al cerrar

  function sinTocar(n) {
    n = num(n);
    return n === null ? '' : n === 0 ? 'tocado hoy' : n + plural(n, ' día', ' días') + ' sin tocar';
  }

  /* Lo que se puede poner en un hueco, por grupos, con lo que hay ahora en el panel. */
  function opcionesPlan(d) {
    var fr = obj(d.frentes), uni = obj(fr.universidad), grupos = [], estudio = [];
    lista(obj(uni.asignaturas).items).filter(esObj).forEach(function (a) {
      var n = num(a.enDias), nombre = txt(a.nombre);
      if (!nombre || (n !== null && n < 0)) return;   // lo ya examinado no se ofrece
      estudio.push({ titulo: nombre, frente: 'universidad', orden: n === null ? 1e6 : n,
        nota: n === null ? '' : n <= 31 ? 'examen ' + enDias(n) : 'examen en ' + Math.round(n / 7) + ' semanas' });
    });
    // Lo principal va detrás de los exámenes que ya están cerca y delante de los demás.
    var pr = obj(uni.principal);
    if (txt(pr.nombre)) estudio.push({ titulo: txt(pr.nombre), frente: 'universidad', orden: 30.5, nota: sinTocar(pr.diasSinTocar) });
    estudio.sort(function (a, b) { return a.orden - b.orden; });
    if (estudio.length) grupos.push({ nombre: 'Estudio', items: estudio });

    var proyectos = lista(obj(fr.proyectos).items).filter(function (x) { return esObj(x) && txt(x.nombre); }).map(function (x) {
      return { titulo: txt(x.nombre), frente: 'proyectos', nota: sinTocar(x.diasSinTocar) };
    });
    if (proyectos.length) grupos.push({ nombre: 'Proyectos', items: proyectos });

    var falta = faltaCompra();
    if (falta) {
      grupos.push({ nombre: 'Día a día', items: [{ titulo: 'Ir a comprar', frente: 'diaADia',
        nota: falta.nombres.length ? falta.nombres.length + ' por comprar' : '' }] });
    }

    // Lo que tiene fecha en AppListas: lo atrasado y lo del próximo mes, sin repetir títulos.
    var limite = Date.now() + 30 * 864e5, vistos = Object.create(null);
    var deListas = (tareasVivas(d) || []).filter(function (t) {
      var titulo = t.titulo.slice(0, 60);
      if (t.hecha || t.cuando > limite || vistos[titulo]) return false;
      vistos[titulo] = true;
      return true;
    }).slice(0, 8).map(function (t) {
      return { titulo: t.titulo.slice(0, 60), frente: t.frente, nota: t.atrasada ? 'atrasada' : cuandoCompra(t.cuando) };
    });
    if (deListas.length) grupos.push({ nombre: 'De tus listas', items: deListas });
    return grupos;
  }

  /* El día `iso` tal como está pintado (de esta semana o de la siguiente), o null. */
  function diaDelPlan(iso) {
    if (!pintado) return null;
    var sem = obj(pintado.semana), hoy = fecha(obj(pintado.hoy).fecha), huecos = huecosPlan();
    return diasDe(sem.dias, hoy, huecos).concat(diasDe(sem.siguiente, hoy, huecos))
      .filter(function (dia) { return dia.iso === iso; })[0] || null;
  }

  /* Al cerrar, el foco vuelve al hueco que se tocó (que se ha vuelto a pintar) o al botón «Cambiar». */
  function alCerrarSelector() { enfocarHueco(selVuelve); }

  /* Abre el selector para el hueco de `iso` (AAAA-MM-DD) y la franja `fr`. */
  function abrirSelector(iso, fr, desdeHoy) {
    var dia = diaDelPlan(iso), c = dia && dia[fr];
    if (!c || !c.hueco || dia.pasado || !planUsable()) return;
    if (!selector) {
      selector = h('dialog', { class: 'selector', 'aria-labelledby': 'sel-titulo' });
      document.body.appendChild(selector);
      // Tocar fuera de la hoja la cierra.
      selector.addEventListener('click', function (ev) { if (ev.target === selector) selector.close(); });
      selector.addEventListener('close', alCerrarSelector);
    }
    var clave = iso + '/' + fr, actual = huecosPlan()[clave] || null;
    var base = c.elegido ? c.base : c;   // lo que habría sin lo puesto a mano
    var propuesto = base && base.tipo !== 'libre' ? base.texto : '';
    selVuelve = desdeHoy ? 'noche-cambiar' : clave;

    function elegir(titulo, cual) {
      cambiarPlan({ hueco: clave, titulo: titulo, frente: cual, cuando: sello(actual && actual.modificado) });
      selector.close();
    }
    function opcion(o) {
      var puesta = !!actual && actual.frente === o.frente && actual.titulo === o.titulo;
      var b = h('button', { type: 'button', class: 'sel-op', 'data-frente': o.frente, 'aria-current': puesta ? 'true' : null },
        h('span', { class: 'sel-punto', 'aria-hidden': 'true' }),
        h('span', { class: 'sel-nombre' }, o.titulo),
        puesta ? h('span', { class: 'sel-nota' }, icono('check', 13), oculto('elegido')) : o.nota ? h('span', { class: 'sel-nota' }, o.nota) : null);
      b.addEventListener('click', function () { elegir(o.titulo, o.frente); });
      return h('li', null, b);
    }

    var ahora = c.tipo === 'libre' ? (c.elegido ? 'libre, porque lo dejaste así' : 'hueco libre')
      : c.texto + (c.elegido ? ' · elegido por ti' : c.regla ? ' · lo propone el panel' : c.detalle ? ' · ' + c.detalle : '');
    var cerrar = h('button', { type: 'button', class: 'sel-cerrar', 'aria-label': 'Cerrar' }, '×');
    cerrar.addEventListener('click', function () { selector.close(); });

    // Como los otros formularios de la página: sin «name» ni «action».
    var campo = h('input', { id: 'sel-campo', type: 'text', maxlength: 60, autocomplete: 'off', enterkeyhint: 'done',
      placeholder: 'Devolver un paquete', 'aria-describedby': 'sel-error' });
    var error = h('p', { class: 'conectar-error', id: 'sel-error', role: 'alert' });
    var form = h('form', { class: 'sel-otra' }, h('label', { for: 'sel-campo' }, 'Otra cosa'),
      h('div', { class: 'sel-linea' }, campo, h('button', { type: 'submit', class: 'boton' }, 'Poner')), error);
    campo.addEventListener('input', function () { error.textContent = ''; });
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var texto = campo.value.trim().replace(/\s+/g, ' ').slice(0, 60);
      if (!texto) { error.textContent = 'Escribe primero qué vas a hacer.'; campo.focus(); return; }
      elegir(texto, 'diaADia');
    });

    var pie = [];
    if (base && base.regla && !(actual && actual.frente === 'libre')) {
      pie.push(boton('Dejar el hueco libre', 'sel-accion', function () { elegir('', 'libre'); }));
    }
    if (actual) {
      pie.push(boton(propuesto ? 'Quitar lo que puse: vuelve «' + propuesto + '»' : 'Quitar lo que puse: vuelve a quedar libre', 'sel-accion', function () {
        cambiarPlan({ hueco: clave, quitar: true, cuando: sello(actual.modificado) });
        selector.close();
      }));
    }

    selector.textContent = '';
    anadir(selector, [
      h('div', { class: 'sel-cab' },
        h('div', null, h('h2', { id: 'sel-titulo' }, mayus(dia.nombre) + ' · ' + FRANJAS_PLAN[fr].toLowerCase()),
          h('p', { class: 'sel-ahora' }, 'Ahora: ' + ahora)),
        cerrar),
      opcionesPlan(pintado).map(function (g) {
        return h('section', { class: 'sel-grupo' }, h('h3', null, g.nombre), h('ul', null, g.items.map(opcion)));
      }),
      form,
      pie.length ? h('div', { class: 'sel-pie' }, pie) : null
    ]);
    selector.showModal();
    selector.scrollTop = 0;
  }

  /* ── El plan de estudio, en vivo ──
   *
   * El plan de cada cosa de Estudio (sus temas o pasos, para ir marcándolos) vive en otro
   * fichero del repositorio de la compra (RUTA_ESTUDIO) y se lee y se escribe con su misma
   * clave y del mismo modo: una cola de cambios, leer, aplicar y escribir diciendo qué versión
   * se leyó.
   *
   * El fichero: { version: 1, planes: { 'su-nombre': { items: { id: { texto, titulo, hecho,
   * orden, creado, modificado } } } } }. `titulo: true` es el rótulo de un bloque, sin casilla.
   * Reglas: nada se borra, se marca «borrado»; en cada línea gana el cambio más reciente; lo
   * que esta página no entiende se conserva; un fichero de una versión más nueva no se toca.
   */

  var RUTA_ESTUDIO = 'estudio.json';
  var COPIA_ESTUDIO = 'panel.copiaEstudio';   // localStorage: el último fichero leído, por si falla la red
  var COLA_ESTUDIO = 'panel.colaEstudio';     // localStorage: cambios hechos aquí que aún no han subido
  var ESTUDIO_MS = 2 * 60 * 1000;             // sin la pantalla de Estudio a la vista, cada cuánto se mira
  var MAX_TEXTO_PLAN = 200, MAX_LINEAS_PLAN = 300;
  var est = {
    activa: false,        // solo en la página alojada
    doc: null, sha: null, etiqueta: null, previa: null,
    cola: [],
    estado: 'cargando',   // 'cargando' | 'alDia' | 'sinConexion' | 'clave' | 'version' | 'ilegible'
    ocupada: false, otraVez: false, mirado: 0, firma: '',
    borradores: {}        // { 'su-nombre': { texto, base } }: planes con el editor abierto, lo escrito y lo que había al abrirlo
  };

  function estudioVacio() { return { version: 1, planes: {} }; }
  function validezEstudio(doc) {
    if (!esObj(doc) || typeof doc.version !== 'number') return 'ilegible';
    if (doc.version > 1) return 'version';
    return esObj(doc.planes) ? 'ok' : 'ilegible';
  }

  /*
   * Aplica al fichero un cambio de la cola (lo modifica). Devuelve false si ya no procede.
   *   { op: 'hecho', plan, id, hecho, cuando }       marcar o desmarcar una línea
   *   { op: 'plan', plan, lineas, vistos, cuando }   el plan entero tal como sale del editor:
   *        `lineas` = [{ id, texto, titulo, hecho? }] en su orden (`hecho` solo si se tocó) y
   *        `vistos` = las líneas que había al abrirlo: las que ya no están se dan por borradas.
   *        Lo que otro aparato añadió entretanto no estaba a la vista y se queda.
   */
  function aplicarEstudio(doc, c) {
    if (typeof c.plan !== 'string' || !/^[a-z0-9-]{1,60}$/.test(c.plan) || !ms(c.cuando)) return false;
    var p = doc.planes[c.plan];
    if (c.op === 'hecho') {
      var it = esObj(p) && esObj(p.items) && typeof c.id === 'string' ? p.items[c.id] : null;
      if (!esObj(it) || it.borrado === true || it.titulo === true || ms(it.modificado) >= ms(c.cuando)) return false;
      if ((it.hecho === true) === (c.hecho === true)) return false;
      it.hecho = c.hecho === true;
      it.modificado = c.cuando;
      return true;
    }
    if (c.op !== 'plan' || !Array.isArray(c.lineas)) return false;
    if (!esObj(p)) p = doc.planes[c.plan] = { items: {} };
    if (!esObj(p.items)) p.items = {};
    var cambia = false, puestas = {};
    c.lineas.slice(0, MAX_LINEAS_PLAN).forEach(function (l, i) {
      var texto = esObj(l) ? txt(l.texto).slice(0, MAX_TEXTO_PLAN) : '';
      if (!texto || typeof l.id !== 'string' || !l.id || puestas[l.id]) return;
      puestas[l.id] = true;
      var titulo = l.titulo === true, a = p.items[l.id];
      if (!esObj(a)) {
        p.items[l.id] = { texto: texto, titulo: titulo, hecho: !titulo && l.hecho === true, orden: i + 1, creado: c.cuando, modificado: c.cuando };
        cambia = true;
        return;
      }
      var hecho = !titulo && (tiene(l, 'hecho') ? l.hecho === true : a.hecho === true);
      if (a.texto === texto && (a.titulo === true) === titulo && (a.hecho === true) === hecho && a.orden === i + 1 && a.borrado !== true) return;
      a.texto = texto;
      a.titulo = titulo;
      a.hecho = hecho;
      a.orden = i + 1;
      delete a.borrado;
      a.modificado = c.cuando;
      cambia = true;
    });
    lista(c.vistos).forEach(function (id) {
      var a = typeof id === 'string' ? p.items[id] : null;
      if (puestas[id] || !esObj(a) || a.borrado === true) return;
      a.borrado = true;
      a.modificado = c.cuando;
      cambia = true;
    });
    return cambia;
  }

  /* El fichero tal como se enseña: lo último leído con los cambios de la cola ya puestos. */
  function vistaEstudio() {
    var v = copiaDe(est.doc || estudioVacio());
    est.cola.forEach(function (c) { aplicarEstudio(v, c); });
    return v;
  }

  /* Las líneas de un plan, en su orden: [{ id, texto, titulo, hecho, modificado }]. */
  function planDe(clave) {
    if (!est.activa) return [];
    var p = obj(vistaEstudio().planes[clave]), items = obj(p.items);
    return Object.keys(items).map(function (id) {
      var a = items[id];
      if (!esObj(a) || a.borrado === true || !txt(a.texto)) return null;
      return { id: id, texto: txt(a.texto).slice(0, MAX_TEXTO_PLAN), titulo: a.titulo === true, hecho: a.titulo !== true && a.hecho === true,
        orden: num(a.orden) || 0, creado: ms(a.creado), modificado: txt(a.modificado) };
    }).filter(Boolean).sort(function (a, b) { return a.orden - b.orden || a.creado - b.creado || a.texto.localeCompare(b.texto, 'es'); });
  }
  /* Cuántas cosas tiene un plan y cuántas están hechas (los rótulos de bloque no cuentan). */
  function cuentaPlan(clave) {
    var cosas = planDe(clave).filter(function (it) { return !it.titulo; });
    return { total: cosas.length, hechas: cosas.filter(function (it) { return it.hecho; }).length };
  }

  function guardarColaEstudio() { guardar(COLA_ESTUDIO, JSON.stringify(est.cola)); }

  /* Un cambio hecho aquí: se ve al instante y sube en cuanto se pueda. */
  function cambiarEstudio(c) {
    est.cola.push(c);
    guardarColaEstudio();
    repintarEstudio();
    sincronizarEstudio();
  }

  /* Trae lo que haya en GitHub y sube la cola. Nunca rechaza. */
  function sincronizarEstudio() {
    var clave = leer(CLAVE_VIVO);
    if (!est.activa || !clave) return Promise.resolve();
    if (est.ocupada) { est.otraVez = true; return Promise.resolve(); }
    est.ocupada = true;
    est.mirado = Date.now();
    return pasadaEstudio(clave, 4).then(function (estado) {
      est.ocupada = false;
      if (leer(CLAVE_VIVO) !== clave) return;   // entretanto se ha olvidado o cambiado la clave
      est.estado = estado;
      repintarEstudio();
      if (est.otraVez) { est.otraVez = false; return sincronizarEstudio(); }
    });
  }

  /* Leer, aplicar la cola y escribir; si hay choque, otra vez. Resuelve con el estado en que queda. */
  function pasadaEstudio(clave, intentos) {
    return leerVivo(RUTA_ESTUDIO, clave, est.etiqueta, validezEstudio, true).then(function (r) {
      if (r.fallo) return r.fallo === 'temporal' ? 'sinConexion' : r.fallo;
      // Justo después de escribir, GitHub puede servir todavía lo anterior (o decir que el fichero
      // recién creado no existe): no se le hace caso.
      var atrasada = r.doc && est.previa && r.sha === est.previa.sha && Date.now() < est.previa.hasta;
      if (r.falta && !est.sha) {
        est.doc = estudioVacio();
      } else if (r.doc && !atrasada) {
        est.doc = r.doc;
        est.sha = r.sha;
        est.etiqueta = r.etiqueta;
        guardar(COPIA_ESTUDIO, JSON.stringify(r.doc));
      }
      if (!est.doc) return 'sinConexion';
      if (!est.cola.length) return 'alDia';

      var n = est.cola.length, nuevo = copiaDe(est.doc), cambia = false, leido = est.sha;
      est.cola.forEach(function (c) { if (aplicarEstudio(nuevo, c)) cambia = true; });
      function hecho() {
        est.cola = est.cola.slice(n);   // mientras subía se ha podido apuntar algo más
        guardarColaEstudio();
        return est.cola.length && intentos > 1 ? pasadaEstudio(clave, intentos - 1) : 'alDia';
      }
      if (!cambia) return hecho();
      return escribirVivo(RUTA_ESTUDIO, clave, nuevo, leido, 'Estudio: cambio desde el panel').then(function (w) {
        if (w.sha) {
          est.previa = leido ? { sha: leido, hasta: Date.now() + 30000 } : null;
          est.doc = nuevo;
          est.sha = w.sha;
          est.etiqueta = null;
          guardar(COPIA_ESTUDIO, JSON.stringify(nuevo));
          return hecho();
        }
        if (w.fallo === 'choque') {
          est.etiqueta = null;   // hay que leer de nuevo sí o sí
          return intentos > 1 ? pasadaEstudio(clave, intentos - 1) : 'sinConexion';
        }
        return w.fallo === 'temporal' ? 'sinConexion' : w.fallo;
      });
    });
  }

  /* El plan o las incidencias han cambiado: se repinta Estudio, por fuera y por dentro. Sin cambios, no se toca nada. */
  function repintarEstudio() {
    if (!det.datos) return;
    var firma = JSON.stringify([est.activa ? vistaEstudio().planes : 0, est.estado, est.cola.length, leer(CLAVE_VIVO) ? 1 : 0,
      Object.keys(incid.repos).sort().map(function (k) { var r = incid.repos[k]; return [k, r.estado, r.items, r.estado === 'alDia' ? 0 : Math.floor(r.cuando / 60000)]; })]);
    if (firma === est.firma) return;
    est.firma = firma;
    // Las casillas del plan se vuelven a crear: la que tenía el foco lo recupera.
    var activo = document.activeElement;
    var foco = activo && activo.getAttribute && activo.getAttribute('data-plan-id');
    var enPie = !foco && activo && activo.closest && !!activo.closest('#det-plan-cuerpo .plan-pie');
    pintarUniversidad(det.datos, det.hoy);
    pintarDetalle(det.datos, det.hoy);
    if (foco) {
      var casillas = document.querySelectorAll('#det-plan-cuerpo [data-plan-id]');
      for (var i = 0; i < casillas.length; i++) if (casillas[i].getAttribute('data-plan-id') === foco) { casillas[i].focus({ preventScroll: true }); break; }
    } else if (enPie) {
      var b = document.querySelector('#det-plan-cuerpo .plan-pie button');
      if (b) b.focus({ preventScroll: true });
    }
  }

  function iniciarEstudio() {
    est.activa = true;
    try { var cola = JSON.parse(leer(COLA_ESTUDIO)); if (Array.isArray(cola)) est.cola = cola.filter(esObj); } catch (e) { /* cola ilegible: se empieza sin ella */ }
    try { var doc = JSON.parse(leer(COPIA_ESTUDIO)); if (validezEstudio(doc) === 'ok') est.doc = doc; } catch (e) { /* sin copia */ }
    sincronizarEstudio();
  }

  /* Deja el plan de estudio como si este dispositivo nunca se hubiera conectado. */
  function olvidarEstudio() {
    borrar(COPIA_ESTUDIO);
    borrar(COLA_ESTUDIO);
    est.doc = null;
    est.sha = null;
    est.etiqueta = null;
    est.previa = null;
    est.cola = [];
    est.estado = 'cargando';
    est.firma = '';
    est.borradores = {};
  }

  /* ── Las incidencias (issues) de GitHub ──
   *
   * Lo que lleva sus tareas como incidencias de un repositorio dice cuál en los datos del
   * panel (`issues: 'dueño/repositorio'`). La lista se pide a GitHub con la clave de solo
   * lectura, que tiene que llegar también a ese repositorio; aquí solo se lee. Se guarda la
   * última lista por si falla la red.
   */

  var COPIA_ISSUES = 'panel.copiaIssues';   // localStorage: { 'dueño/repositorio': { cuando, items } }
  var ISSUES_MS = 5 * 60 * 1000;            // con la página a la vista, cada cuánto se vuelven a pedir
  var ISSUES_VISTAS_MS = 60 * 1000;         // y con esa lista en pantalla
  var incid = {
    activa: false,   // solo en la página alojada
    repos: {},       // { repo: { items, cuando, estado: 'cargando' | 'alDia' | 'sinConexion' | 'clave', etiqueta, pedido, ocupada } }
    abiertos: {}     // grupos con sus «cerrados» desplegados
  };

  /* De lo que da GitHub, lo que se enseña. Devuelve null si no es una incidencia. */
  function unaIssue(x) {
    if (!esObj(x) || tiene(x, 'pull_request')) return null;   // GitHub mezcla las «pull requests» con las incidencias
    var n = num(x.number), titulo = txt(x.title), hito = obj(x.milestone), url = txt(x.html_url);
    if (n === null || !titulo) return null;
    return { n: n, titulo: titulo.slice(0, 200), abierta: x.state !== 'closed',
      etiquetas: lista(x.labels).map(function (l) { return (txt(obj(l).name) || txt(l)).slice(0, 40); }).filter(Boolean).slice(0, 8),
      hito: txt(hito.title).slice(0, 120), hitoN: num(hito.number),
      url: /^https:\/\/github\.com\//.test(url) ? url : '' };
  }

  /*
   * Pide todas las incidencias de un repositorio (abiertas y cerradas). Nunca rechaza; resuelve con
   *   { igual: true }            no han cambiado desde `etiqueta`
   *   { items, etiqueta }        la lista
   *   { fallo: 'clave' | 'temporal' }
   */
  function leerIssues(repo, clave, etiqueta) {
    var todas = [];
    function pagina(n) {
      var cab = cabecerasVivo(clave);
      if (n === 1 && etiqueta) cab['If-None-Match'] = etiqueta;
      return fetch(API + '/repos/' + repo + '/issues?state=all&sort=created&direction=asc&per_page=100&page=' + n,
        { cache: 'no-store', headers: cab }).then(function (r) {
        if (r.status === 304) return { igual: true };
        if (r.status !== 200) return { fallo: tipoFallo(r) };
        return r.json().then(function (j) {
          if (!Array.isArray(j)) return { fallo: 'temporal' };
          todas = todas.concat(j);
          if (j.length === 100 && n < 5) return pagina(n + 1);
          // Con más de una página, la etiqueta de la primera no dice si han cambiado las demás.
          return { items: todas.map(unaIssue).filter(Boolean), etiqueta: n === 1 ? r.headers.get('ETag') : null };
        });
      });
    }
    return pagina(1).catch(function () { return { fallo: 'temporal' }; });
  }

  /* Lo que se sabe de un repositorio; la primera vez, lo que quedó guardado en este dispositivo. */
  function repoIssues(repo) {
    if (!incid.repos[repo]) {
      var copia = null;
      try { copia = obj(JSON.parse(leer(COPIA_ISSUES)))[repo]; } catch (e) { /* sin copia */ }
      copia = obj(copia);
      incid.repos[repo] = { items: Array.isArray(copia.items) ? copia.items.filter(esObj) : null, cuando: num(copia.cuando) || 0,
        estado: 'cargando', etiqueta: null, pedido: 0, ocupada: false };
    }
    return incid.repos[repo];
  }

  function guardarIssues() {
    var copia = {};
    Object.keys(incid.repos).forEach(function (k) {
      var r = incid.repos[k];
      if (r.items) copia[k] = { cuando: r.cuando, items: r.items };
    });
    guardar(COPIA_ISSUES, JSON.stringify(copia));
  }

  /* Pide las incidencias de lo que las tenga, si toca: más a menudo con su lista en pantalla. */
  function sincronizarIssues() {
    var clave = leer(CLAVE);
    if (!incid.activa || !clave || !det.datos) return;
    cosasEstudio(det.datos).forEach(function (c) {
      if (!c.repo) return;
      var r = repoIssues(c.repo), aLaVista = pantalla === 'estudio' && det.actual && det.actual.clave === c.clave;
      if (r.ocupada || Date.now() - r.pedido < (aLaVista ? ISSUES_VISTAS_MS : ISSUES_MS)) return;
      r.ocupada = true;
      r.pedido = Date.now();
      leerIssues(c.repo, clave, r.items ? r.etiqueta : null).then(function (res) {
        r.ocupada = false;
        if (leer(CLAVE) !== clave || incid.repos[c.repo] !== r) return;   // entretanto se han olvidado las claves
        if (res.items) {
          r.items = res.items;
          r.etiqueta = res.etiqueta;
        }
        if (res.items || res.igual) {
          r.cuando = Date.now();
          r.estado = 'alDia';
          guardarIssues();
        } else {
          r.estado = res.fallo === 'clave' ? 'clave' : 'sinConexion';
        }
        repintarEstudio();
      });
    });
  }

  function olvidarIssues() {
    borrar(COPIA_ISSUES);
    incid.repos = {};
    incid.abiertos = {};
  }

  /* ── Versión nueva ──
   *
   * Una página que se queda abierta sigue con el programa con el que se abrió: refresca sus
   * datos, no su código. Por eso mira de vez en cuando si lo publicado ha cambiado y, si es
   * así, se recarga sola en un momento en que no moleste.
   *
   * - No hay número de versión que mantener: se compara lo publicado con lo que está en
   *   marcha. Del programa se sabe seguro (es su propio texto); de la página y de los
   *   estilos se toma la copia que guarda el navegador, que es la que usó al abrir.
   * - Un cambio solo cuenta si se ve dos veces seguidas (una publicación a medias no vale).
   * - No se recarga con algo a medio escribir, con el selector abierto, con cambios por
   *   subir ni mientras se está usando la página.
   * - Si tras recargar el navegador sigue con el programa de antes (se lo ha guardado), no
   *   se entra en bucle: se reintenta una vez más pasado un rato y, si no, se avisa en el pie.
   */

  var FUENTE = programaDelPanel.toString();   // el texto de este programa, tal como está en marcha
  var RECARGA = 'panel.recarga';              // sessionStorage: por qué versión se recargó, cuándo y dónde estaba la vista
  var MIRAR_MS = 10 * 60 * 1000;              // con la página a la vista (o al volver a ella), cada cuánto se mira si hay versión nueva
  var CONFIRMAR_MS = 4 * 1000;                // un cambio se vuelve a mirar antes de creérselo
  var QUIETO_MS = 30 * 1000;                  // tanto tiempo sin tocar la página: se puede recargar a la vista
  var RECIEN_MS = 8 * 1000;                   // recién vuelto a la página y sin tocarla aún: también
  var REINTENTO_MS = 15 * 60 * 1000;          // por la misma versión no se vuelve a recargar antes de este tiempo
  /* Solo en la página de pruebas: ?prisa=1 acorta las esperas para poder verlo en segundos. */
  if (API !== 'https://api.github.com' && new URLSearchParams(window.location.search).get('prisa')) {
    MIRAR_MS = 3000; CONFIRMAR_MS = 1000; QUIETO_MS = 3000; RECIEN_MS = 1500; REINTENTO_MS = 12000;
  }

  var version = {
    base: null,        // la página, el programa y los estilos tal como los tenía el navegador al abrir
    vista: '',         // huella de lo publicado, si se ha visto distinto una vez
    pendiente: '',     // la misma huella, cuando ya se ha visto dos veces: toca recargar
    mirando: false,
    mirado: 0,         // cuándo se miró por última vez
    visible: Date.now(),   // cuándo se puso la página a la vista por última vez
    tocada: 0,         // cuándo se tocó, se tecleó o se movió la página por última vez
    gesto: 0,          // lo mismo, sin contar los movimientos que hace la propia página
    recien: null,      // si esta carga viene de una recarga automática: su nota
    aviso: ''          // qué dice ahora el pie: '', 'espera', 'atasco' o 'hecho'
  };

  function leerRecarga() {
    try {
      var o = JSON.parse(window.sessionStorage.getItem(RECARGA));
      return esObj(o) && typeof o.id === 'string' ? o : null;
    } catch (e) { return null; }
  }
  function guardarRecarga(o) {
    try { window.sessionStorage.setItem(RECARGA, JSON.stringify(o)); return true; } catch (e) { return false; }
  }

  /* Un número corto que cambia si cambia el texto. Solo para reconocer una versión ya vista. */
  function huella(texto) {
    var n = 2166136261;
    for (var i = 0; i < texto.length; i++) { n ^= texto.charCodeAt(i); n = Math.imul(n, 16777619); }
    return texto.length + '-' + (n >>> 0).toString(16);
  }

  /* Los tres ficheros de la página, en este orden: la página, el programa y los estilos.
     cache: 'force-cache' da la copia del navegador; 'no-cache' pregunta siempre al servidor
     y deja la respuesta guardada, para que la recarga la encuentre. */
  function traerPagina(cache) {
    return Promise.all([window.location.pathname, 'panel.js', 'panel.css'].map(function (ruta) {
      return fetch(ruta, { cache: cache }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      }).then(function (texto) {
        if (!texto) throw new Error('vacío');
        return texto;
      });
    }));
  }
  function conBase() {
    if (version.base) return Promise.resolve(version.base);
    return traerPagina('force-cache').then(function (base) { version.base = base; return base; });
  }

  /* La huella de lo publicado si es distinto de lo que está en marcha; '' si es lo mismo. */
  function distinta(publicado) {
    var base = version.base;
    var igual = publicado[1].indexOf(FUENTE) !== -1 && publicado[0] === base[0] && publicado[2] === base[2];
    return igual ? '' : huella(publicado.join('\n'));
  }

  function avisoVersion(tipo, texto, accion) {
    var n = porId('pie-version');
    if (!n || version.aviso === tipo) return;
    version.aviso = tipo;
    n.textContent = '';
    n.hidden = !tipo;
    if (tipo) anadir(n, [h('span', null, texto), accion ? boton(accion, 'enlace', function () { recargar(true); }) : null]);
  }

  function mirarVersion() {
    if (version.mirando || document.visibilityState !== 'visible') return;
    version.mirando = true;
    version.mirado = Date.now();
    conBase().then(function () { return traerPagina('no-cache'); }).then(function (publicado) {
      var id = distinta(publicado);
      if (!id) {
        version.vista = ''; version.pendiente = '';
        if (version.recien) {
          var f = new Date(version.recien.cuando);
          version.recien.dicho = true;
          guardarRecarga(version.recien);
          version.recien = null;
          version.aviso = '';
          avisoVersion('hecho', 'Versión nueva del panel cargada a las ' + dos(f.getHours()) + ':' + dos(f.getMinutes()) + '.');
        } else if (version.aviso !== 'hecho') avisoVersion('');
        return;
      }
      version.recien = null;
      if (id !== version.vista) {          // primera vez que se ve: se mira otra vez antes de creérselo
        version.vista = id; version.pendiente = '';
        window.setTimeout(mirarVersion, CONFIRMAR_MS);
        return;
      }
      version.pendiente = id;
      intentarRecarga();
    }).catch(function () {
      // Sin red (pasa al volver a la página en el móvil) o a medio publicar: se mira otra vez en un minuto.
      version.mirado = Date.now() - MIRAR_MS + Math.min(60 * 1000, MIRAR_MS);
    }).then(function () { version.mirando = false; });
  }

  /* ¿Hay algo que una recarga estropearía, o alguien usando la página? */
  function sePuedeRecargar() {
    if (document.querySelector('dialog[open]') || compra.cola.length || plan.cola.length || est.cola.length) return false;
    if (Object.keys(est.borradores).length) return false;
    var campos = document.querySelectorAll('input, textarea');
    for (var i = 0; i < campos.length; i++) {
      if (!/^(checkbox|radio|hidden|button|submit)$/.test(campos[i].type) && campos[i].value) return false;
    }
    if (document.visibilityState !== 'visible') return true;      // nadie la está mirando
    var ahora = Date.now();
    if (ahora - version.tocada >= QUIETO_MS) return true;
    return version.tocada < version.visible && ahora - version.visible < RECIEN_MS;
  }

  /* Recarga la página apuntando por qué versión, para no repetirlo, y dónde estaba la vista.
     Sin poder apuntarlo no se recarga sola (no habría forma de saber que ya se intentó);
     a mano, sí. Devuelve si ha recargado. */
  function recargar(aMano) {
    var antes = leerRecarga();
    var id = version.pendiente || version.vista || 'a mano';
    var nota = { id: id, cuando: Date.now(), y: Math.round(window.scrollY || 0), veces: antes && antes.id === id ? (antes.veces || 1) + 1 : 1 };
    var apuntada = guardarRecarga(nota);
    if (!apuntada && !aMano) return false;
    if (apuntada) {
      try { window.history.scrollRestoration = 'manual'; } catch (e) { /* la vista la recolocará el navegador */ }
    }
    window.location.reload();
    return true;
  }

  function intentarRecarga() {
    if (!version.pendiente) return;
    var antes = leerRecarga();
    if (antes && antes.id === version.pendiente && (antes.veces >= 2 || Date.now() - antes.cuando < REINTENTO_MS)) {
      // Ya se recargó por esta versión y el navegador ha vuelto a traer la de antes: no se insiste.
      avisoVersion('atasco', 'Hay una versión nueva del panel, pero este navegador aún guarda la anterior.', 'Probar otra vez');
      return;
    }
    if (sePuedeRecargar() && recargar(false)) return;
    avisoVersion('espera', 'Hay una versión nueva del panel. Se cargará sola cuando dejes de usarlo.', 'Cargarla ahora');
  }

  /* Tras una recarga automática, la vista vuelve a donde estaba (cuando la página ya es así de larga). */
  function recolocar(y) {
    var desde = Date.now(), esperas = [0, 150, 400, 900, 1800, 3000];
    function fin() { try { window.history.scrollRestoration = 'auto'; } catch (e) { /* nada que devolver */ } }
    function probar() {
      if (version.gesto > desde) return fin();        // ya la está moviendo él
      var tope = document.documentElement.scrollHeight - window.innerHeight;
      if (tope >= y) { window.scrollTo(0, y); return fin(); }
      if (esperas.length) window.setTimeout(probar, esperas.shift()); else fin();
    }
    probar();
  }

  function iniciarVersion() {
    if (!window.fetch || !window.Promise || !Math.imul) return;
    anadir(porId('pie-fuentes').parentNode, h('p', { class: 'pie-version', id: 'pie-version', role: 'status', hidden: true }));

    var nota = leerRecarga();
    if (nota && !nota.dicho && Date.now() - nota.cuando < 60 * 1000) {
      version.recien = nota;
      if (nota.y > 0) recolocar(nota.y);
    } else {
      try { window.history.scrollRestoration = 'auto'; } catch (e) { /* ya lo está */ }
    }

    function tocar(ev) {
      version.tocada = Date.now();
      if (ev.type !== 'scroll') version.gesto = version.tocada;
    }
    ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(function (nombre) {
      document.addEventListener(nombre, tocar, { capture: true, passive: true });
    });

    function alCambiarVista() {
      if (document.visibilityState === 'visible') {
        version.visible = Date.now();
        if (version.pendiente) intentarRecarga();
        // Aunque haya una recarga pendiente se sigue mirando: lo publicado puede haber vuelto a cambiar.
        if ((version.vista && !version.pendiente) || Date.now() - version.mirado >= MIRAR_MS) mirarVersion();
      } else if (version.pendiente) intentarRecarga();     // al irse de la página: nadie mira
    }
    document.addEventListener('visibilitychange', alCambiarVista);
    window.addEventListener('pageshow', function (ev) { if (ev.persisted) alCambiarVista(); });
    window.setInterval(function () {
      if (version.pendiente) intentarRecarga();
      if (Date.now() - version.mirado >= MIRAR_MS) mirarVersion();
    }, Math.min(5000, MIRAR_MS));

    // La copia del navegador se toma ya, antes de que ninguna mirada la renueve.
    conBase().catch(function () { /* sin red y sin copia: se tomará en la primera mirada */ });
    // Recién abierta, la página trae lo último: la primera mirada va al cabo de un rato (una visita
    // corta no gasta nada). Tras una recarga automática sí se mira enseguida, para confirmarla.
    version.mirado = version.recien ? Date.now() - MIRAR_MS + Math.min(3000, MIRAR_MS) : Date.now();
  }

  /* ── Arranque ── */

  /* De dónde salen los datos: 'incrustado', 'github' o 'local'. */
  function modo() {
    if (esObj(window.PANEL_DATOS)) return 'incrustado';
    var alojada = /\.github\.io$/.test(window.location.hostname);
    var forzado = new URLSearchParams(window.location.search).get('modo') === 'github';   // solo para pruebas
    return alojada || forzado ? 'github' : 'local';
  }

  /* La página de pruebas es idéntica a la de verdad: que se note, para que nadie
     pegue en ella una clave de verdad (no llegaría a GitHub). */
  function avisarDePruebas() {
    if (API === 'https://api.github.com') return;
    document.body.insertBefore(
      h('p', { class: 'aviso-pruebas', role: 'note' },
        'Página de pruebas: habla con un servidor de este ordenador, no con GitHub. No pegues aquí tus claves de verdad.'),
      document.body.firstChild);
  }

  function iniciar() {
    avisarDePruebas();
    iniciarMenu();
    var m = modo();
    if (m === 'incrustado') mostrar(window.PANEL_DATOS);
    else if (m === 'github') iniciarGitHub();
    else iniciarLocal();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
