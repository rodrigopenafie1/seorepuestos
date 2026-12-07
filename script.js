(function () {
  'use strict';

  var $ = function (selector, context) { return (context || document).querySelector(selector); };
  var $$ = function (selector, context) { return Array.prototype.slice.call((context || document).querySelectorAll(selector)); };
  var reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var reduced = reducedQuery.matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  var names = ['inicio', 'productos', 'marcas', 'neumaticos', 'cobertura', 'contacto'];
  var scenes = $$('.scene');
  var dockButtons = $$('#dock button');
  var wipe = $('#wipe');
  var bubble = $('#bub');
  var bubbleText = $('#bubbleText');
  var pageProgress = $('#pageProgress');
  var themeMeta = $('meta[name="theme-color"]');
  var current = -1;
  var busy = false;
  var wheelLocked = false;
  var bubbleTimer;
  var bubbleQueueTimer;

  var mascotMessages = [
    ['¡Hola! En SEO Repuestos te ayudamos a cotizar rápido.', 'Desde 2016 manteniendo tu flota en marcha.', 'Desliza verticalmente para explorar.'],
    ['Mercedes-Benz, Volvo, Scania, Mobil, Frasle y más.', 'También contamos con Arriendo de Maquinaria.', 'Desliza las tarjetas para ver todas las líneas.'],
    ['Toca cualquier marca para cotizar directo por WhatsApp.', 'Tenemos 18 marcas de neumáticos disponibles.', 'Copartner y Maxwind son algunas de nuestras marcas destacadas.'],
    ['Filtra por carretera, tracción o industrial.', 'Usa las flechas para recorrer el catálogo.', '¿Otra medida? ¡Pregúntale a Sergio!'],
    ['Presencia diaria en terreno en la III y IV Región.', 'De Huasco a Ovalle, pasando por Vicuña.', 'Toca cualquier ciudad para ver la ruta.'],
    ['Sergio Olmedo te responderá directamente.', 'Puedes copiar nuestro RUT con un toque.', '¡Un mensaje y tu flota vuelve a rodar!']
  ];
  var messageIndexes = [0, 0, 0, 0, 0, 0];

  /* Títulos animados letra por letra */
  $$('.split').forEach(function (element) {
    var text = element.textContent.trim();
    var letterIndex = 0;
    element.setAttribute('aria-label', text);
    element.textContent = '';
    text.split(' ').forEach(function (word, wordIndex, words) {
      var wordElement = document.createElement('span');
      wordElement.className = 'word';
      wordElement.setAttribute('aria-hidden', 'true');
      word.split('').forEach(function (character) {
        var letter = document.createElement('span');
        letter.className = 'l';
        letter.textContent = character;
        letter.style.setProperty('--i', letterIndex++);
        wordElement.appendChild(letter);
      });
      element.appendChild(wordElement);
      if (wordIndex < words.length - 1) {
        element.appendChild(document.createTextNode(' '));
        letterIndex++;
      }
    });
  });

  function hideBubble() {
    window.clearTimeout(bubbleTimer);
    bubble.classList.add('is-hidden');
    bubble.classList.remove('pop');
  }

  function showBubble(text, autoHide) {
    window.clearTimeout(bubbleTimer);
    window.clearTimeout(bubbleQueueTimer);
    bubbleText.textContent = text;
    bubble.classList.remove('is-hidden', 'pop');
    void bubble.offsetWidth;
    bubble.classList.add('pop');
    if (autoHide !== false) {
      bubbleTimer = window.setTimeout(hideBubble, 4200);
    }
  }

  function queueBubble(text, delay) {
    window.clearTimeout(bubbleQueueTimer);
    if (document.body.classList.contains('is-loading')) return;
    hideBubble();
    bubbleQueueTimer = window.setTimeout(function () { showBubble(text, true); }, delay);
  }

  function updateTheme(index) {
    var dark = index === 2 || index === 3 || index === 5;
    themeMeta.setAttribute('content', dark ? '#111111' : (index === 1 ? '#ffffff' : '#ffd400'));
  }

  function scrollToProductCard(cardIndex) {
    var rail = $('#cards');
    var targetCard = rail && rail.querySelector('[data-card-idx="' + cardIndex + '"]');
    if (!rail || !targetCard) return;
    targetCard.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', inline: 'start', block: 'nearest' });
  }

  function setScene(index, cardIndex) {
    current = index;
    document.body.dataset.s = index;
    updateTheme(index);

    scenes.forEach(function (scene, sceneIndex) {
      var active = sceneIndex === index;
      scene.classList.toggle('on', active);
      scene.setAttribute('aria-hidden', String(!active));
      scene.inert = !active;
    });

    dockButtons.forEach(function (button, buttonIndex) {
      if (buttonIndex === index) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });

    pageProgress.style.transform = 'scaleX(' + ((index + 1) / scenes.length) + ')';
    messageIndexes[index] = 0;
    if (index === 3) renderCatalog(0);

    if (index === 1 && typeof cardIndex === 'number') {
      window.setTimeout(function () { scrollToProductCard(cardIndex); }, 120);
    }

    queueBubble(mascotMessages[index][0], index === 0 ? 350 : 650);

    if (index === 4) {
      window.requestAnimationFrame(function () {
        cacheMapMetrics();
        renderRoute();
        startRouteLoop();
      });
    }
  }

  function go(index, cardIndex) {
    if (document.body.classList.contains('is-loading') || index < 0 || index >= scenes.length || busy) return;
    if (index === current) {
      if (index === 1 && typeof cardIndex === 'number') scrollToProductCard(cardIndex);
      return;
    }

    try { history.replaceState(null, '', '#' + names[index]); } catch (e) {}

    if (reduced) {
      setScene(index, cardIndex);
      return;
    }

    busy = true;
    hideBubble();
    wipe.classList.remove('go');
    void wipe.offsetWidth;
    wipe.classList.add('go');
    window.setTimeout(function () { setScene(index, cardIndex); }, 350);
    window.setTimeout(function () {
      wipe.classList.remove('go');
      busy = false;
    }, 1000);
  }

  document.addEventListener('click', function (event) {
    var trigger = event.target.closest('[data-go]');
    if (!trigger) return;
    event.preventDefault();
    var cardIdx = trigger.dataset.card !== undefined ? Number(trigger.dataset.card) : undefined;
    go(Number(trigger.dataset.go), cardIdx);
  });

  window.addEventListener('hashchange', function () {
    var index = names.indexOf(location.hash.slice(1));
    if (index > -1) go(index);
  });

  window.addEventListener('wheel', function (event) {
    if (window.innerWidth < 900 || busy || wheelLocked || Math.abs(event.deltaY) < 24) return;
    if (event.target.closest('[data-no-swipe], .dock, .top, .fox')) return;
    wheelLocked = true;
    go(current + (event.deltaY > 0 ? 1 : -1));
    window.setTimeout(function () { wheelLocked = false; }, 950);
  }, { passive: true });

  /* Copiar al portapapeles + Toast */
  var toast = $('#toast');
  var toastTimer;
  function showToast(msg) {
    toast.textContent = msg;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toast.hidden = true; }, 2400);
  }

  $$('.copy-trigger').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var text = btn.dataset.copy;
      var msg = btn.dataset.msg || 'Copiado al portapapeles';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { showToast(msg); });
      } else {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); showToast(msg); } catch (e) {}
        document.body.removeChild(ta);
      }
    });
  });

  /* Catálogo de neumáticos multipantalla con filtros */
  var allTireCards = $$('#tireShowcase .tire-card');
  var filterButtons = $$('#catalogFilters button');
  var catalogDotsWrap = $('#catalogDots');
  var catalogCounter = $('#catalogCounter');
  var previousCatalog = $('#catalogPrev');
  var nextCatalog = $('#catalogNext');
  var showcase = $('#tireShowcase');
  var activeFilter = 'all';
  var catalogPage = 0;

  function getPerPage() {
    var w = window.innerWidth;
    if (w >= 1150) return 4;
    if (w >= 900) return 3;
    if (w >= 600) return 2;
    return 1;
  }

  function getFilteredCards() {
    return allTireCards.filter(function (card) {
      return activeFilter === 'all' || card.dataset.cat === activeFilter;
    });
  }

  function renderCatalog(direction) {
    var filtered = getFilteredCards();
    var perPage = getPerPage();
    var totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
    catalogPage = Math.max(0, Math.min(totalPages - 1, catalogPage));

    var startIdx = catalogPage * perPage;
    var visibleCards = filtered.slice(startIdx, startIdx + perPage);
    showcase.style.setProperty('--cols', Math.min(perPage, Math.max(1, visibleCards.length)));

    allTireCards.forEach(function (card) {
      var show = visibleCards.indexOf(card) !== -1;
      card.hidden = !show;
      card.inert = !show;
      card.classList.remove('model-next', 'model-previous');
      if (show && direction) {
        void card.offsetWidth;
        card.classList.add(direction > 0 ? 'model-next' : 'model-previous');
      }
    });

    catalogCounter.textContent = String(catalogPage + 1).padStart(2, '0') + ' / ' + String(totalPages).padStart(2, '0');
    previousCatalog.disabled = catalogPage === 0;
    nextCatalog.disabled = catalogPage >= totalPages - 1;

    catalogDotsWrap.textContent = '';
    for (var p = 0; p < totalPages; p++) {
      var dot = document.createElement('button');
      dot.type = 'button';
      dot.dataset.page = p;
      dot.setAttribute('aria-label', 'Página ' + (p + 1));
      if (p === catalogPage) {
        dot.classList.add('active');
        dot.setAttribute('aria-current', 'true');
      }
      dot.addEventListener('click', function () {
        var target = Number(this.dataset.page);
        var dir = target >= catalogPage ? 1 : -1;
        catalogPage = target;
        renderCatalog(dir);
      });
      catalogDotsWrap.appendChild(dot);
    }
  }

  function moveCatalog(direction) {
    catalogPage += direction;
    renderCatalog(direction);
  }

  previousCatalog.addEventListener('click', function () { moveCatalog(-1); });
  nextCatalog.addEventListener('click', function () { moveCatalog(1); });

  filterButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      activeFilter = btn.dataset.filter;
      catalogPage = 0;
      filterButtons.forEach(function (b) { b.classList.toggle('active', b === btn); });
      renderCatalog(1);
    });
  });

  /* Gestos táctiles */
  var touchX = 0;
  var touchY = 0;
  var touchBlocked = false;
  window.addEventListener('touchstart', function (event) {
    touchX = event.touches[0].clientX;
    touchY = event.touches[0].clientY;
    touchBlocked = Boolean(event.target.closest('.dock, .top, .fox'));
  }, { passive: true });

  window.addEventListener('touchend', function (event) {
    if (touchBlocked || busy) return;
    var deltaX = touchX - event.changedTouches[0].clientX;
    var deltaY = touchY - event.changedTouches[0].clientY;
    var horizontal = Math.abs(deltaX) > 52 && Math.abs(deltaX) > Math.abs(deltaY) * 1.2;
    var vertical = Math.abs(deltaY) > 58 && Math.abs(deltaY) > Math.abs(deltaX) * 1.2;
    var nativeRail = event.target.closest('[data-no-swipe]');

    if (horizontal && current === 3 && event.target.closest('#tireShowcase')) {
      var totalPages = Math.max(1, Math.ceil(getFilteredCards().length / getPerPage()));
      if (deltaX > 0 && catalogPage < totalPages - 1) moveCatalog(1);
      else if (deltaX < 0 && catalogPage > 0) moveCatalog(-1);
      return;
    }

    if (vertical && !nativeRail) {
      go(current + (deltaY > 0 ? 1 : -1));
    }
  }, { passive: true });

  document.addEventListener('keydown', function (event) {
    if (event.target.closest('input, textarea, select')) return;
    var horizontalRail = event.target.closest('#cards');
    if ((event.key === 'ArrowRight' || event.key === 'ArrowLeft') && horizontalRail) return;

    if (event.key === 'ArrowDown' || event.key === 'PageDown') {
      event.preventDefault();
      go(current + 1);
    } else if (event.key === 'ArrowUp' || event.key === 'PageUp') {
      event.preventDefault();
      go(current - 1);
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      var direction = event.key === 'ArrowRight' ? 1 : -1;
      if (current === 3) {
        event.preventDefault();
        var totalPages = Math.max(1, Math.ceil(getFilteredCards().length / getPerPage()));
        if (direction > 0 && catalogPage < totalPages - 1) moveCatalog(1);
        else if (direction < 0 && catalogPage > 0) moveCatalog(-1);
        else go(current + direction);
      } else {
        event.preventDefault();
        go(current + direction);
      }
    }
  });

  /* Mascota */
  var mascot = $('#fox');
  var mascotButton = $('#mascotButton');
  var sparks = $('#mascotSparks');
  var excitementTimer;

  mascotButton.addEventListener('click', function () {
    var index = Math.max(0, current);
    messageIndexes[index] = (messageIndexes[index] + 1) % mascotMessages[index].length;
    showBubble(mascotMessages[index][messageIndexes[index]], true);
    if (reduced) return;

    mascot.classList.remove('excited');
    void mascot.offsetWidth;
    mascot.classList.add('excited');
    window.clearTimeout(excitementTimer);
    excitementTimer = window.setTimeout(function () { mascot.classList.remove('excited'); }, 780);

    sparks.textContent = '';
    for (var i = 0; i < 12; i++) {
      var particle = document.createElement('span');
      var angle = (Math.PI * 2 * i) / 12;
      var distance = 50 + (i % 4) * 15;
      particle.style.setProperty('--dx', Math.cos(angle) * distance + 'px');
      particle.style.setProperty('--dy', Math.sin(angle) * distance - 25 + 'px');
      sparks.appendChild(particle);
    }
    window.setTimeout(function () { sparks.textContent = ''; }, 900);
  });

  if (finePointer.matches && !reduced) {
    var pointerFrame = null;
    var pointerX = 0;
    var pointerY = 0;
    window.addEventListener('mousemove', function (event) {
      pointerX = (event.clientX / window.innerWidth - .5) * 2;
      pointerY = (event.clientY / window.innerHeight - .5) * 2;
      if (pointerFrame) return;
      pointerFrame = window.requestAnimationFrame(function () {
        document.body.style.setProperty('--mx', pointerX.toFixed(3));
        document.body.style.setProperty('--my', pointerY.toFixed(3));
        pointerFrame = null;
      });
    }, { passive: true });
  }

  /* Ruta optimizada */
  var route = $('#rt');
  var map = $('#coverageMap');
  var mapStage = $('#mapStage');
  var routeWheel = $('#routeWheel');
  var routeProgress = $('#routeProgress');
  var routeToggle = $('#routeToggle');
  var currentStopName = $('#currentStopName');
  var mapPins = $$('.map-pin[data-stop]');
  var cityButtons = $$('#cityButtons button[data-stop]');
  var routeLength = route.getTotalLength();
  var routePlaying = !reduced;
  var routeElapsed = 0;
  var routeFrame = null;
  var routeLastTime = 0;
  var routeDuration = 22000;
  var cachedCTM = null;
  var cachedBounds = null;

  function cacheMapMetrics() {
    if (!map || !mapStage) return;
    cachedCTM = map.getScreenCTM();
    cachedBounds = mapStage.getBoundingClientRect();
  }

  var stopProgress = mapPins.map(function (pin) {
    var match = /translate\(([^,\s]+)[\s,]+([^)]+)\)/.exec(pin.getAttribute('transform'));
    var tx = match ? parseFloat(match[1]) : 0;
    var ty = match ? parseFloat(match[2]) : 0;
    var bestLen = 0;
    var bestDist = Infinity;
    for (var l = 0; l <= routeLength; l += 6) {
      var p = route.getPointAtLength(l);
      var d = Math.hypot(p.x - tx, p.y - ty);
      if (d < bestDist) {
        bestDist = d;
        bestLen = l;
      }
    }
    return bestLen / routeLength;
  });

  function renderRoute() {
    if (!route || current !== 4) return;
    if (!cachedCTM || !cachedBounds) cacheMapMetrics();
    if (!cachedCTM || !cachedBounds) return;

    var phase = (routeElapsed % routeDuration) / routeDuration;
    var goingForward = phase < .5;
    var progress = goingForward ? phase * 2 : (1 - phase) * 2;
    var dist = progress * routeLength;
    var point = route.getPointAtLength(dist);

    var svgPoint = map.createSVGPoint();
    svgPoint.x = point.x;
    svgPoint.y = point.y;
    var screenPoint = svgPoint.matrixTransform(cachedCTM);

    routeWheel.style.left = (screenPoint.x - cachedBounds.left) + 'px';
    routeWheel.style.top = (screenPoint.y - cachedBounds.top) + 'px';
    routeProgress.style.transform = 'scaleX(' + progress.toFixed(4) + ')';

    var travel = goingForward ? progress : 1 + (phase - .5) * 2;
    routeWheel.style.setProperty('--roll', (travel * 1800) + 'deg');

    var activePin = 0;
    var minDiff = Infinity;
    stopProgress.forEach(function (sp, idx) {
      var diff = Math.abs(sp - progress);
      if (diff < minDiff) {
        minDiff = diff;
        activePin = idx;
      }
    });

    mapPins.forEach(function (pin, index) { pin.classList.toggle('active', index === activePin); });
    cityButtons.forEach(function (btn, index) { btn.classList.toggle('active', index === activePin); });
    if (currentStopName && mapPins[activePin]) {
      currentStopName.textContent = mapPins[activePin].dataset.city || '';
    }
  }

  function jumpToStop(stopIndex) {
    var targetProgress = stopProgress[stopIndex];
    if (typeof targetProgress !== 'number') return;
    routeElapsed = (targetProgress / 2) * routeDuration;
    renderRoute();
  }

  cityButtons.forEach(function (btn) {
    btn.addEventListener('click', function () { jumpToStop(Number(btn.dataset.stop)); });
  });
  mapPins.forEach(function (pin) {
    pin.addEventListener('click', function () { jumpToStop(Number(pin.dataset.stop)); });
  });

  function routeTick(time) {
    var delta = routeLastTime ? Math.min(time - routeLastTime, 60) : 0;
    routeLastTime = time;
    if (routePlaying && current === 4 && !document.hidden) routeElapsed += delta;
    renderRoute();
    if (routePlaying && current === 4 && !document.hidden) routeFrame = window.requestAnimationFrame(routeTick);
    else {
      routeFrame = null;
      routeLastTime = 0;
    }
  }

  function startRouteLoop() {
    if (routeFrame || !routePlaying || current !== 4 || document.hidden) return;
    routeLastTime = 0;
    routeFrame = window.requestAnimationFrame(routeTick);
  }

  function updateRouteButton() {
    routeToggle.setAttribute('aria-pressed', String(!routePlaying));
    routeToggle.setAttribute('aria-label', routePlaying ? 'Pausar recorrido de la rueda' : 'Iniciar recorrido de la rueda');
    $('use', routeToggle).setAttribute('href', routePlaying ? '#pause' : '#play');
    $('span', routeToggle).textContent = routePlaying ? 'Pausar' : 'Recorrer';
  }

  routeToggle.addEventListener('click', function () {
    routePlaying = !routePlaying;
    updateRouteButton();
    if (routePlaying) startRouteLoop();
  });

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) startRouteLoop();
  });

  window.addEventListener('resize', function () {
    window.requestAnimationFrame(function () {
      cacheMapMetrics();
      renderRoute();
      if (current === 3) renderCatalog(0);
    });
  }, { passive: true });

  reducedQuery.addEventListener('change', function (event) {
    reduced = event.matches;
    if (reduced) routePlaying = false;
    updateRouteButton();
  });

  /* Intro: el zorro sale del cargador y aterriza en su posición real */
  var loader = $('#siteLoader');
  var loaderMascot = $('#loaderMascot');
  var introExiting = false;
  var introCompleted = false;
  var introFallback;

  function completeIntro() {
    if (introCompleted) return;
    introCompleted = true;
    window.clearTimeout(introFallback);
    if (loader) loader.hidden = true;
    document.body.classList.remove('is-loading', 'is-entering');
    document.body.classList.add('is-loaded', 'is-ready');
    queueBubble(mascotMessages[Math.max(0, current)][0], 550);
  }

  function beginIntroExit() {
    if (introExiting || introCompleted) return;
    introExiting = true;
    if (!loader || !loaderMascot || reduced || typeof loaderMascot.animate !== 'function') {
      completeIntro();
      return;
    }

    var target = mascot.getBoundingClientRect();
    var origin = loaderMascot.getBoundingClientRect();
    if (!target.width || !origin.width) {
      completeIntro();
      return;
    }

    var scale = target.width / origin.width;
    var dx = target.left + target.width / 2 - (origin.left + origin.width / 2);
    var dy = target.top + target.height / 2 - (origin.top + origin.height / 2);
    var loaderImage = $('img', loaderMascot);
    loaderImage.style.animation = 'none';
    document.body.classList.add('is-entering');
    loader.classList.add('is-exiting');

    var flight = loaderMascot.animate([
      { transform: 'translate(0, 0) scale(1) rotate(0deg)' },
      { transform: 'translate(' + (dx * .52) + 'px, ' + (dy * .52 - 34) + 'px) scale(' + ((1 + scale) / 2) + ') rotate(-5deg)', offset: .55 },
      { transform: 'translate(' + dx + 'px, ' + dy + 'px) scale(' + scale + ') rotate(0deg)' }
    ], { duration: 950, easing: 'cubic-bezier(.65, 0, .2, 1)', fill: 'forwards' });
    flight.onfinish = completeIntro;
    flight.oncancel = completeIntro;
    window.setTimeout(completeIntro, 1400);
  }

  function initIntro() {
    if (!loader) {
      completeIntro();
      return;
    }
    var startedAt = Date.now();
    var minimumTime = reduced ? 150 : 1450;
    function scheduleExit() {
      var remaining = Math.max(0, minimumTime - (Date.now() - startedAt));
      window.setTimeout(beginIntroExit, remaining);
    }
    if (document.readyState === 'complete') scheduleExit();
    else window.addEventListener('load', scheduleExit, { once: true });
    introFallback = window.setTimeout(beginIntroExit, reduced ? 400 : 3000);
  }

  /* Inicio */
  var start = names.indexOf(location.hash.slice(1));
  renderCatalog(0);
  updateRouteButton();
  setScene(start > -1 ? start : 0);
  void document.body.offsetWidth;
  window.requestAnimationFrame(function () {
    cacheMapMetrics();
    renderRoute();
  });
  initIntro();
})();