(function () {
  'use strict';

  var $ = function (selector, context) { return (context || document).querySelector(selector); };
  var $$ = function (selector, context) { return Array.prototype.slice.call((context || document).querySelectorAll(selector)); };
  var reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var reduced = reducedQuery.matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  var names = ['inicio', 'productos', 'neumaticos', 'cobertura', 'contacto'];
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
    ['¡Hola! Soy tu copiloto en ruta.', 'Tu flota no se detiene. ¡Yo te ayudo!', 'Desliza verticalmente para explorar.'],
    ['Todo lo que necesita tu flota, en un solo lugar.', 'Desliza las tarjetas. ¡Hay más soluciones!', 'Repuestos, filtros, frenos y mucho más.'],
    ['Primero elige una marca; después veremos el stock.', 'Un modelo por pantalla para elegir sin apuros.', '¿Otra medida? ¡Pregúntale a Sergio!'],
    ['De Huasco a Ovalle: ¡yo voy contigo!', 'III y IV Región conectadas. ¡Rueda que rueda!', 'Llevamos tus repuestos a faena, empresa o ruta.'],
    ['Sergio está a un mensaje. ¡Hablemos!', 'Ten a mano la medida o el repuesto que buscas.', '¡Un mensaje y tu flota vuelve a rodar!']
  ];
  var messageIndexes = [0, 0, 0, 0, 0];

  /* Accessible letter-by-letter headings. */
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
      bubbleTimer = window.setTimeout(hideBubble, 4300);
    }
  }

  function queueBubble(text, delay) {
    window.clearTimeout(bubbleQueueTimer);
    hideBubble();
    bubbleQueueTimer = window.setTimeout(function () { showBubble(text, true); }, delay);
  }

  function updateTheme(index) {
    var dark = index === 2 || index === 4;
    themeMeta.setAttribute('content', dark ? '#111111' : (index === 1 ? '#ffffff' : '#ffd400'));
  }

  function setScene(index) {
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
    if (index === 2) setTireStep(0, false);

    if (document.body.classList.contains('intro-running')) hideBubble();
    else queueBubble(mascotMessages[index][0], index === 0 ? 250 : 700);

    if (index === 3) {
      window.requestAnimationFrame(function () {
        renderRoute();
        startRouteLoop();
      });
    }
  }

  function go(index) {
    if (index < 0 || index >= scenes.length || index === current || busy) return;
    try { history.replaceState(null, '', '#' + names[index]); } catch (error) { /* Local previews may not allow history changes. */ }

    if (reduced) {
      setScene(index);
      return;
    }

    busy = true;
    hideBubble();
    wipe.classList.remove('go');
    void wipe.offsetWidth;
    wipe.classList.add('go');
    window.setTimeout(function () { setScene(index); }, 350);
    window.setTimeout(function () {
      wipe.classList.remove('go');
      busy = false;
    }, 1040);
  }

  document.addEventListener('click', function (event) {
    var trigger = event.target.closest('[data-go]');
    if (!trigger) return;
    event.preventDefault();
    go(Number(trigger.dataset.go));
  });

  window.addEventListener('hashchange', function () {
    var index = names.indexOf(location.hash.slice(1));
    if (index > -1) go(index);
  });

  /* Main scenes use vertical wheel gestures; there is no page scrollbar. */
  window.addEventListener('wheel', function (event) {
    if (window.innerWidth < 900 || busy || wheelLocked || Math.abs(event.deltaY) < 24) return;
    if (event.target.closest('[data-no-swipe], .dock, .top, .fox')) return;
    wheelLocked = true;
    go(current + (event.deltaY > 0 ? 1 : -1));
    window.setTimeout(function () { wheelLocked = false; }, 950);
  }, { passive: true });

  /* Two internal tire steps and one tire model at a time. */
  var tirePanels = [$('#brandsStep'), $('#catalogStep')];
  var tireStep = 0;
  var tireStepTitle = $('#tireStepTitle');
  var tireEyebrow = $('#tireEyebrow');
  var stepLabels = [$('#stepLabelBrands'), $('#stepLabelCatalog')];
  var stepper = $('.tire-stepper');

  function setTireStep(index, animate) {
    var previous = tireStep;
    tireStep = index;
    tirePanels.forEach(function (panel, panelIndex) {
      var active = panelIndex === index;
      panel.hidden = !active;
      panel.inert = !active;
      panel.classList.toggle('active', active);
      panel.classList.remove('step-forward', 'step-backward');
      if (active && animate !== false) {
        void panel.offsetWidth;
        panel.classList.add(index >= previous ? 'step-forward' : 'step-backward');
      }
    });
    stepLabels.forEach(function (label, labelIndex) { label.classList.toggle('active', labelIndex === index); });
    stepper.style.setProperty('--step', index);
    tireEyebrow.textContent = index === 0 ? 'Paso 01 · Nuestras marcas' : 'Paso 02 · Stock disponible';
    tireStepTitle.textContent = index === 0 ? 'Nuestras marcas' : 'Catálogo en stock';
    $('.scene-tires').dataset.step = index;
  }

  $('#toCatalog').addEventListener('click', function () { setTireStep(1, true); });
  $('#backToBrands').addEventListener('click', function () { setTireStep(0, true); });

  var tireCards = $$('#tireShowcase .tire-card');
  var catalogDots = $$('#catalogDots button');
  var catalogCounter = $('#catalogCounter');
  var previousCatalog = $('#catalogPrev');
  var nextCatalog = $('#catalogNext');
  var showcase = $('#tireShowcase');
  var catalogIndex = 0;

  function showCatalogModel(index, direction) {
    var nextIndex = Math.max(0, Math.min(tireCards.length - 1, index));
    var movement = typeof direction === 'number' ? direction : (nextIndex >= catalogIndex ? 1 : -1);
    catalogIndex = nextIndex;
    tireCards.forEach(function (card, cardIndex) {
      var active = cardIndex === catalogIndex;
      card.hidden = !active;
      card.inert = !active;
      card.classList.toggle('active', active);
      card.classList.remove('model-next', 'model-previous');
      if (active) {
        void card.offsetWidth;
        card.classList.add(movement >= 0 ? 'model-next' : 'model-previous');
      }
    });
    catalogDots.forEach(function (dot, dotIndex) {
      var active = dotIndex === catalogIndex;
      dot.classList.toggle('active', active);
      if (active) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    });
    catalogCounter.textContent = String(catalogIndex + 1).padStart(2, '0') + ' / ' + String(tireCards.length).padStart(2, '0');
    previousCatalog.disabled = catalogIndex === 0;
    nextCatalog.disabled = catalogIndex === tireCards.length - 1;
    var model = $('h3', tireCards[catalogIndex]).textContent;
    showcase.setAttribute('aria-label', 'Modelo ' + (catalogIndex + 1) + ' de ' + tireCards.length + ': ' + model + '. Desliza o usa las flechas para cambiar');
  }

  function moveCatalog(direction) {
    showCatalogModel(catalogIndex + direction, direction);
  }

  previousCatalog.addEventListener('click', function () { moveCatalog(-1); });
  nextCatalog.addEventListener('click', function () { moveCatalog(1); });
  catalogDots.forEach(function (dot) {
    dot.addEventListener('click', function () { showCatalogModel(Number(dot.dataset.model)); });
  });

  /* Vertical swipes change scene. Horizontal swipes advance tire steps/models. */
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

    if (horizontal && !nativeRail) {
      if (current === 2) {
        if (tireStep === 0) {
          if (deltaX > 0) setTireStep(1, true);
          else go(1);
        } else if (deltaX > 0) {
          if (catalogIndex < tireCards.length - 1) moveCatalog(1);
          else go(3);
        } else if (catalogIndex > 0) moveCatalog(-1);
        else setTireStep(0, true);
      } else go(current + (deltaX > 0 ? 1 : -1));
    } else if (vertical && !nativeRail) go(current + (deltaY > 0 ? 1 : -1));
  }, { passive: true });

  document.addEventListener('keydown', function (event) {
    if (event.target.closest('input, textarea, select')) return;
    var horizontalRail = event.target.closest('[data-no-swipe]');
    if ((event.key === 'ArrowRight' || event.key === 'ArrowLeft') && horizontalRail) return;

    if (event.key === 'ArrowDown' || event.key === 'PageDown') {
      event.preventDefault();
      go(current + 1);
    } else if (event.key === 'ArrowUp' || event.key === 'PageUp') {
      event.preventDefault();
      go(current - 1);
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      var direction = event.key === 'ArrowRight' ? 1 : -1;
      if (current === 2) {
        event.preventDefault();
        if (tireStep === 0) {
          if (direction > 0) setTireStep(1, true);
          else go(1);
        } else if (direction > 0 && catalogIndex < tireCards.length - 1) moveCatalog(1);
        else if (direction < 0 && catalogIndex > 0) moveCatalog(-1);
        else if (direction < 0) setTireStep(0, true);
        else go(3);
      } else {
        event.preventDefault();
        go(current + direction);
      }
    }
  });

  /* Mascot reactions. Messages appear after transitions and then retreat. */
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

  /* One 3D wheel following the route on the real geographic image. */
  var route = $('#rt');
  var map = $('#coverageMap');
  var mapStage = $('#mapStage');
  var routeWheel = $('#routeWheel');
  var routeProgress = $('#routeProgress');
  var routeToggle = $('#routeToggle');
  var mapPins = $$('.map-pin[data-stop]');
  var routeLength = route.getTotalLength();
  var routePlaying = !reduced;
  var routeElapsed = 0;
  var routeFrame = null;
  var routeLastTime = 0;
  var routeDuration = 19000;

  function renderRoute() {
    if (!route || current !== 3 || !map.getScreenCTM()) return;
    var phase = (routeElapsed % routeDuration) / routeDuration;
    var progress = phase < .5 ? phase * 2 : (1 - phase) * 2;
    var point = route.getPointAtLength(progress * routeLength);
    var svgPoint = map.createSVGPoint();
    svgPoint.x = point.x;
    svgPoint.y = point.y;
    var screenPoint = svgPoint.matrixTransform(map.getScreenCTM());
    var bounds = mapStage.getBoundingClientRect();

    routeWheel.style.left = (screenPoint.x - bounds.left) + 'px';
    routeWheel.style.top = (screenPoint.y - bounds.top) + 'px';
    routeProgress.style.transform = 'scaleX(' + progress.toFixed(4) + ')';

    var travel = phase < .5 ? progress : 1 + (phase - .5) * 2;
    routeWheel.style.setProperty('--roll', (travel * 1440) + 'deg');
    var activePin = Math.max(0, Math.min(mapPins.length - 1, Math.round(progress * (mapPins.length - 1))));
    mapPins.forEach(function (pin, index) { pin.classList.toggle('active', index === activePin); });
  }

  function routeTick(time) {
    var delta = routeLastTime ? Math.min(time - routeLastTime, 60) : 0;
    routeLastTime = time;
    if (routePlaying && current === 3 && !document.hidden) routeElapsed += delta;
    renderRoute();
    if (routePlaying && current === 3 && !document.hidden) routeFrame = window.requestAnimationFrame(routeTick);
    else {
      routeFrame = null;
      routeLastTime = 0;
    }
  }

  function startRouteLoop() {
    if (routeFrame || !routePlaying || current !== 3 || document.hidden) return;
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
    window.requestAnimationFrame(renderRoute);
  }, { passive: true });

  /* Intro: logo, mascot, message and only then the active scene. */
  var intro = $('#intro');
  var introFinished = false;
  var introTimer;
  var introExitTimer;

  function setPageInert(value) {
    $('#presentation').inert = value;
    $('#dock').inert = value;
    $('.top').inert = value;
  }

  function finishIntro(immediate) {
    if (introFinished) return;
    introFinished = true;
    window.clearTimeout(introTimer);
    window.clearTimeout(introExitTimer);
    try { sessionStorage.setItem('seoIntroSeen', '1'); } catch (error) { /* Storage can be disabled. */ }

    function reveal() {
      intro.hidden = true;
      document.body.classList.remove('intro-running');
      document.body.classList.add('intro-done');
      setPageInert(false);
      hideBubble();
    }

    if (immediate || reduced) reveal();
    else {
      intro.classList.add('intro-leaving');
      introExitTimer = window.setTimeout(reveal, 520);
    }
  }

  reducedQuery.addEventListener('change', function (event) {
    reduced = event.matches;
    if (reduced) {
      routePlaying = false;
      if (!introFinished) finishIntro(true);
    }
    updateRouteButton();
  });

  /* Initial state also supports direct links such as #neumaticos. */
  var start = names.indexOf(location.hash.slice(1));
  showCatalogModel(0, 1);
  setTireStep(0, false);
  updateRouteButton();
  setScene(start > -1 ? start : 0);
  void document.body.offsetWidth;
  document.body.classList.add('is-ready');

  var introSeen = false;
  try { introSeen = sessionStorage.getItem('seoIntroSeen') === '1'; } catch (error) { /* Storage can be disabled. */ }
  if (introSeen || reduced) finishIntro(true);
  else {
    setPageInert(true);
    introTimer = window.setTimeout(function () { finishIntro(false); }, 2850);
  }
  $('#introSkip').addEventListener('click', function () { finishIntro(false); });
  window.requestAnimationFrame(renderRoute);
})();
