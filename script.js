(function () {
  'use strict';

  var $ = function (selector, context) { return (context || document).querySelector(selector); };
  var $$ = function (selector, context) { return Array.prototype.slice.call((context || document).querySelectorAll(selector)); };
  var reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var reduced = reducedQuery.matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  var names = ['inicio', 'productos', 'cobertura', 'catalogo', 'contacto'];
  var scenes = $$('.scene');
  var dockButtons = $$('#dock button');
  var wipe = $('#wipe');
  var bubble = $('#bub');
  var bubbleText = $('#bubbleText');
  var pageProgress = $('#pageProgress');
  var scrollHint = $('#scrollHint');
  var scrollHintTimer = null;
  var scrollHintHideTimer = null;
  var contactHintShown = false;
  var themeMeta = $('meta[name="theme-color"]');
  var current = -1;
  var busy = false;
  var wheelLocked = false;
  var bubbleTimer;
  var bubbleQueueTimer;
  var heroVideo = $('#heroWheelVideo');
  var heroVideoTimer;
  var heroVideoUnavailable = false;
  var heroVideoLoops = 0;
  var heroVideoFinished = false;
  var HERO_VIDEO_LOOPS = 3;
  var heroConnection = navigator.connection;
  var heroSaveData = Boolean(heroConnection && (heroConnection.saveData ||
    heroConnection.effectiveType === 'slow-2g' ||
    heroConnection.effectiveType === '2g'));

  var mascotMessages = [
    ['¡Hola! En SEO Repuestos te ayudamos a cotizar rápido.', 'Desde 2016 manteniendo tu flota en marcha.', 'Desliza verticalmente para explorar.'],
    ['Mercedes-Benz, Volvo, Scania, Tecfil, Frasle y más.', 'Stock inmediato y entrega en terreno.', 'Toca cualquier línea o marca para cotizar directo.'],
    ['Llevamos neumáticos y repuestos a tu terreno o faena.', 'De Huasco a Ovalle, pasando por Vicuña.', 'Toca una comuna o un pin para destacarlo en el mapa.'],
    ['Explora las categorías del catálogo.', 'Busca por producto y cotiza directo con Sergio.', '¿No encuentras algo? ¡Pregúntale a Sergio!'],
    ['Sergio Olmedo te responderá directamente.', 'Puedes copiar nuestro RUT con un toque.', '¡Un mensaje y tu flota vuelve a rodar!']
  ];
  var messageIndexes = [0, 0, 0, 0, 0];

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
    var colors = ['#111114', '#f7f7f5', '#ffd400', '#0f0f12', '#0f0f12'];
    if (themeMeta) themeMeta.setAttribute('content', colors[index] || '#0f0f12');
  }

  /* Rueda de fondo del hero: tres reproducciones y queda en el cuadro inicial */
  function heroVideoEnabled() {
    return Boolean(heroVideo) && !reduced && !heroSaveData && !heroVideoUnavailable;
  }

  function stopHeroVideo() {
    window.clearTimeout(heroVideoTimer);
    if (heroVideo && !heroVideo.paused) heroVideo.pause();
  }

  function playHeroVideo() {
    if (!heroVideo || !heroVideo.paused || heroVideoFinished) return;
    var attempt = heroVideo.play();
    if (attempt && typeof attempt.catch === 'function') {
      attempt.catch(function () {
        heroVideoUnavailable = true;
        document.body.classList.remove('hero-video-ready');
      });
    }
  }

  function syncHeroVideo() {
    if (!heroVideo) return;
    var shouldPlay = current === 0 &&
      !document.hidden &&
      document.body.classList.contains('is-ready') &&
      !heroVideoFinished &&
      heroVideoEnabled();
    if (shouldPlay) playHeroVideo();
    else stopHeroVideo();
  }

  function scheduleHeroVideo(delay) {
    window.clearTimeout(heroVideoTimer);
    heroVideoTimer = window.setTimeout(syncHeroVideo, delay);
  }

  if (heroVideo) {
    heroVideo.addEventListener('playing', function () {
      document.body.classList.add('hero-video-ready');
    });
    heroVideo.addEventListener('ended', function () {
      heroVideoLoops += 1;
      if (heroVideoLoops < HERO_VIDEO_LOOPS) {
        try { heroVideo.currentTime = 0; } catch (error) {}
        playHeroVideo();
        return;
      }
      heroVideoFinished = true;
      try { heroVideo.currentTime = 0; } catch (error) {}
      heroVideo.pause();
    });
    heroVideo.addEventListener('error', function () {
      heroVideoUnavailable = true;
      document.body.classList.remove('hero-video-ready');
    });
  }

  document.addEventListener('visibilitychange', syncHeroVideo);

  /* Desplazamiento y destello visual en barra de Productos */
  var highlightTimer;
  function scrollToProductCard(cardIndex) {
    var rail = $('#cards');
    var targetCard = rail && rail.querySelector('[data-card-idx="' + cardIndex + '"]');
    if (!rail || !targetCard) return;

    $$('.product-type', rail).forEach(function (el) { el.classList.remove('is-highlighted'); });
    targetCard.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', inline: 'center', block: 'nearest' });

    void targetCard.offsetWidth;
    targetCard.classList.add('is-highlighted');
    window.clearTimeout(highlightTimer);
    highlightTimer = window.setTimeout(function () {
      targetCard.classList.remove('is-highlighted');
    }, 1800);
  }

  var settleTimer = null;

  function markSceneSettled(index) {
    window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(function () {
      if (current !== index) return;
      var scene = scenes[index];
      if (scene) scene.classList.add('is-shown');
    }, 1900);
  }

  function showContactScrollHint() {
    if (!scrollHint || contactHintShown || reduced) return;
    if (window.innerWidth >= 900) return;
    if (document.body.classList.contains('is-loading')) {
      scrollHintTimer = window.setTimeout(showContactScrollHint, 1900);
      return;
    }
    var contactScene = scenes[4];
    var inner = contactScene && contactScene.querySelector('.scene-inner');
    if (!inner || inner.scrollHeight <= inner.clientHeight + 6) return;
    window.clearTimeout(scrollHintTimer);
    window.clearTimeout(scrollHintHideTimer);
    scrollHintTimer = window.setTimeout(function () {
      if (current !== 4) return;
      contactHintShown = true;
      scrollHint.classList.remove('is-visible');
      void scrollHint.offsetWidth;
      scrollHint.classList.add('is-visible');
      scrollHintHideTimer = window.setTimeout(function () {
        scrollHint.classList.remove('is-visible');
      }, 2800);
    }, 500);
  }

  function setScene(index, cardIndex) {
    current = index;
    document.body.dataset.s = index;
    updateTheme(index);

    if (index === 4) showContactScrollHint();
    else {
      window.clearTimeout(scrollHintTimer);
      window.clearTimeout(scrollHintHideTimer);
      if (scrollHint) scrollHint.classList.remove('is-visible');
    }

    scenes.forEach(function (scene, sceneIndex) {
      var active = sceneIndex === index;
      scene.classList.remove('is-shown');
      scene.classList.toggle('on', active);
      scene.setAttribute('aria-hidden', String(!active));
      scene.inert = !active;
      if (active) {
        var inner = scene.querySelector('.scene-inner');
        if (inner) inner.scrollTop = 0;
      }
    });
    markSceneSettled(index);

    dockButtons.forEach(function (button, buttonIndex) {
      if (buttonIndex === index) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });

    pageProgress.style.transform = 'scaleX(' + ((index + 1) / scenes.length) + ')';
    messageIndexes[index] = 0;

    if (index === 1 && typeof cardIndex === 'number') {
      window.setTimeout(function () { scrollToProductCard(cardIndex); }, 140);
    }

    queueBubble(mascotMessages[index][0], index === 0 ? 350 : 650);
    syncHeroVideo();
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

  /* Verifica si el contenedor interno aún tiene scroll disponible antes de cambiar escena */
  function canScrollInner(direction) {
    var activeScene = scenes[current];
    var inner = activeScene && activeScene.querySelector('.scene-inner');
    if (!inner || inner.scrollHeight <= inner.clientHeight + 6) return false;
    if (direction > 0) {
      return inner.scrollTop + inner.clientHeight < inner.scrollHeight - 6;
    }
    return inner.scrollTop > 6;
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
    if (document.querySelector('dialog[open]')) return;
    if (window.innerWidth < 900 || busy || wheelLocked || Math.abs(event.deltaY) < 24) return;
    if (event.target.closest('[data-no-swipe], .dock, .top, .fox')) return;
    var dir = event.deltaY > 0 ? 1 : -1;
    if (canScrollInner(dir)) return;
    wheelLocked = true;
    go(current + dir);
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

  /* Gestos táctiles con respeto al scroll interno */
  var touchX = 0;
  var touchY = 0;
  var touchBlocked = false;
  window.addEventListener('touchstart', function (event) {
    touchX = event.touches[0].clientX;
    touchY = event.touches[0].clientY;
    touchBlocked = Boolean(event.target.closest('.dock, .top, .fox, dialog'));
  }, { passive: true });

  window.addEventListener('touchend', function (event) {
    if (touchBlocked || busy || document.querySelector('dialog[open]')) return;
    var deltaX = touchX - event.changedTouches[0].clientX;
    var deltaY = touchY - event.changedTouches[0].clientY;
    var horizontal = Math.abs(deltaX) > 52 && Math.abs(deltaX) > Math.abs(deltaY) * 1.2;
    var vertical = Math.abs(deltaY) > 58 && Math.abs(deltaY) > Math.abs(deltaX) * 1.2;
    var nativeRail = event.target.closest('[data-no-swipe]');

    if (vertical && !nativeRail) {
      var dir = deltaY > 0 ? 1 : -1;
      if (canScrollInner(dir)) return;
      go(current + dir);
    }
  }, { passive: true });

  document.addEventListener('keydown', function (event) {
    if (event.target.closest('input, textarea, select')) return;
    if (document.querySelector('dialog[open]')) return;
    var horizontalRail = event.target.closest('#cards');
    if ((event.key === 'ArrowRight' || event.key === 'ArrowLeft') && horizontalRail) return;

    if (event.key === 'ArrowDown' || event.key === 'PageDown') {
      event.preventDefault();
      go(current + 1);
    } else if (event.key === 'ArrowUp' || event.key === 'PageUp') {
      event.preventDefault();
      go(current - 1);
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      go(current + (event.key === 'ArrowRight' ? 1 : -1));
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

  /* Cobertura: pines 3D sincronizados con las tarjetas de comunas */
  var currentStopName = $('#currentStopName');
  var hqTag = $('.map-hq-tag');
  var mapPins = $$('.map-pin[data-stop]');
  var cityChips = $$('.region-cities span');

  /* Hace clicables y accesibles por teclado las comunas de las tarjetas regionales */
  cityChips.forEach(function (chip) {
    var cityName = chip.textContent.trim().toLowerCase();
    var matchingPin = mapPins.find(function (pin) {
      return (pin.dataset.city || '').trim().toLowerCase() === cityName;
    });
    if (!matchingPin) return;

    chip.dataset.stop = matchingPin.dataset.stop;
    chip.setAttribute('role', 'button');
    chip.setAttribute('tabindex', '0');
    chip.setAttribute('aria-label', 'Ver ' + matchingPin.dataset.city + ' en el mapa');

    chip.addEventListener('click', function () {
      setActiveStop(Number(matchingPin.dataset.stop));
    });
    chip.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        setActiveStop(Number(matchingPin.dataset.stop));
      }
    });
  });

  function sizePinBalloons() {
    mapPins.forEach(function (pin) {
      var text = pin.querySelector('.balloon-text');
      var bg = pin.querySelector('.balloon-bg');
      var tail = pin.querySelector('.balloon-tail');
      if (!text || !bg || !tail) return;
      var width = Math.ceil(text.getBBox().width) + 28;
      var place = pin.dataset.place || 'up';
      bg.setAttribute('width', width);
      bg.setAttribute('height', 32);
      bg.setAttribute('rx', 10);
      if (place === 'down') {
        bg.setAttribute('x', -width / 2);
        bg.setAttribute('y', 18);
        tail.setAttribute('d', 'M-8 18 L0 5 L8 18Z');
        text.setAttribute('x', 0);
        text.setAttribute('y', 34);
      } else if (place === 'left') {
        bg.setAttribute('x', -(width + 34));
        bg.setAttribute('y', -44);
        tail.setAttribute('d', 'M-34 -36 L-20 -28 L-34 -20Z');
        text.setAttribute('x', -(width / 2 + 34));
        text.setAttribute('y', -28);
      } else {
        bg.setAttribute('x', -width / 2);
        bg.setAttribute('y', -88);
        tail.setAttribute('d', 'M-8 -56 L0 -43 L8 -56Z');
        text.setAttribute('x', 0);
        text.setAttribute('y', -72);
      }
    });
  }

  function setActiveStop(index) {
    if (!mapPins[index]) return;
    var activeCity = mapPins[index].dataset.city || '';
    mapPins.forEach(function (pin, i) { pin.classList.toggle('active', i === index); });
    cityChips.forEach(function (chip) {
      var isMatch = Number(chip.dataset.stop) === index;
      chip.classList.toggle('is-active', isMatch);
      chip.setAttribute('aria-pressed', String(isMatch));
    });
    if (currentStopName) currentStopName.textContent = activeCity;
    if (hqTag) hqTag.hidden = activeCity.toLowerCase() !== 'coquimbo';
  }

  mapPins.forEach(function (pin) {
    pin.setAttribute('tabindex', '0');
    pin.setAttribute('role', 'button');
    pin.setAttribute('aria-label', 'Destacar ' + (pin.dataset.city || 'ciudad'));
    pin.addEventListener('click', function () { setActiveStop(Number(pin.dataset.stop)); });
    pin.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        setActiveStop(Number(pin.dataset.stop));
      }
    });
  });

  reducedQuery.addEventListener('change', function (event) {
    reduced = event.matches;
    if (reduced) {
      document.body.classList.remove('hero-video-ready');
    }
    syncHeroVideo();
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
    markSceneSettled(current);
    queueBubble(mascotMessages[Math.max(0, current)][0], 550);
    scheduleHeroVideo(600);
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
    window.setTimeout(completeIntro, reduced ? 800 : 4200);
  }

  /* Catálogo: portada leída desde data/catalogo.json */
  var catalogById = {};
  var detailDialog = $('#catDetail');
  var detailTitle = $('#catDetailTitle');
  var detailDesc = $('#catDetailDesc');
  var detailIcon = $('#catDetailIcon');
  var detailCount = $('#catDetailCount');
  var detailProducts = $('#catDetailProducts');
  var detailWa = $('#catDetailWa');
  var detailTrigger = null;

  function productWord(total) {
    return total === 1 ? 'producto' : 'productos';
  }

  function productWhatsapp(title) {
    return 'https://wa.me/56992550408?text=' +
      encodeURIComponent('Hola SEO Repuestos SPA, quisiera cotizar ' + title + '.');
  }

  function categoryIdFromHref(href) {
    var match = /[?&]cat=([^&#]+)/.exec(href || '');
    if (!match) return '';
    try {
      return decodeURIComponent(match[1]);
    } catch (error) {
      return match[1];
    }
  }

  function closeCatalogDetail() {
    if (detailDialog && detailDialog.open) detailDialog.close();
  }

  function fillCatalogDetail(category) {
    if (!detailDialog || !category) return;
    var products = category.productos || [];
    if (detailTitle) detailTitle.textContent = category.titulo;
    if (detailDesc) detailDesc.textContent = category.descripcion;
    if (detailIcon) {
      if (category.imagen) detailIcon.src = category.imagen;
      detailIcon.alt = '';
    }
    if (detailCount) detailCount.textContent = products.length + ' ' + productWord(products.length);
    if (detailWa) detailWa.href = productWhatsapp(category.titulo);
    if (detailProducts) {
      detailProducts.innerHTML = '';
      if (!products.length) {
        var empty = document.createElement('p');
        empty.className = 'cat-detail-empty';
        empty.textContent = 'Los productos de esta categoría se están actualizando. Escríbenos y te cotizamos.';
        detailProducts.appendChild(empty);
      }
      products.forEach(function (product) {
        var article = document.createElement('article');
        article.className = 'cat-product';

        var media = document.createElement('div');
        media.className = 'cat-product-media' + (product.imagen ? '' : ' is-empty');
        if (product.imagen) {
          var photo = document.createElement('img');
          photo.src = product.imagen;
          photo.alt = product.titulo || '';
          photo.loading = 'lazy';
          photo.decoding = 'async';
          media.appendChild(photo);
        } else {
          media.innerHTML = '<svg aria-hidden="true"><use href="#image"></use></svg>';
        }

        var body = document.createElement('div');
        body.className = 'cat-product-body';

        var name = document.createElement('h3');
        name.textContent = product.titulo || '';

        var price = document.createElement('b');
        price.className = 'cat-product-price';
        price.textContent = (product.precio || '').trim() || 'A cotizar';

        var copy = document.createElement('p');
        copy.textContent = product.descripcion || '';

        var link = document.createElement('a');
        link.className = 'cat-product-wa';
        link.href = productWhatsapp(product.titulo || category.titulo);
        link.target = '_blank';
        link.rel = 'noopener';
        link.innerHTML = 'Cotizar <svg aria-hidden="true"><use href="#arrow"></use></svg>';

        body.appendChild(name);
        body.appendChild(price);
        body.appendChild(copy);
        body.appendChild(link);
        article.appendChild(media);
        article.appendChild(body);
        detailProducts.appendChild(article);
      });
    }
  }

  function openCatalogDetail(category, trigger) {
    if (!detailDialog || !category) return;
    detailTrigger = trigger || null;
    fillCatalogDetail(category);
    if (detailDialog.open) detailDialog.close();
    try {
      detailDialog.showModal();
    } catch (error) {
      detailDialog.setAttribute('open', '');
    }
  }

  if (detailDialog) {
    $$('[data-cat-close]', detailDialog).forEach(function (element) {
      element.addEventListener('click', function (event) {
        event.preventDefault();
        closeCatalogDetail();
      });
    });
    detailDialog.addEventListener('click', function (event) {
      if (event.target === detailDialog) closeCatalogDetail();
    });
    detailDialog.addEventListener('close', function () {
      if (detailTrigger && document.contains(detailTrigger)) detailTrigger.focus();
      detailTrigger = null;
    });
  }

  function renderCatalogPreview(categories) {
    var box = $('#catalogPreview');
    if (!box) return;
    var total = categories.length;
    box.style.setProperty('--cols', String(Math.max(3, Math.min(5, total))));
    box.innerHTML = '';

    if (total === 0) {
      var empty = document.createElement('p');
      empty.className = 'catalog-preview-empty';
      empty.appendChild(document.createTextNode('Estamos preparando el catálogo. '));
      var help = document.createElement('a');
      help.href = 'https://wa.me/56992550408?text=Hola%20SEO%20Repuestos%20SPA%2C%20quisiera%20cotizar%20con%20ustedes';
      help.target = '_blank';
      help.rel = 'noopener';
      help.textContent = 'Consúltanos por WhatsApp';
      empty.appendChild(help);
      empty.appendChild(document.createTextNode('.'));
      box.appendChild(empty);
    } else {
      categories.slice(0, 5).forEach(function (category, index) {
        var count = category.productos.length;
        var link = document.createElement('a');
        link.className = 'catalog-type catalog-type-link';
        link.href = 'catalogo.html?cat=' + encodeURIComponent(category.id);

        var media = document.createElement('span');
        media.className = 'catalog-type-media';
        var img = document.createElement('img');
        img.src = category.imagen;
        img.alt = '';
        img.loading = index === 0 ? 'eager' : 'lazy';
        img.decoding = 'async';
        media.appendChild(img);

        var label = document.createElement('span');
        label.className = 'catalog-type-label';
        label.textContent = category.titulo;

        var tag = document.createElement('span');
        tag.className = 'catalog-type-tag';
        tag.textContent = count + ' ' + (count === 1 ? 'producto' : 'productos');

        link.appendChild(media);
        link.appendChild(label);
        link.appendChild(tag);
        box.appendChild(link);
      });
    }

    var cta = $('#catalogCta');
    if (cta && total > 0) {
      cta.innerHTML = (total > 5 ? 'Ver las ' + total + ' categorías' : 'Ver catálogo completo') +
        ' <svg class="arrow" aria-hidden="true"><use href="#arrow"/></svg>';
    }
  }

  function initCatalogPreview() {
    var previewBox = $('#catalogPreview');
    if (previewBox) {
      previewBox.addEventListener('click', function (event) {
        var link = event.target.closest('a.catalog-type-link');
        if (!link || event.defaultPrevented) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        var category = catalogById[categoryIdFromHref(link.getAttribute('href'))];
        if (!category) return;
        event.preventDefault();
        openCatalogDetail(category, link);
      });
    }
    if (!previewBox || typeof fetch !== 'function') return;
    fetch('data/catalogo.json', { cache: 'no-store' })
      .then(function (response) {
        if (!response.ok) throw new Error('No se pudo cargar el catálogo.');
        return response.json();
      })
      .then(function (data) {
        var rawCategories = Array.isArray(data) ? data : (data && Array.isArray(data.categorias) ? data.categorias : []);
        var categories = [];
        var seen = {};
        rawCategories.forEach(function (item) {
          if (!item || typeof item !== 'object') return;
          var id = String(item.id || '').trim();
          var titulo = String(item.titulo || '').trim();
          var imagen = String(item.imagen || '').trim().replace(/\\/g, '/').replace(/\/+/g, '/');
          if (!/^c-[a-f0-9]{12}$/.test(id) || !titulo || seen[id] ||
              imagen.indexOf('..') !== -1 ||
              !/^img\/[A-Za-z0-9][A-Za-z0-9._/-]*\.(?:jpe?g|png|webp|avif)$/i.test(imagen)) return;
          seen[id] = true;
          var products = [];
          if (Array.isArray(item.productos)) {
            item.productos.forEach(function (product) {
              if (!product || typeof product !== 'object') return;
              var productTitle = String(product.titulo || '').trim();
              var productDescription = String(product.descripcion || '').trim();
              if (!productTitle || !productDescription) return;
              var productImage = String(product.imagen || '').trim().replace(/\\/g, '/').replace(/\/+/g, '/');
              if (productImage && (productImage.indexOf('..') !== -1 ||
                  !/^img\/[A-Za-z0-9][A-Za-z0-9._/-]*\.(?:jpe?g|png|webp|avif)$/i.test(productImage))) {
                productImage = '';
              }
              products.push({
                id: String(product.id || '').trim(),
                titulo: productTitle,
                descripcion: productDescription,
                precio: String(product.precio || '').trim(),
                imagen: productImage
              });
            });
          }
          categories.push({ id: id, titulo: titulo, descripcion: String(item.descripcion || '').trim(), imagen: imagen, productos: products });
        });
        catalogById = {};
        categories.forEach(function (category) { catalogById[category.id] = category; });
        renderCatalogPreview(categories);
      })
      .catch(function () {});
  }

  /* Cache: contenido siempre fresco; mascota y video se conservan en Cache Storage */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(function () {});
    });
  }

  /* Inicio */
  var start = names.indexOf(location.hash.slice(1));
  setScene(start > -1 ? start : 0);
  sizePinBalloons();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(sizePinBalloons);
  void document.body.offsetWidth;
  initIntro();
  initCatalogPreview();
})();