/*
 * Panel personal: pinta un JSON en la página.
 *
 * - Datos, por este orden (ver «Carga y arranque», al final):
 *     1. window.PANEL_DATOS, si existe (página empaquetada en un solo fichero).
 *     2. Página alojada en GitHub Pages: el JSON se lee de un repositorio privado con
 *        una clave de solo lectura que se pega una vez en cada dispositivo.
 *     3. En local: fetch de ../datos/panel.json; ?datos=nombre carga ../datos/nombre.json.
 * - Todo lo que viene de los datos se escribe como nodo de texto o atributo
 *   (nunca innerHTML): los textos salen de notas personales.
 * - Cualquier campo puede faltar: se pinta «—» o el estado «sin conectar».
 */
(function () {
  'use strict';

  /* De dónde lee los datos la página alojada: repositorio privado y fichero dentro de él. */
  var REPO_DATOS = 'NGutierrez9/panel-datos';
  var RUTA_DATOS = 'datos/panel.json';

  var DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
  var DIAS_ABR = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
  var LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
    'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var MESES_ABR = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  var FRENTES = { universidad: 'Universidad', deporte: 'Deporte', proyectos: 'Proyectos', diaADia: 'Día a día' };
  // Tipos de franja de la semana, en el orden de la leyenda.
  var TIPOS = { universidad: 'Universidad', deporte: 'Deporte', proyectos: 'Proyectos', diaADia: 'Día a día', trabajo: 'Trabajo', libre: 'Hueco libre' };
  var FRANJAS = [['manana', 'Mañana'], ['jornada', 'Jornada'], ['tarde', 'Tarde'], ['noche', 'Noche']];
  var ESTADOS = { hecho: 'hecho', previsto: 'previsto', 'sin-dato': 'sin dato del reloj', 'no-hecho': 'no hecho' };
  var FUENTES = [['garmin', 'Garmin'], ['vault', 'Notas'], ['appListas', 'AppListas']];

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var ICONOS = {
    check: [['polyline', { points: '20 6 9 17 4 12' }]],
    aviso: [['path', { d: 'M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z' }],
      ['line', { x1: 12, y1: 9, x2: 12, y2: 13 }], ['line', { x1: 12, y1: 17, x2: 12.01, y2: 17 }]],
    luna: [['path', { d: 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z' }]]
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
    return n <= 13 ? 'en ' + n + ' días' : '≈' + Math.round(n / 7) + ' sem';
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
    var titulo = porId('titulo-fecha');
    if (titulo) titulo.textContent = hoy ? mayus(DIAS[hoy.dds]) + ' ' + hoy.d + ' de ' + MESES[hoy.m] : 'Sin fecha';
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
    var noche = esObj(d.estaNoche) ? d.estaNoche : null;

    // El hueco libre que desemboca en «Esta noche»: el que empieza a su hora o, si no, el último.
    var libres = bloques.filter(function (b) { return b.tipo === 'libre'; });
    var hueco = (noche && libres.filter(function (b) { return b.desde === noche.desde; })[0]) ||
      libres[libres.length - 1] || null;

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
    var ul = poner('hoy-bloques', filas);
    if (ul) ul.hidden = !filas.length;

    // Esta noche: recomendación (tarjeta de color) o «Noche libre» (borde discontinuo).
    var caja = porId('esta-noche');
    if (!caja) return;
    caja.textContent = '';
    var horario = (noche && rango(noche.desde, noche.hasta)) || (hueco && rango(hueco.desde, hueco.hasta)) || '';
    anadir(caja, h('div', { class: 'noche-cab' }, h('h3', null, 'Esta noche'),
      horario ? h('span', null, horario) : null));
    if (noche) {
      caja.className = 'noche';
      caja.setAttribute('data-frente', frente(noche.frente));
      var titulo = [txt(noche.titulo), txt(noche.detalle)].filter(Boolean).join(' — ') || '—';
      anadir(caja, h('p', { class: 'noche-titulo' }, titulo));
      var motivo = txt(noche.motivo);
      if (motivo || noche.origen === 'regla') {
        anadir(caja, h('div', { class: 'noche-pie' },
          motivo ? h('p', { class: 'noche-motivo' }, motivo) : null,
          noche.origen === 'regla'
            ? h('span', { class: 'noche-origen', title: 'Elegido con una regla simple, sin inteligencia artificial' }, 'regla simple')
            : null));
      }
    } else {
      caja.className = 'noche libre';
      caja.removeAttribute('data-frente');
      anadir(caja, h('p', { class: 'noche-titulo' }, hueco ? 'Noche libre' : 'Sin hueco esta noche'));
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

  function pintarPendientes(d) {
    var items = lista(d.pendientes).filter(esObj);
    var n = poner('pend-n', String(items.length), oculto(plural(items.length, ' pendiente', ' pendientes')));
    if (n) n.hidden = !items.length;
    poner('pend-lista', items.length ? items.map(function (p) {
      var etq = txt(p.etiqueta) || (tiene(FRENTES, p.frente) ? FRENTES[p.frente] : '');
      return h('li', { 'data-frente': frente(p.frente) },
        etq ? h('span', { class: 'etq', title: etq }, h('span', null, etq)) : null,
        recorte(txt(p.texto) || '—', 'pend-texto'));
    }) : h('li', { class: 'vacio' }, 'Nada pendiente'));
  }

  /* ───────── Mini-fichas (móvil) ───────── */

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

    var dd = obj(fr.diaADia);
    if (dd.conectado === true) ficha('diaadia', String(lista(dd.items).length), '', 'en listas');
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
      hecho: x.hecho, previsto: x.previsto === true, sinDato: x.sinDato === true
    };
    c.clave = [c.tipo, c.texto, c.detalle, c.horas].join('|');
    return c;
  }

  /* Estado de una franja. «hecho: false» solo cuenta como «no hecho» en días ya pasados. */
  function estadoDe(c, pasado) {
    if (c.tipo === 'libre') return 'libre';
    if (c.hecho === true) return 'hecho';
    if (c.sinDato) return 'sin-dato';
    if (c.previsto) return 'previsto';
    if (c.hecho === false && pasado) return 'no-hecho';
    return 'normal';
  }

  /* Una celda de la semana (sirve para la rejilla de PC y para la lista del móvil). */
  function celda(c, cuando, nombreFranja, pasado, extra, estrecha) {
    var estado = estadoDe(c, pasado), dicho = ESTADOS[estado];
    var segundo = c.detalle || c.horas;
    var titulo = mayus(cuando) + ' · ' + nombreFranja.toLowerCase() + ': ' + c.texto +
      (segundo ? ' · ' + segundo : '') + (dicho ? ' (' + dicho + ')' : '');
    return h('div', { class: 'celda t-' + c.tipo + ' e-' + estado + (pasado ? ' pasada' : '') + (extra ? ' ' + extra : ''), title: titulo },
      oculto(mayus(cuando) + ', ' + nombreFranja.toLowerCase() + ': '),
      h('span', { class: 'c-texto' },
        estado === 'hecho' ? icono('check', 11) : null,
        estado === 'no-hecho' ? h('span', { class: 'c-marca', 'aria-hidden': 'true' }, '×') : null,
        h('span', null, c.texto),
        estado === 'sin-dato' ? h('span', { class: 'c-marca', 'aria-hidden': 'true' }, '?') : null),
      segundo ? h('span', { class: 'c-detalle' }, !c.detalle && estrecha ? c.horasCortas : segundo) : null,
      dicho ? oculto(', ' + dicho) : null);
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

  function pintarSemana(d, hoy) {
    var dias = lista(obj(d.semana).dias).filter(esObj).slice(0, 7).map(function (x, i) {
      var f = fecha(x.fecha);
      return {
        f: f,
        letra: f ? LETRAS[f.dds] : LETRAS[i],
        numero: f ? String(f.d) : '',
        nombre: f ? DIAS[f.dds] + ' ' + f.d : 'día ' + (i + 1),
        hoy: !!(f && hoy && f.n === hoy.n),
        pasado: !!(f && hoy && f.n < hoy.n),
        finde: !!f && f.dds >= 5,
        manana: franja(x.manana), jornada: franja(x.jornada), tarde: franja(x.tarde), noche: franja(x.noche)
      };
    });

    var rej = poner('sem-rejilla'), lst = poner('sem-lista'), trabajo = poner('sem-trabajo');
    poner('sem-leyenda');
    poner('sem-rango', dias.length ? rangoFechas(dias[0].f, dias[dias.length - 1].f) : '');
    if (!rej || !lst) return;
    if (!dias.length) {
      rej.hidden = true;
      if (trabajo) trabajo.hidden = true;
      anadir(lst, h('li', { class: 'vacio' }, 'Sin datos de la semana'));
      lst.classList.add('siempre');
      return;
    }
    rej.hidden = false;
    lst.classList.remove('siempre');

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
      var col = i + 2;
      // Mañana y tarde libres sin jornada (fin de semana, festivo): un solo hueco de arriba abajo.
      var corrido = !dia.jornada && dia.manana && dia.tarde && dia.manana.tipo === 'libre' && dia.tarde.tipo === 'libre';
      if (corrido) {
        anadir(rej, colocar(celda(dia.manana, dia.nombre, 'Mañana y tarde', dia.pasado), col, 2, 1, 3));
      } else {
        if (dia.manana) anadir(rej, colocar(celda(dia.manana, dia.nombre, 'Mañana', dia.pasado), col, 2));
        if (dia.tarde) anadir(rej, colocar(celda(dia.tarde, dia.nombre, 'Tarde', dia.pasado), col, 4));
      }
      if (dia.noche) {
        anadir(rej, colocar(celda(dia.noche, dia.nombre, 'Noche', dia.pasado, 'c-noche' + (dia.hoy ? ' es-hoy' : '')), col, 5));
      }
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
            ? celda(dia[fr[0]], dia.nombre, fr[1], dia.pasado, fr[0] === 'noche' ? 'c-noche' : '')
            : h('span', { class: 'celda vacia', 'aria-hidden': 'true' }, '—');
        })));
    });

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

    // Leyenda: solo los colores y marcas que aparecen esta semana.
    var tipos = {}, estados = {};
    dias.forEach(function (dia) {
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
    poner('sem-leyenda', ley);
  }

  /* ───────── Lo que viene ───────── */

  function pintarLoQueViene(d, hoy) {
    var v = obj(d.loQueViene), conectado = v.conectado === true;
    tenue('viene-cuerpo', !conectado);
    if (!conectado) {
      poner('viene-nota');
      poner('viene-cuerpo', sinConectar(v.motivo, v.error));
      return;
    }
    var items = lista(v.items).filter(esObj).map(function (x) {
      var f = fecha(x.fecha), en = num(x.enDias);
      if (en === null && f && hoy) en = f.n - hoy.n;
      return { f: f, en: en, texto: txt(x.texto) || '—', frente: frente(x.frente) };
    });
    items.sort(function (a, b) { return (a.f ? a.f.n : Infinity) - (b.f ? b.f.n : Infinity); });

    var piezas = [];
    if (hoy) {
      // Tira de 14 días con un punto en los que tienen algo.
      var tira = [];
      for (var k = 0; k < 14; k++) {
        var f = deDias(hoy.n + k);
        var toca = items.filter(function (it) { return it.f && it.f.n === f.n; })[0];
        tira.push(h('li', { class: (k === 0 ? 'es-hoy' : '') + (f.dds >= 5 ? ' finde' : '') },
          h('span', { class: 'tira-letra' }, LETRAS[f.dds]),
          h('span', { class: 'tira-num' }, String(f.d)),
          h('span', { class: 'tira-punto' + (toca ? ' hay' : ''), 'data-frente': toca ? toca.frente : null })));
      }
      piezas.push(h('ul', { class: 'tira', 'aria-hidden': 'true' }, tira));
    }
    piezas.push(h('ul', { class: 'viene-lista' }, items.length ? items.map(function (it) {
      return h('li', { 'data-frente': it.frente },
        // Dentro de las dos semanas de la tira, «vie 15»; más allá, «15 feb».
        h('span', { class: 'viene-fecha' }, !it.f ? '—' : it.en !== null && it.en > 13 ? fCorta(it.f, hoy) : fDia(it.f)),
        recorte(it.texto, 'viene-texto'),
        h('span', { class: 'viene-en' }, enDias(it.en)));
    }) : h('li', { class: 'vacio' }, 'Nada a la vista')));
    poner('viene-nota', hoy ? '14 días' : '');
    poner('viene-cuerpo', piezas);
  }

  /* ───────── Frente: Universidad ───────── */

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

    var asig = obj(u.asignaturas), filas;
    if (asig.conectado === true) {
      var its = lista(asig.items).filter(esObj);
      filas = h('ul', { class: 'filas' }, its.length ? its.map(function (x) {
        var f = fecha(x.fecha);
        var cuando = [txt(x.tipo), f ? fDia(f) + ' ' + MESES_ABR[f.m] : txt(x.detalle)].filter(Boolean).join(' · ');
        return h('li', null, h('span', null, txt(x.nombre) || txt(x.texto) || '—'),
          cuando ? h('span', { class: 'fila-nota' }, cuando) : null);
      }) : h('li', { class: 'vacio' }, 'Sin fechas de asignaturas'));
    } else {
      filas = h('p', { class: 'fila-tenue' }, h('span', null, 'Asignaturas'),
        h('span', null, txt(asig.motivo) || txt(asig.error) || 'sin conectar'));
    }

    poner('universidad-cuerpo',
      h('div', { class: 'uni-principal' },
        h('div', { class: 'cifra' },
          h('span', { class: 'cifra-num' }, dias === null ? '—' : String(dias)),
          h('strong', null, plural(dias, 'día sin tocar', 'días sin tocar'))),
        h('ul', { class: 'pasos' }, pasos)),
      filas);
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
    tenue('diaadia-cuerpo', !conectado);
    if (!conectado) {
      poner('diaadia-nota');
      poner('diaadia-cuerpo', sinConectar(dd.motivo, dd.error));
      return;
    }
    var items = lista(dd.items).filter(esObj);
    poner('diaadia-nota', items.length ? String(items.length) + ' en listas' : '');
    poner('diaadia-cuerpo', h('ul', { class: 'dia-lista' }, items.length ? items.map(function (x) {
      return h('li', null,
        h('div', { class: 'dia-cab' },
          h('span', { class: 'dia-tipo' }, txt(x.tipo) || 'Lista'),
          txt(x.cuando) ? h('strong', null, txt(x.cuando)) : null),
        recorte(txt(x.texto) || '—', 'dia-texto'));
    }) : h('li', { class: 'vacio' }, 'Nada en las listas')));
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
      return h('li', { title: par[1] + ': ' + estado },
        h('span', { class: 'luz' + (ok ? ' ok' : ''), 'aria-hidden': 'true' }),
        par[1], oculto(': ' + estado));
    }));
  }

  /* ───────── Carga y arranque ───────── */

  var BLOQUES = [
    ['cabecera', pintarCabecera], ['hoy', pintarHoy], ['pendientes', pintarPendientes],
    ['fichas', pintarFichas], ['semana', pintarSemana], ['lo que viene', pintarLoQueViene],
    ['universidad', pintarUniversidad], ['deporte', pintarDeporte], ['proyectos', pintarProyectos],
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
  var CADUCA_MS = 10 * 60 * 1000;    // al volver a primer plano se piden datos nuevos si han pasado 10 minutos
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
    return fetch('https://api.github.com/repos/' + REPO_DATOS + '/contents/' + RUTA_DATOS, {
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
    avisoRed('');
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
      leer(CLAVE) ? boton('Olvidar la clave de este dispositivo', 'enlace', olvidar) : null));
    estado('conexion');
    campo.focus();
  }

  function olvidar() {
    if (!window.confirm('¿Olvidar la clave de este dispositivo?\n\nPara volver a ver el panel aquí tendrás que pegarla otra vez.')) return;
    borrar(CLAVE);
    borrar(COPIA);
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
      actualizar, boton('Olvidar la clave de este dispositivo', 'enlace', olvidar)));

    // Al volver a primer plano con datos de hace más de 10 minutos, se piden otra vez. El panel no se
    // toca hasta que llega la respuesta, así que no parpadea. En la pantalla de conexión no se hace nada.
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible' || porId('conexion')) return;
      if (Date.now() - ultimaPeticion > CADUCA_MS) cargarGitHub();
    });

    cargarGitHub();
  }

  /* ── Arranque ── */

  /* De dónde salen los datos: 'incrustado', 'github' o 'local'. */
  function modo() {
    if (esObj(window.PANEL_DATOS)) return 'incrustado';
    var alojada = /\.github\.io$/.test(window.location.hostname);
    var forzado = new URLSearchParams(window.location.search).get('modo') === 'github';   // solo para pruebas
    return alojada || forzado ? 'github' : 'local';
  }

  function iniciar() {
    var m = modo();
    if (m === 'incrustado') mostrar(window.PANEL_DATOS);
    else if (m === 'github') iniciarGitHub();
    else iniciarLocal();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
