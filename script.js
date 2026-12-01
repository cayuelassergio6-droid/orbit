/* =============================================================
   ORBIT · Smart luggage — script.js
   -------------------------------------------------------------
   JavaScript vanilla, sin módulos ni dependencias (funciona con
   doble clic en index.html). El contenido ya está en el HTML:
   este archivo solo añade interacción y animación.

    1. Utilidades               9. Catálogo (lee precios del HTML)
    2. Header y menú           10. Bolsa (estado + localStorage)
    3. Enlace activo           11. Diálogos
    4. Revelado al scroll      12. Panel de la bolsa
    5. Modelos 3D y hero       13. Configurador del producto
    6. Escena modo sígueme     14. Checkout simulado
    7. App, Explore y tallas   15. Barra de compra móvil
    8. Acordeones              16. Arranque
   ============================================================= */
(function () {
  'use strict';

  /* ---------- 1. UTILIDADES ---------- */
  var root = document.documentElement;
  var reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  var fineMQ = window.matchMedia('(hover: hover) and (pointer: fine)');
  var hasIO = 'IntersectionObserver' in window;

  function reduced() { return reduceMQ.matches; }
  function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function onMQChange(mq, fn) {
    if (mq.addEventListener) mq.addEventListener('change', fn);
    else if (mq.addListener) mq.addListener(fn);
  }
  // Cada bloque va aislado: si uno falla, el resto sigue funcionando
  function safe(fn, name) {
    try { fn(); } catch (err) { if (window.console) console.warn('[ORBIT] ' + name + ' failed:', err); }
  }
  function money(n) {
    var whole = Math.round(n * 100) % 100 === 0;
    return '€' + n.toLocaleString('en-IE', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
  }
  function addWorkingDays(date, n) {
    var d = new Date(date.getTime());
    var added = 0;
    while (added < n) {
      d.setDate(d.getDate() + 1);
      if (d.getDay() !== 0 && d.getDay() !== 6) added++;
    }
    return d;
  }
  function shortDate(d) { return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- 2. HEADER Y MENÚ MÓVIL ---------- */
  function initHeader() {
    var header = $('.site-header');
    if (!header) return;
    var ticking = false;
    function update() { header.classList.toggle('is-scrolled', window.scrollY > 40); ticking = false; }
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }

  /* ---------- 3. ENLACE ACTIVO EN LA NAVEGACIÓN ---------- */
  function initActiveLink() {
    if (!hasIO) return;
    var links = $$('.site-nav a');
    var map = {};
    links.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var sections = Object.keys(map).map(function (id) { return document.getElementById(id); }).filter(Boolean);
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var link = map[en.target.id];
        if (!link) return;
        if (en.isIntersecting) {
          links.forEach(function (l) { l.classList.remove('is-active'); l.removeAttribute('aria-current'); });
          link.classList.add('is-active');
          link.setAttribute('aria-current', 'location');
        } else if (link.classList.contains('is-active')) {
          link.classList.remove('is-active');
          link.removeAttribute('aria-current');
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach(function (s) { io.observe(s); });
  }

  /* ---------- 4. REVELADO AL HACER SCROLL ---------- */
  function initReveal() {
    var els = $$('.reveal');
    if (!els.length) return;
    // Lo que ya se ve al cargar nunca se oculta (solo sube un poco): la página
    // está completa desde el primer fotograma. Lo de más abajo aparece al llegar.
    var vh = window.innerHeight || document.documentElement.clientHeight;
    var later = [];
    els.forEach(function (el) {
      if (!hasIO || el.getBoundingClientRect().top < vh) el.classList.add('is-rise');
      else { el.classList.add('is-pending'); later.push(el); }
    });
    if (!later.length) return;
    function show(el) { el.classList.remove('is-pending'); el.classList.add('is-in'); }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { show(en.target); io.unobserve(en.target); } });
    }, { threshold: 0.01, rootMargin: '0px 0px -6% 0px' });
    later.forEach(function (el) { io.observe(el); });
    // Red de seguridad: a los 6 s, todo lo que ya debería verse se muestra
    setTimeout(function () {
      later.forEach(function (el) { if (el.getBoundingClientRect().top < window.innerHeight) show(el); });
    }, 6000);
  }

  /* ---------- 5a. MODELOS 3D: carga, también con doble clic ---------- */
  // En un servidor u hosting se usa el .glb directamente. Al abrir index.html
  // con doble clic (file://) el navegador bloquea esa descarga, así que se carga
  // la copia en base64 (assets/models/*.glb.js) y se convierte en un Blob.
  // PERSONALIZA: rutas de los modelos y sus imágenes fijas
  var MODELS = {
    facturar: 'assets/models/maleta_smart_facturar.glb'
  };
  var POSTERS = {
    facturar: 'assets/models/poster-facturar.webp'
  };
  // También se usa la copia en base64 donde el hosting no sirve archivos .glb
  // (la versión publicada lo indica con window.ORBIT_EMBEDDED_MODELS = true)
  var isFile = location.protocol === 'file:' || window.ORBIT_EMBEDDED_MODELS === true;
  var modelCache = {};

  function modelURL(key) {
    if (!MODELS[key]) return Promise.reject(new Error('Unknown model ' + key));
    if (!isFile) return Promise.resolve(MODELS[key]);
    if (modelCache[key]) return modelCache[key];
    modelCache[key] = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = MODELS[key] + '.js';
      s.async = true;
      s.onload = function () {
        var b64 = window.ORBIT_GLB && window.ORBIT_GLB[key];
        if (!b64) { reject(new Error('Missing model data ' + key)); return; }
        var bin = atob(b64);
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        delete window.ORBIT_GLB[key];
        resolve(URL.createObjectURL(new Blob([bytes], { type: 'model/gltf-binary' })));
      };
      s.onerror = function () { reject(new Error('Could not load ' + key)); };
      document.head.appendChild(s);
    });
    return modelCache[key];
  }
  function setModel(mv, key) {
    mv.setAttribute('data-model', key);
    if (POSTERS[key]) {
      mv.setAttribute('poster', POSTERS[key]);
      mv.style.setProperty('--poster', 'url(' + POSTERS[key] + ')');
    }
    return modelURL(key).then(function (url) {
      if (mv.getAttribute('data-model') === key && mv.getAttribute('src') !== url) mv.setAttribute('src', url);
    }).catch(function (err) { if (window.console) console.warn('[ORBIT] 3D:', err.message); });
  }
  // Cambia un atributo de cámara aunque tenga el mismo valor (p. ej. tras arrastrar)
  function setCam(mv, attr, value) {
    mv.setAttribute(attr, mv.getAttribute(attr) === value ? value + ' ' : value);
  }

  function initViewers() {
    var viewers = $$('model-viewer[data-model]');
    if (!viewers.length) return;
    viewers.forEach(function (mv) {
      var bar = $('.mv-progress', mv);
      mv.addEventListener('progress', function (e) {
        var p = e.detail && typeof e.detail.totalProgress === 'number' ? e.detail.totalProgress : 0;
        if (bar) { bar.style.setProperty('--p', p.toFixed(2)); bar.classList.toggle('is-done', p >= 1); }
      });
      if (reduced()) mv.removeAttribute('auto-rotate');
    });
    var eager = viewers.filter(function (mv) { return !mv.hasAttribute('data-lazy'); });
    var lazy = viewers.filter(function (mv) { return mv.hasAttribute('data-lazy'); });
    eager.forEach(function (mv) { setModel(mv, mv.getAttribute('data-model')); });
    if (!hasIO) { lazy.forEach(function (mv) { setModel(mv, mv.getAttribute('data-model')); }); return; }
    // Los demás modelos se cargan solo al acercarse a ellos
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        io.unobserve(en.target);
        setModel(en.target, en.target.getAttribute('data-model'));
      });
    }, { rootMargin: '600px 0px' });
    lazy.forEach(function (mv) { io.observe(mv); });
  }

  /* ---------- 5b. HERO: LA MALETA SE GIRA HACIA TI ---------- */
  // Con ratón, el modelo 3D se orienta hacia el cursor (como si te siguiera).
  // En móvil gira despacio sola. Siempre se puede arrastrar para girarla.
  function initHeroFollow() {
    var stage = $('[data-hero-follow]');
    var mv = $('[data-hero-mv]');
    if (!stage || !mv || reduced()) return;
    if (!fineMQ.matches) {
      mv.setAttribute('auto-rotate', '');
      mv.setAttribute('rotation-per-second', '14deg');
      mv.setAttribute('auto-rotate-delay', '1500');
      return;
    }
    var hero = stage.closest('.hero') || stage;
    var BASE = 30, dragging = false, timer = null, raf = null, pending = null;

    mv.addEventListener('pointerdown', function () { dragging = true; stage.classList.remove('is-following'); });
    window.addEventListener('pointerup', function () { dragging = false; });
    function apply() { raf = null; if (pending) { mv.setAttribute('camera-orbit', pending); pending = null; } }

    hero.addEventListener('pointermove', function (e) {
      if (dragging) return;
      var r = stage.getBoundingClientRect();
      var rx = clamp((e.clientX - (r.left + r.width / 2)) / (r.width / 2), -1.2, 1.2);
      var ry = clamp((e.clientY - (r.top + r.height / 2)) / (r.height / 2), -1, 1);
      // Cursor a la izquierda → la cámara pasa a la derecha y el frontal mira hacia ti
      pending = (BASE - rx * 34).toFixed(1) + 'deg ' + (80 - ry * 6).toFixed(1) + 'deg auto';
      if (!raf) raf = requestAnimationFrame(apply);
      stage.classList.add('is-following');
      clearTimeout(timer);
      timer = setTimeout(function () { stage.classList.remove('is-following'); }, 1200);
    });
    hero.addEventListener('pointerleave', function () {
      if (!dragging) mv.setAttribute('camera-orbit', BASE + 'deg 80deg auto');
    });
  }

  /* ---------- 6. ESCENA DEL MODO SÍGUEME (guiada por el scroll) ---------- */
  // Al bajar, "tú" (punto rosa) sales de la cinta 7 y ORBIT te sigue a 1,5 m por
  // el mismo camino: sus sensores marcan a la gente que esquiva, deja un rastro
  // y se para antes de la escalera mecánica. 40 unidades del plano = 1 metro.
  function initFollowScene() {
    var track = $('[data-follow]');
    if (!track) return;
    var svg = $('.follow-map', track);
    var path = svg && svg.querySelector('#fp');
    if (!path || typeof path.getTotalLength !== 'function') return;

    var NS = 'http://www.w3.org/2000/svg';
    var trav = svg.querySelector('#ft');
    var suit = svg.querySelector('#fs');
    var trail = svg.querySelector('#ftrail');
    var line = svg.querySelector('#fl');
    var distPill = svg.querySelector('#fd');
    var distText = distPill.querySelector('text');
    var youPill = svg.querySelector('#ftl');
    var orbitPill = svg.querySelector('#fsl');
    var stopLine = svg.querySelector('#fstop');
    var raysBox = svg.querySelector('#frays');
    var steps = $$('[data-step]', track);
    var bar = $('[data-follow-progress]', track);
    var toast = $('[data-follow-toast]', track);
    var toastText = $('[data-follow-toast-text]', track);
    var hud = {
      mode: $('[data-hud="mode"]', track), dist: $('[data-hud="dist"]', track),
      speed: $('[data-hud="speed"]', track), obst: $('[data-hud="obst"]', track),
      dot: $('[data-hud-dot]', track), meter: $('[data-hud-meter]', track)
    };
    var MODES = ['Pairing', 'Following', 'Avoiding', 'Stopped'];
    var DOTS = ['is-pair', 'is-follow', 'is-avoid', 'is-stop'];
    var SPEED = ['0.0 km/h', '4.8 km/h', '3.2 km/h', '0.0 km/h'];
    // PERSONALIZA: avisos que aparecen en cada paso (vacío = sin aviso)
    var TOASTS = [
      'Paired with your phone. Following you at 1.5 m.',
      '',
      'People ahead. Slowing down and steering around them.',
      'Escalator ahead. ORBIT stopped and locked itself. Come back for it.'
    ];

    var M = 40;             // 1 metro
    var GAP = 60;           // 1,5 m detrás de ti
    var L = path.getTotalLength();
    function pt(s) { return path.getPointAtLength(clamp(s, 0, L)); }
    function f(n) { return n.toFixed(1); }

    // Puntos clave medidos sobre el propio camino
    var AVOID = L, STOP = L;
    for (var s = 0; s <= L; s += 2) {
      var q = pt(s);
      if (AVOID === L && q.x > 205) AVOID = s;          // llega a la zona con gente
      if (q.x >= 484 && q.y > 370) { STOP = s; break; } // justo antes de la línea de parada
    }
    var END = L - GAP - STOP;                            // lo que andas tú después de que pare

    // Obstáculos que pueden ver los sensores
    var obst = $$('.f-obst', svg).map(function (el) {
      var isRect = el.tagName.toLowerCase() === 'rect';
      var x = isRect ? +el.getAttribute('x') + el.getAttribute('width') / 2 : +el.getAttribute('cx');
      var y = isRect ? +el.getAttribute('y') + el.getAttribute('height') / 2 : +el.getAttribute('cy');
      var ray = document.createElementNS(NS, 'line');
      ray.style.display = 'none';
      raysBox.appendChild(ray);
      return { el: el, x: x, y: y, ray: ray };
    });

    // En pantallas estrechas las etiquetas se agrandan para que se puedan leer
    var k = 1;
    function measure() { k = clamp(560 / (svg.getBoundingClientRect().width || 640), 1, 1.8); }
    function place(g, x, y) {
      var mx = 34 * k, my = 12 * k;
      g.setAttribute('transform', 'translate(' + f(clamp(x, mx, 640 - mx)) + ' ' + f(clamp(y, my + 10, 448 - my)) + ') scale(' + k.toFixed(2) + ')');
    }

    var lastStep = -1;
    function render(p) {
      var sT = p < 0.12 ? GAP : GAP + Math.min((p - 0.12) / 0.8, 1) * (L - GAP);
      var stopped = sT - GAP >= STOP;
      var sS = Math.min(sT - GAP, STOP);
      var a = pt(sT), b = pt(sS), b2 = pt(sS + 2);
      var ang = Math.atan2(b2.y - b.y, b2.x - b.x);
      var step = p < 0.12 ? 0 : stopped ? 3 : sS >= AVOID ? 2 : 1;

      trav.setAttribute('transform', 'translate(' + f(a.x) + ' ' + f(a.y) + ')');
      suit.setAttribute('transform', 'translate(' + f(b.x) + ' ' + f(b.y) + ') rotate(' + f(ang * 180 / Math.PI) + ')');
      trail.style.strokeDasharray = f(sS) + ' ' + f(L + 20);
      line.setAttribute('x1', f(b.x)); line.setAttribute('y1', f(b.y));
      line.setAttribute('x2', f(a.x)); line.setAttribute('y2', f(a.y));

      // Distancia: la etiqueta va junto al enlace (sobre él si están lejos)
      var dx = a.x - b.x, dy = a.y - b.y, len = Math.hypot(dx, dy) || 1;
      var meters = len / M, far = meters > 2;
      var nx = -dy / len, ny = dx / len;
      if (ny > 0) { nx = -nx; ny = -ny; }
      var off = len > 90 ? 0 : 22 * k;
      place(distPill, (a.x + b.x) / 2 + nx * off, (a.y + b.y) / 2 + ny * off);
      distText.textContent = f(meters) + ' m';
      distPill.classList.toggle('is-far', far);
      // "YOU" va por delante de ti y "ORBIT" por detrás de la maleta, para no tapar la distancia
      var ux = dx / len, uy = dy / len;
      if (a.x > 560) place(youPill, a.x, a.y - 22 - 10 * k); else place(youPill, a.x + ux * (14 + 22 * k), a.y + uy * (14 + 22 * k));
      place(orbitPill, b.x - ux * (16 + 30 * k), b.y - uy * (16 + 30 * k));

      // Sensores: ven hasta 2,25 m por delante y 1,4 m a los lados
      var seen = 0;
      obst.forEach(function (o) {
        var ox = o.x - b.x, oy = o.y - b.y, d = Math.hypot(ox, oy);
        var diff = Math.abs(Math.atan2(Math.sin(Math.atan2(oy, ox) - ang), Math.cos(Math.atan2(oy, ox) - ang)));
        var on = step === 2 && ((d < 90 && diff < 1.2) || d < 56);
        o.el.classList.toggle('is-seen', on);
        o.ray.style.display = on ? '' : 'none';
        if (on) {
          seen++;
          o.ray.setAttribute('x1', f(b.x + ox / d * 16)); o.ray.setAttribute('y1', f(b.y + oy / d * 16));
          o.ray.setAttribute('x2', f(o.x)); o.ray.setAttribute('y2', f(o.y));
        }
      });

      // Avance de cada paso de la lista
      var local = [p / 0.12, sS / AVOID, (sS - AVOID) / (STOP - AVOID), END > 0 ? (sT - GAP - STOP) / END : 1][step];
      steps.forEach(function (el, i) {
        el.style.setProperty('--sp', i < step ? 1 : i === step ? clamp(local, 0, 1).toFixed(3) : 0);
        el.classList.toggle('is-done', i < step);
      });
      if (bar) bar.style.transform = 'scaleX(' + p.toFixed(3) + ')';

      if (step !== lastStep) {
        steps.forEach(function (el, i) { el.classList.toggle('is-active', i === step); });
        suit.classList.toggle('is-avoiding', step === 2);
        suit.classList.toggle('is-stopped', step === 3);
        stopLine.classList.toggle('is-on', step === 3);
        if (hud.mode) hud.mode.textContent = MODES[step];
        if (hud.speed) hud.speed.textContent = SPEED[step];
        if (hud.dot) { DOTS.forEach(function (c) { hud.dot.classList.remove(c); }); hud.dot.classList.add(DOTS[step]); }
        if (toast) {
          if (TOASTS[step]) { toastText.textContent = TOASTS[step]; toast.classList.toggle('is-bottom', step === 0); }
          toast.classList.toggle('is-on', !!TOASTS[step]);
        }
        lastStep = step;
      }
      if (hud.dist) hud.dist.textContent = f(meters) + ' m';
      if (hud.meter) { hud.meter.style.setProperty('--m', Math.min(meters / 2.5, 1).toFixed(3)); hud.meter.parentNode.classList.toggle('is-far', far); }
      if (hud.obst) hud.obst.textContent = seen ? seen + ' detected' : 'None';
    }

    function progress() {
      var r = track.getBoundingClientRect();
      var total = r.height - window.innerHeight;
      return total > 0 ? clamp(-r.top / total, 0, 1) : 0.5;
    }

    // Sin movimiento: una sola imagen fija con ORBIT esquivando a la gente
    measure();
    if (reduced()) { render(0.5); window.addEventListener('resize', function () { measure(); render(0.5); }); return; }

    var ticking = false;
    function onScroll() {
      if (!ticking) { ticking = true; requestAnimationFrame(function () { render(progress()); ticking = false; }); }
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', function () { measure(); onScroll(); });
    render(progress());
  }

  /* ---------- 7. PESTAÑAS DE LA APP ---------- */
  // Pestañas accesibles (flechas, Inicio, Fin). Avanzan solas cada 6 s
  // mientras la sección está a la vista, hasta que el usuario toca una.
  function initAppTabs() {
    var box = $('[data-app]');
    if (!box) return;
    var tabs = $$('[role="tab"]', box);
    var panels = tabs.map(function (t) { return document.getElementById(t.getAttribute('aria-controls')); });
    var idx = 0, timer = null, userTook = false, inView = false, paused = false;

    function select(i, focus, auto) {
      idx = (i + tabs.length) % tabs.length;
      tabs.forEach(function (t, j) {
        var on = j === idx;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        t.classList.remove('is-auto');
        if (panels[j]) panels[j].hidden = !on;
      });
      if (auto) { void tabs[idx].offsetWidth; tabs[idx].classList.add('is-auto'); }
      if (focus) tabs[idx].focus();
    }
    function stop() {
      clearInterval(timer);
      timer = null;
      tabs.forEach(function (t) { t.classList.remove('is-auto'); });
    }
    function start() {
      if (userTook || reduced() || timer || !inView || paused) return;
      select(idx, false, true);
      timer = setInterval(function () { select(idx + 1, false, true); }, 6000);
    }

    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { userTook = true; stop(); select(i); });
      t.addEventListener('keydown', function (e) {
        var next = null;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = idx + 1;
        else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = idx - 1;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next !== null) { e.preventDefault(); userTook = true; stop(); select(next, true); }
      });
    });
    box.addEventListener('mouseenter', function () { paused = true; stop(); });
    box.addEventListener('mouseleave', function () { paused = false; start(); });
    box.addEventListener('focusin', function () { paused = true; stop(); });

    select(0);
    if (hasIO) {
      new IntersectionObserver(function (entries) {
        inView = entries[0].isIntersecting;
        if (inView) start(); else stop();
      }, { threshold: 0.35 }).observe(box);
    }
  }

  /* ---------- 7b. EXPLORA EN 3D (puntos interactivos) ---------- */
  function initExplore() {
    var box = $('[data-explore]');
    if (!box) return;
    var mv = $('model-viewer', box);
    var items = $$('.explore-item', box);
    var spots = $$('.hotspot', box);
    var caption = $('[data-explore-caption]', box);
    var reset = $('[data-explore-reset]', box);
    var home = { orbit: mv.getAttribute('camera-orbit'), target: mv.getAttribute('camera-target') };
    var current = null;

    // En visores estrechos (móvil) la cámara se aleja un poco para no cortar la pieza
    function fitOrbit(orbit) {
      var r = mv.getBoundingClientRect();
      var aspect = r.height ? r.width / r.height : 1;
      var k = clamp(0.95 / aspect, 1, 1.9);
      return orbit.replace(/([\d.]+)m$/, function (m, d) { return (parseFloat(d) * k).toFixed(2) + 'm'; });
    }

    function select(key) {
      current = key;
      var spot = null;
      spots.forEach(function (h) {
        var on = h.getAttribute('data-feature') === key;
        h.classList.toggle('is-active', on);
        if (on) spot = h;
      });
      items.forEach(function (it) { it.setAttribute('aria-pressed', String(it.getAttribute('data-feature') === key)); });
      if (spot) {
        mv.removeAttribute('auto-rotate');
        setCam(mv, 'camera-target', spot.getAttribute('data-target'));
        setCam(mv, 'camera-orbit', fitOrbit(spot.getAttribute('data-orbit')));
      }
      var item = items.filter(function (it) { return it.getAttribute('data-feature') === key; })[0];
      if (caption && item) {
        caption.innerHTML = '<strong>' + esc($('strong', item).textContent) + '</strong>' + esc($('.explore-text span', item).textContent);
      }
    }
    function goHome() {
      current = null;
      spots.forEach(function (h) { h.classList.remove('is-active'); });
      items.forEach(function (it) { it.setAttribute('aria-pressed', 'false'); });
      if (caption) caption.textContent = '';
      setCam(mv, 'camera-target', home.target);
      setCam(mv, 'camera-orbit', home.orbit);
      if (!reduced()) mv.setAttribute('auto-rotate', '');
    }

    spots.forEach(function (h) {
      h.addEventListener('click', function () {
        var k = h.getAttribute('data-feature');
        if (current === k) goHome(); else select(k);
      });
    });
    items.forEach(function (it) {
      it.addEventListener('click', function () {
        var k = it.getAttribute('data-feature');
        if (current === k) { goHome(); return; }
        select(k);
        // En móvil la lista está debajo: subimos hasta el modelo si no se ve
        if (window.innerWidth < 960) {
          var r = mv.getBoundingClientRect();
          if (r.top < 64 || r.bottom > window.innerHeight) mv.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' });
        }
      });
    });
    if (reset) reset.addEventListener('click', goHome);
  }

  /* ---------- 7c. GALERÍA DE LA TIENDA: 3D o fotos ---------- */
  function initGallery() {
    var stage = $('[data-stage]');
    var photo = stage && $('[data-stage-photo]', stage);
    if (!photo) return;
    var hint = $('[data-stage-hint]', stage);
    var thumbs = $$('[data-view]');
    function show(view, alt) {
      var is3d = view === '3d';
      thumbs.forEach(function (t) { t.setAttribute('aria-pressed', String(t.getAttribute('data-view') === view)); });
      if (!is3d) { photo.src = view; photo.alt = alt || ''; }
      photo.hidden = is3d;
      stage.classList.toggle('is-photo', !is3d);
      if (hint) hint.textContent = is3d ? 'Drag to rotate' : 'Render · Silver finish';
    }
    thumbs.forEach(function (t) {
      t.addEventListener('click', function () { show(t.getAttribute('data-view'), t.getAttribute('data-alt')); });
    });
    // Las fotos son del acabado Silver: si eliges otro acabado se vuelve al 3D, que sí se tiñe
    var form = $('[data-product-form]');
    if (form) form.addEventListener('change', function (e) {
      if (e.target.name === 'color' && e.target.value !== 'silver') show('3d');
    });
  }

  /* ---------- 8. ACORDEONES (FAQ y detalles del producto) ---------- */
  function initAccordions() {
    $$('.acc-item').forEach(function (item) {
      var btn = $('.acc-btn', item);
      if (!btn) return;
      btn.addEventListener('click', function () {
        var open = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', String(!open));
        item.classList.toggle('is-open', !open);
      });
    });
  }

  /* ---------- 9. CATÁLOGO: se lee de los data-* del HTML ---------- */
  var CAT = { sizes: {}, colors: {}, addons: {}, parts: {} };
  function readCatalog() {
    $$('[data-product-form] input[name="size"]').forEach(function (i) {
      CAT.sizes[i.value] = { label: i.getAttribute('data-label'), dims: i.getAttribute('data-dims'), model: i.getAttribute('data-model'), price: parseFloat(i.getAttribute('data-price')) || 0 };
    });
    $$('[data-product-form] input[name="color"]').forEach(function (i) {
      var t = (i.getAttribute('data-tint') || '').trim();
      CAT.colors[i.value] = { label: i.getAttribute('data-label'), swatch: i.getAttribute('data-swatch'), tint: t ? t.split(/\s+/).map(Number) : null };
    });
    $$('[data-product-form] input[name="addon"]').forEach(function (i) {
      CAT.addons[i.value] = {
        name: i.getAttribute('data-name'), meta: i.getAttribute('data-meta'),
        icon: i.getAttribute('data-icon') || 'i-plus', img: i.getAttribute('data-img'), price: parseFloat(i.getAttribute('data-price')) || 0
      };
    });
    // Recambios del catálogo del menú
    $$('[data-part]').forEach(function (el) {
      CAT.parts[el.getAttribute('data-part')] = {
        name: el.getAttribute('data-name'), no: el.getAttribute('data-no'),
        img: el.getAttribute('data-img'), price: parseFloat(el.getAttribute('data-price')) || 0
      };
    });
  }
  function thumbHTML(item) {
    if (item.kind === 'suitcase') return '<span class="thumb thumb--case" style="--c:' + esc(item.swatch) + '" aria-hidden="true"></span>';
    // Recambios: la foto de la pieza
    if (item.img) return '<span class="thumb thumb--img" aria-hidden="true"><img src="' + esc(item.img) + '" alt="" loading="lazy" decoding="async"></span>';
    return '<span class="thumb" aria-hidden="true"><svg class="icon"><use href="#' + esc(item.icon) + '"/></svg></span>';
  }

  /* ---------- 10. BOLSA: estado guardado en este navegador ---------- */
  var Cart = (function () {
    var KEY = 'orbit-cart-v2';
    var lines = [];
    var subs = [];
    function idOf(l) { return l.kind === 'suitcase' ? 's:' + l.size + ':' + l.color : (l.kind === 'part' ? 'p:' : 'a:') + l.key; }
    function valid(l) {
      if (!l || typeof l.qty !== 'number' || l.qty < 1) return false;
      if (l.kind === 'suitcase') return !!(CAT.sizes[l.size] && CAT.colors[l.color]);
      if (l.kind === 'addon') return !!CAT.addons[l.key];
      if (l.kind === 'part') return !!CAT.parts[l.key];
      return false;
    }
    function find(id) {
      for (var i = 0; i < lines.length; i++) if (idOf(lines[i]) === id) return lines[i];
      return null;
    }
    function save() { try { localStorage.setItem(KEY, JSON.stringify(lines)); } catch (e) { /* modo privado */ } }
    function emit(meta) { save(); subs.forEach(function (fn) { safe(function () { fn(meta || {}); }, 'cart subscriber'); }); }
    return {
      init: function () {
        try {
          var data = JSON.parse(localStorage.getItem(KEY) || '[]');
          lines = Array.isArray(data) ? data.filter(valid) : [];
        } catch (e) { lines = []; }
      },
      subscribe: function (fn) { subs.push(fn); },
      add: function (line) {
        var ex = find(idOf(line));
        if (ex) ex.qty = clamp(ex.qty + line.qty, 1, 9);
        else lines.push({ kind: line.kind, size: line.size, color: line.color, key: line.key, qty: clamp(line.qty, 1, 9) });
        emit({ added: true });
      },
      setQty: function (id, qty) {
        var l = find(id);
        if (!l) return;
        if (qty < 1) lines = lines.filter(function (x) { return x !== l; });
        else l.qty = clamp(qty, 1, 9);
        emit();
      },
      remove: function (id) { lines = lines.filter(function (l) { return idOf(l) !== id; }); emit(); },
      clear: function () { lines = []; emit(); },
      has: function (id) { return !!find(id); },
      count: function () { return lines.reduce(function (s, l) { return s + l.qty; }, 0); },
      items: function () {
        return lines.map(function (l) {
          if (l.kind === 'suitcase') {
            var size = CAT.sizes[l.size], color = CAT.colors[l.color];
            return { id: idOf(l), kind: 'suitcase', name: 'ORBIT ' + size.label, meta: color.label + ' · ' + size.dims, swatch: color.swatch, qty: l.qty, total: size.price * l.qty };
          }
          if (l.kind === 'part') {
            var p = CAT.parts[l.key];
            return { id: idOf(l), kind: 'part', key: l.key, name: p.name, meta: 'Spare part · ' + p.no, img: p.img, qty: l.qty, total: p.price * l.qty };
          }
          var a = CAT.addons[l.key];
          return { id: idOf(l), kind: 'addon', key: l.key, name: a.name, meta: a.meta, icon: a.icon, img: a.img, qty: l.qty, total: a.price * l.qty };
        });
      },
      subtotal: function () { return this.items().reduce(function (s, i) { return s + i.total; }, 0); }
    };
  })();

  /* ---------- 11. DIÁLOGOS ---------- */
  var openCheckout = function () {};
  function afterClose() { if (!document.querySelector('dialog[open]')) root.classList.remove('modal-open'); }
  function openDialog(d) {
    if (!d) return;
    if (typeof d.showModal === 'function') { if (!d.open) d.showModal(); }
    else d.setAttribute('open', '');
    root.classList.add('modal-open');
  }
  function closeDialog(d) {
    if (!d || !d.hasAttribute('open')) return;
    if (typeof d.close === 'function') d.close();
    else { d.removeAttribute('open'); afterClose(); }
  }
  function wireDialog(d) {
    d.addEventListener('close', afterClose);
    // Cierra al pulsar el fondo o cualquier elemento con data-close
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-close]')) closeDialog(d);
    });
  }

  /* ---------- 12. PANEL DE LA BOLSA ---------- */
  function initCartUI() {
    var drawer = $('#cart');
    if (!drawer) return;
    wireDialog(drawer);
    var list = $('[data-cart-list]', drawer);
    var empty = $('[data-cart-empty]', drawer);
    var foot = $('[data-cart-foot]', drawer);
    var upsell = $('[data-upsell]', drawer);
    var upsellList = $('[data-upsell-list]', drawer);
    var subEl = $('[data-cart-subtotal]', drawer);
    var totalEl = $('[data-cart-total]', drawer);
    var countLabel = $('[data-cart-count-label]', drawer);
    var goCheckout = $('[data-go-checkout]', drawer);
    var badges = $$('[data-cart-count]');
    var openers = $$('[data-open-cart]');

    function render(meta) {
      var items = Cart.items(), count = Cart.count(), sub = Cart.subtotal();
      var active = document.activeElement;
      var keep = null;
      if (active && list.contains(active) && active.closest('[data-id]')) {
        keep = { id: active.closest('[data-id]').getAttribute('data-id'), act: active.getAttribute('data-act') };
      }
      var hadFocus = active && drawer.contains(active);

      list.innerHTML = items.map(function (it) {
        return '<li class="cart-item" data-id="' + esc(it.id) + '">' + thumbHTML(it) +
          '<div class="cart-item-info"><p class="cart-item-name">' + esc(it.name) + '</p><p class="cart-item-meta">' + esc(it.meta) + '</p>' +
          '<div class="qty qty--sm">' +
          '<button type="button" class="qty-btn" data-act="dec" aria-label="Remove one ' + esc(it.name) + '"><svg class="icon" aria-hidden="true"><use href="#i-minus"/></svg></button>' +
          '<span class="qty-value"><span class="sr-only">Quantity </span>' + it.qty + '</span>' +
          '<button type="button" class="qty-btn" data-act="inc" aria-label="Add one more ' + esc(it.name) + '"' + (it.qty >= 9 ? ' disabled' : '') + '><svg class="icon" aria-hidden="true"><use href="#i-plus"/></svg></button>' +
          '</div></div>' +
          '<div class="cart-item-side"><p class="cart-item-price">' + money(it.total) + '</p>' +
          '<button type="button" class="link-btn" data-act="remove">Remove<span class="sr-only"> ' + esc(it.name) + '</span></button></div></li>';
      }).join('');

      empty.hidden = items.length > 0;
      foot.hidden = items.length === 0;
      subEl.textContent = money(sub);
      totalEl.textContent = money(sub);
      countLabel.textContent = '(' + count + ')';

      var missing = Object.keys(CAT.addons).filter(function (k) { return !Cart.has('a:' + k); });
      upsell.hidden = items.length === 0 || missing.length === 0;
      upsellList.innerHTML = missing.map(function (k) {
        var a = CAT.addons[k];
        return '<li class="upsell-item">' + thumbHTML({ kind: 'addon', icon: a.icon, img: a.img }) +
          '<span><strong>' + esc(a.name) + '</strong><span>' + money(a.price) + '</span></span>' +
          '<button type="button" class="btn btn-ghost btn-xs" data-upsell="' + esc(k) + '">Add<span class="sr-only"> ' + esc(a.name) + '</span></button></li>';
      }).join('');

      badges.forEach(function (b) {
        b.textContent = String(count);
        if (meta && meta.added) { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
      });
      openers.forEach(function (o) {
        o.classList.toggle('has-items', count > 0);
        o.setAttribute('aria-label', 'Open bag, ' + count + (count === 1 ? ' item' : ' items'));
      });

      // Devolver el foco a un sitio lógico tras repintar
      if (drawer.open && hadFocus && !drawer.contains(document.activeElement)) {
        var target = keep && list.querySelector('[data-id="' + keep.id + '"] [data-act="' + keep.act + '"]');
        if (target && !target.disabled) target.focus();
        else if (!foot.hidden) goCheckout.focus();
        else { var c = $('[data-close]', drawer); if (c) c.focus(); }
      }
    }

    list.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-act]');
      if (!btn) return;
      var id = btn.closest('[data-id]').getAttribute('data-id');
      var item = Cart.items().filter(function (i) { return i.id === id; })[0];
      if (!item) return;
      var act = btn.getAttribute('data-act');
      if (act === 'inc') Cart.setQty(id, item.qty + 1);
      else if (act === 'dec') Cart.setQty(id, item.qty - 1);
      else if (act === 'remove') Cart.remove(id);
    });
    upsellList.addEventListener('click', function (e) {
      var b = e.target.closest('[data-upsell]');
      if (b) Cart.add({ kind: 'addon', key: b.getAttribute('data-upsell'), qty: 1 });
    });
    openers.forEach(function (o) { o.addEventListener('click', function () { openDialog(drawer); }); });
    goCheckout.addEventListener('click', function () { closeDialog(drawer); openCheckout(); });

    Cart.subscribe(render);
    render();
  }

  /* ---------- 12b. MENÚ (tres rayas) Y CATÁLOGO DE RECAMBIOS ---------- */
  function initMenu() {
    var menu = $('#menu');
    if (!menu) return;
    wireDialog(menu);
    var body = $('[data-menu-body]', menu);
    var cat = $('#parts', menu);
    var foot = $('[data-menu-foot]', menu);
    var footCount = $('[data-menu-count]', menu);
    var footTotal = $('[data-menu-total]', menu);
    var live = $('[data-parts-live]', menu);
    var rows = $$('[data-pc]', menu);
    var btn = $('.menu-btn');

    function open(toParts) {
      openDialog(menu);
      if (btn) btn.setAttribute('aria-expanded', 'true');
      if (!body) return;
      body.scrollTop = 0;
      // Desde "Spare parts" se abre ya en el catálogo
      if (toParts && cat) body.scrollTop = cat.getBoundingClientRect().top - body.getBoundingClientRect().top - 8;
    }
    $$('[data-open-menu]').forEach(function (t) {
      t.addEventListener('click', function (e) { e.preventDefault(); open(t.getAttribute('data-open-menu') === 'parts'); });
    });
    menu.addEventListener('close', function () {
      if (btn) btn.setAttribute('aria-expanded', 'false');
      if (location.hash === '#parts' && history.replaceState) history.replaceState(null, '', location.pathname + location.search);
    });

    menu.addEventListener('click', function (e) {
      // Los enlaces a secciones cierran el panel
      if (e.target.closest('a[href^="#"]')) { closeDialog(menu); return; }
      var b = e.target.closest('[data-add-key]');
      if (!b) return;
      Cart.add({ kind: b.getAttribute('data-add-kind'), key: b.getAttribute('data-add-key'), qty: 1 });
      var label = $('[data-add-label]', b);
      b.classList.add('is-added');
      label.innerHTML = 'Added <svg class="icon" aria-hidden="true"><use href="#i-check"/></svg>';
      clearTimeout(b._orbitTimer);
      b._orbitTimer = setTimeout(function () { b.classList.remove('is-added'); label.textContent = 'Add'; }, 1600);
      if (live) live.textContent = b.getAttribute('data-add-name') + ' added to your bag.';
    });
    $('[data-menu-bag]', menu).addEventListener('click', function () { closeDialog(menu); openDialog($('#cart')); });

    function render() {
      var count = Cart.count(), qty = {};
      Cart.items().forEach(function (it) { qty[it.id] = it.qty; });
      foot.hidden = count === 0;
      footCount.textContent = count + (count === 1 ? ' item' : ' items');
      footTotal.textContent = money(Cart.subtotal());
      rows.forEach(function (r) {
        var n = qty[r.getAttribute('data-pc')] || 0;
        var badge = $('[data-inbag]', r), sr = $('[data-inbag-sr]', r);
        badge.hidden = !n;
        badge.textContent = String(n);
        sr.textContent = n ? ' · ' + n + ' in your bag' : '';
      });
    }
    Cart.subscribe(render);
    render();

    // Enlace directo: …/#parts abre el catálogo
    function fromHash() { if (location.hash === '#parts' && !menu.open) open(true); }
    window.addEventListener('hashchange', fromHash);
    fromHash();
  }

  /* ---------- 13. CONFIGURADOR DEL PRODUCTO ---------- */
  // Materiales de aluminio del modelo que se tiñen con el acabado elegido
  var TINT_MATERIALS = ['Aluminio_satinado', 'Aluminio_cepillado', 'Aluminio_nervios', 'Aluminio_esquineras'];
  function applyTint(mv, tint) {
    if (!mv || !mv.model || !mv.model.materials) return;
    mv.model.materials.forEach(function (m) {
      if (TINT_MATERIALS.indexOf(m.name) < 0) return;
      var pbr = m.pbrMetallicRoughness;
      if (!m.__orbitBase) m.__orbitBase = Array.prototype.slice.call(pbr.baseColorFactor);
      pbr.setBaseColorFactor(tint ? [tint[0], tint[1], tint[2], 1] : m.__orbitBase);
    });
  }

  function initShop() {
    var form = $('[data-product-form]');
    if (!form) return;
    var stage = $('[data-stage]');
    var mv = $('[data-product-mv]');
    var qty = $('[data-qty]', form);
    var dec = $('[data-qty-dec]', form);
    var inc = $('[data-qty-inc]', form);
    var out = {
      colorLabel: $$('[data-color-label]'),
      sizeLabel: $$('[data-size-label]'),
      dims: $$('[data-stage-dims]'),
      unit: $('[data-unit-price]'),
      split: $('[data-split]'),
      total: $('[data-form-total]'),
      eta: $('[data-eta]')
    };

    function getQty() { var v = parseInt(qty.value, 10); return clamp(isNaN(v) ? 1 : v, 1, 9); }
    function state() {
      // Una sola talla (facturar): va en un input oculto del formulario
      var size = form.querySelector('input[name="size"]:checked') || form.querySelector('input[name="size"]');
      var color = form.querySelector('input[name="color"]:checked');
      return {
        size: size ? size.value : Object.keys(CAT.sizes)[0],
        color: color ? color.value : Object.keys(CAT.colors)[0],
        addons: $$('input[name="addon"]:checked', form).map(function (i) { return i.value; }),
        qty: getQty()
      };
    }
    function update() {
      var s = state(), size = CAT.sizes[s.size], color = CAT.colors[s.color];
      if (stage) { stage.setAttribute('data-color', s.color); stage.setAttribute('data-size', s.size); }
      out.colorLabel.forEach(function (el) { el.textContent = color.label; });
      out.sizeLabel.forEach(function (el) { el.textContent = size.label; });
      out.dims.forEach(function (el) { el.textContent = size.dims; });
      if (out.unit) out.unit.textContent = money(size.price);
      if (out.split) out.split.textContent = money(Math.round(size.price / 3 * 100) / 100);
      var total = size.price * s.qty + s.addons.reduce(function (sum, k) { return sum + CAT.addons[k].price; }, 0);
      if (out.total) out.total.textContent = money(total);
      if (mv) {
        if (size.model && mv.getAttribute('data-model') !== size.model) {
          if (mv.hasAttribute('src')) setModel(mv, size.model);
          else {
            // Aún no se ha cargado: solo cambia qué modelo y qué imagen usará
            mv.setAttribute('data-model', size.model);
            if (POSTERS[size.model]) { mv.setAttribute('poster', POSTERS[size.model]); mv.style.setProperty('--poster', 'url(' + POSTERS[size.model] + ')'); }
          }
        }
        mv.setAttribute('alt', 'ORBIT ' + size.label + ' in ' + color.label + ', 3D view. Drag to rotate it.');
        applyTint(mv, color.tint);
      }
      dec.disabled = s.qty <= 1;
      inc.disabled = s.qty >= 9;
    }
    function addSelection() {
      var s = state();
      Cart.add({ kind: 'suitcase', size: s.size, color: s.color, qty: s.qty });
      s.addons.forEach(function (k) { Cart.add({ kind: 'addon', key: k, qty: 1 }); });
      $$('input[name="addon"]:checked', form).forEach(function (i) { i.checked = false; });
      qty.value = 1;
      update();
    }

    if (out.eta) {
      var now = new Date();
      out.eta.textContent = 'In stock · delivered ' + shortDate(addWorkingDays(now, 3)) + ' – ' + shortDate(addWorkingDays(now, 5));
    }
    if (mv) mv.addEventListener('load', function () { applyTint(mv, CAT.colors[state().color].tint); });
    form.addEventListener('change', update);
    qty.addEventListener('input', update);
    qty.addEventListener('blur', function () { qty.value = getQty(); update(); });
    dec.addEventListener('click', function () { qty.value = getQty() - 1; update(); });
    inc.addEventListener('click', function () { qty.value = getQty() + 1; update(); });
    form.addEventListener('submit', function (e) { e.preventDefault(); addSelection(); openDialog($('#cart')); });
    $('[data-buy-now]', form).addEventListener('click', function () { addSelection(); openCheckout(); });
    update();
  }

  /* ---------- 14. CHECKOUT SIMULADO ---------- */
  // No pide datos de tarjeta, no envía nada y no guarda los datos del formulario.
  function initCheckout() {
    var modal = $('#checkout');
    if (!modal) return;
    wireDialog(modal);
    var form = $('[data-checkout-form]', modal);
    var done = $('[data-order-done]', modal);
    var title = $('#checkout-title');
    var defaultTitle = title.textContent;
    var sum = {
      list: $('[data-sum-list]', modal), sub: $('[data-sum-subtotal]', modal), ship: $('[data-sum-shipping]', modal),
      total: $('[data-sum-total]', modal), btn: $('[data-sum-total-btn]', modal)
    };
    var emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    var rules = {
      email: function (v) { return emailRe.test(v) ? '' : 'Enter a valid email address.'; },
      name: function (v) { return v.length >= 2 ? '' : 'Enter your full name.'; },
      address: function (v) { return v.length >= 4 ? '' : 'Enter your street and number.'; },
      city: function (v) { return v.length >= 2 ? '' : 'Enter your city.'; },
      postcode: function (v) { return /^[A-Za-z0-9 -]{3,10}$/.test(v) ? '' : 'Enter a valid postcode.'; },
      country: function (v) { return v ? '' : 'Choose a country.'; }
    };

    function delivery() {
      var r = form.querySelector('input[name="delivery"]:checked');
      return { price: parseFloat(r.getAttribute('data-price')) || 0, min: parseInt(r.getAttribute('data-min'), 10) || 3, max: parseInt(r.getAttribute('data-max'), 10) || 5 };
    }
    function renderSummary() {
      var items = Cart.items(), sub = Cart.subtotal(), d = delivery();
      sum.list.innerHTML = items.map(function (it) {
        return '<li class="summary-item">' + thumbHTML(it) +
          '<span><strong>' + esc(it.name) + '</strong><span>' + esc(it.meta) + ' · × ' + it.qty + '</span></span>' +
          '<span>' + money(it.total) + '</span></li>';
      }).join('');
      sum.sub.textContent = money(sub);
      sum.ship.textContent = d.price ? money(d.price) : 'Free';
      sum.total.textContent = money(sub + d.price);
      sum.btn.textContent = money(sub + d.price);
    }
    function setError(name, msg) {
      var input = form.elements[name];
      var err = document.getElementById('co-' + name + '-err');
      if (err) err.textContent = msg;
      if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    }
    function validate() {
      var first = null;
      Object.keys(rules).forEach(function (name) {
        var input = form.elements[name];
        var msg = rules[name](input.value.trim());
        setError(name, msg);
        if (msg && !first) first = input;
      });
      return first;
    }
    function resetCheckout() {
      form.reset();
      Object.keys(rules).forEach(function (n) { setError(n, ''); });
      form.hidden = false;
      done.hidden = true;
      title.textContent = defaultTitle;
    }

    form.addEventListener('input', function (e) {
      var n = e.target.name;
      if (rules[n] && e.target.getAttribute('aria-invalid') === 'true' && !rules[n](e.target.value.trim())) setError(n, '');
    });
    form.addEventListener('change', function (e) { if (e.target.name === 'delivery') renderSummary(); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!Cart.count()) { closeDialog(modal); return; }
      var bad = validate();
      if (bad) { bad.focus(); return; }

      var d = delivery(), now = new Date();
      var name = form.elements.name.value.trim();
      var city = form.elements.city.value.trim();
      var code = city.normalize ? city.normalize('NFD').replace(/[̀-ͯ]/g, '') : city;
      code = code.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) || 'YOU';

      $('[data-done-name]', done).textContent = name.split(/\s+/)[0];
      $('[data-done-code]', done).textContent = code;
      $('[data-done-city]', done).textContent = city;
      $('[data-done-order]', done).textContent = 'ORB-' + String(Math.floor(100000 + Math.random() * 900000));
      $('[data-done-eta]', done).textContent = shortDate(addWorkingDays(now, d.min)) + ' – ' + shortDate(addWorkingDays(now, d.max));
      $('[data-done-items]', done).textContent = String(Cart.count());
      $('[data-done-total]', done).textContent = money(Cart.subtotal() + d.price);
      $('[data-done-email]', done).textContent = form.elements.email.value.trim();

      Cart.clear();
      form.reset();
      form.hidden = true;
      done.hidden = false;
      title.textContent = 'Order confirmed.';
      modal.scrollTop = 0;
      done.focus({ preventScroll: true });
    });
    modal.addEventListener('close', function () { if (!done.hidden) resetCheckout(); });

    openCheckout = function () {
      if (!Cart.count()) { openDialog($('#cart')); return; }
      if (!done.hidden) resetCheckout();
      renderSummary();
      openDialog(modal);
    };
    Cart.subscribe(function () { if (modal.open && !form.hidden) renderSummary(); });
  }

  /* ---------- 15. BARRA DE COMPRA MÓVIL ---------- */
  // Aparece al pasar el hero y se esconde en la tienda y en el footer.
  function initBuybar() {
    var bar = $('[data-buybar]');
    if (!bar || !hasIO) return;
    var watched = [$('.hero'), $('#shop'), $('.site-footer')].filter(Boolean);
    var visible = watched.map(function () { return true; });
    function update() {
      var show = !visible.some(Boolean);
      bar.classList.toggle('is-visible', show);
      bar.inert = !show;
      bar.setAttribute('aria-hidden', String(!show));
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { visible[watched.indexOf(en.target)] = en.isIntersecting; });
      update();
    }, { threshold: 0 });
    watched.forEach(function (el) { io.observe(el); });
  }

  /* ---------- 16. ARRANQUE ---------- */
  safe(initHeader, 'header');
  safe(initActiveLink, 'active link');
  safe(initReveal, 'reveal');
  safe(initViewers, '3d viewers');
  safe(initHeroFollow, 'hero follow');
  safe(initFollowScene, 'follow scene');
  safe(initGallery, 'gallery');
  safe(initAppTabs, 'app tabs');
  safe(initExplore, 'explore');
  safe(initAccordions, 'accordions');
  safe(readCatalog, 'catalog');
  safe(function () { Cart.init(); }, 'cart');
  safe(initCartUI, 'cart ui');
  safe(initMenu, 'menu');
  safe(initShop, 'shop');
  safe(initCheckout, 'checkout');
  safe(initBuybar, 'buybar');
  safe(function () { $$('[data-year]').forEach(function (el) { el.textContent = String(new Date().getFullYear()); }); }, 'year');
})();
