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
  var themeMeta = $('meta[name="theme-color"]');
  var current = -1;
  var busy = false;
  var wheelLocked = false;
  var bubbleTimer;
  var bubbleQueueTimer;

  var mascotMessages = [
    ['¡Hola! En SEO Repuestos te ayudamos a cotizar rápido.', 'Desde 2016 manteniendo tu flota en marcha.', 'Desliza verticalmente para explorar.'],
    ['Mercedes-Benz, Volvo, Scania, Tecfil, Frasle y más.', 'Stock inmediato y entrega en terreno.', 'Toca cualquier línea o marca para cotizar directo.'],
    ['Llevamos neumáticos y repuestos a tu terreno o faena.', 'De Huasco a Ovalle, pasando por Vicuña.', 'Toca una comuna o un pin para destacarlo en el mapa.'],
    ['Filtra por carretera, tracción o industrial.', 'Usa las flechas para recorrer el catálogo.', '¿Otra medida? ¡Pregúntale a Sergio!'],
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

  function setScene(index, cardIndex) {
    current = index;
    document.body.dataset.s = index;
    updateTheme(index);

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

    if (index !== 3) cancelCatalogTutorial();
    else window.setTimeout(maybeStartCatalogTutorial, 1100);
    if (index !== 3 && catalogModalOpen) closeCatalog();

    queueBubble(mascotMessages[index][0], index === 0 ? 350 : 650);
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
    if (catalogModalOpen || catalogTutorialActive || window.innerWidth < 900 || busy || wheelLocked || Math.abs(event.deltaY) < 24) return;
    if (event.target.closest('[data-no-swipe], .dock, .top, .fox, .catalog-modal, .catalog-tutorial-lock')) return;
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

  /* Catálogo de neumáticos por tipo + modal */
  /* Catálogo de productos + PDF + tutorial de la mascota */
  var catalogTypes = {
    neumaticos: { title: 'Neumáticos', kicker: 'Catálogo · PDF oficial', note: 'Catálogo oficial de neumáticos en PDF.', pdf: 'catalogo_neumaticos.pdf#view=FitH' },
    lubricantes: { title: 'Lubricantes', kicker: 'Catálogo · Próximamente', note: 'Estamos preparando el catálogo de lubricantes.' },
    repuestos: { title: 'Repuestos', kicker: 'Catálogo · Próximamente', note: 'Estamos preparando el catálogo de repuestos.' },
    filtros: { title: 'Filtros', kicker: 'Catálogo · Próximamente', note: 'Estamos preparando el catálogo de filtros.' },
    frenos: { title: 'Frenos', kicker: 'Catálogo · Próximamente', note: 'Estamos preparando el catálogo de frenos.' }
  };

  var catalogModal = $('#catalogModal');
  var catalogModalPanel = catalogModal && catalogModal.querySelector('.catalog-modal-panel');
  var catalogModalTitle = $('#catalogModalTitle');
  var catalogModalKicker = $('#catalogModalKicker');
  var catalogModalNote = $('#catalogModalNote');
  var catalogModalBody = catalogModal && catalogModal.querySelector('.catalog-modal-body');
  var catalogPdfWrap = $('#catalogPdfWrap');
  var catalogPdfScroll = $('#catalogPdfScroll');
  var catalogPdfPages = $('#catalogPdfPages');
  var catalogPdfLoading = $('#catalogPdfLoading');
  var catalogPdfStatus = $('#catalogPdfStatus');
  var catalogPdfOpen = $('#catalogPdfOpen');
  var catalogModalActions = catalogModal && catalogModal.querySelector('.catalog-modal-actions');
  var catalogModalEmpty = $('#catalogModalEmpty');
  var catalogModalEmptyText = $('#catalogModalEmptyText');
  var catalogModalOpen = false;
  var lastCatalogTrigger = null;
  var catalogPdfDoc = null;
  var catalogPdfPromise = null;
  var catalogPdfQueue = Promise.resolve();
  var catalogPdfObserver = null;
  var pdfJsPromise = null;
  var tutorialClosing = false;
  var CATALOG_PDF_URL = 'catalogo_neumaticos.pdf';

  function openCatalog(type, trigger) {
    var info = catalogTypes[type] || catalogTypes.neumaticos;
    if (!catalogModal) return;
    catalogModalTitle.textContent = info.title;
    catalogModalKicker.textContent = info.kicker;
    catalogModalNote.textContent = info.note;
    var isPdf = Boolean(info.pdf);
    if (catalogModalPanel) catalogModalPanel.classList.toggle('is-pdf', isPdf);
    if (catalogModalBody) catalogModalBody.classList.toggle('is-pdf', isPdf);
    if (catalogPdfWrap) catalogPdfWrap.hidden = !isPdf;
    if (catalogModalEmpty) catalogModalEmpty.hidden = isPdf;
    if (catalogPdfOpen) catalogPdfOpen.hidden = !isPdf;
    if (catalogModalActions) catalogModalActions.hidden = !isPdf;
    if (isPdf) {
      if (!catalogPdfDoc) loadCatalogPdf().catch(function () {});
      if (catalogPdfLoading) catalogPdfLoading.hidden = Boolean(catalogPdfDoc && catalogPdfDoc.numPages);
    } else if (catalogModalEmptyText) {
      catalogModalEmptyText.textContent = 'Estamos preparando el catálogo de ' + info.title.toLowerCase() + '. Mientras tanto, consúltanos por WhatsApp.';
    }
    catalogModal.hidden = false;
    catalogModalOpen = true;
    lastCatalogTrigger = trigger || null;
    var blocks = [$('#presentation'), $('#dock'), $('.top'), $('#fox')];
    blocks.forEach(function (el) { if (el) el.inert = true; });
    var closeBtn = catalogModal.querySelector('.catalog-modal-close');
    if (closeBtn) closeBtn.focus();
  }

  function closeCatalog() {
    if (!catalogModal || !catalogModalOpen) return;
    catalogModal.hidden = true;
    catalogModalOpen = false;
    var blocks = [$('#presentation'), $('#dock'), $('.top'), $('#fox')];
    blocks.forEach(function (el) { if (el) el.inert = false; });
    if (lastCatalogTrigger) lastCatalogTrigger.focus();
    if (catalogTutorialActive && !tutorialClosing) cancelCatalogTutorial();
  }

  $$('[data-catalog-type]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      cancelCatalogTutorial();
      openCatalog(btn.dataset.catalogType, btn);
    });
  });

  if (catalogModal) {
    $$('[data-catalog-close]', catalogModal).forEach(function (el) {
      el.addEventListener('click', closeCatalog);
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && catalogModalOpen) {
        event.preventDefault();
        closeCatalog();
      }
    });
  }

  /* Visor PDF con PDF.js de Mozilla (CDN) */
  function ensurePdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfJsPromise) return pdfJsPromise;
    pdfJsPromise = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.min.js';
      script.onload = function () {
        if (!window.pdfjsLib) { reject(new Error('PDF.js no disponible')); return; }
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js';
        resolve(window.pdfjsLib);
      };
      script.onerror = function () { reject(new Error('No se pudo cargar PDF.js')); };
      document.head.appendChild(script);
    }).catch(function (error) {
      pdfJsPromise = null;
      throw error;
    });
    return pdfJsPromise;
  }

  function showCatalogPdfError(message) {
    if (catalogPdfLoading) catalogPdfLoading.hidden = true;
    catalogPdfDoc = null;
    catalogPdfPromise = null;
    if (!catalogPdfPages) return;
    catalogPdfPages.textContent = '';
    var p = document.createElement('p');
    p.className = 'catalog-pdf-error';
    p.textContent = message;
    catalogPdfPages.appendChild(p);
  }

  function loadCatalogPdf() {
    if (catalogPdfDoc) return Promise.resolve(catalogPdfDoc);
    if (catalogPdfPromise) return catalogPdfPromise;
    if (catalogPdfLoading) catalogPdfLoading.hidden = false;
    if (catalogPdfStatus) catalogPdfStatus.textContent = 'Cargando catálogo… 0%';
    catalogPdfPromise = ensurePdfJs().then(function (pdfjsLib) {
      var task = pdfjsLib.getDocument({ url: CATALOG_PDF_URL });
      task.onProgress = function (data) {
        if (catalogPdfStatus && data && data.total) {
          catalogPdfStatus.textContent = 'Cargando catálogo… ' + Math.round(data.loaded / data.total * 100) + '%';
        }
      };
      return task.promise;
    }).then(function (pdf) {
      catalogPdfDoc = pdf;
      return buildCatalogPdfPages(pdf);
    }).catch(function (error) {
      showCatalogPdfError('No pudimos cargar el visor del catálogo. Usa el botón “Abrir PDF”.');
      throw error;
    });
    return catalogPdfPromise;
  }

  function buildCatalogPdfPages(pdf) {
    if (!catalogPdfPages) return Promise.resolve();
    catalogPdfPages.textContent = '';
    if (catalogPdfStatus) catalogPdfStatus.textContent = 'Preparando páginas…';
    return pdf.getPage(1).then(function (firstPage) {
      var base = firstPage.getViewport({ scale: 1 });
      var ratio = base.width / base.height;
      var available = Math.min(900, Math.max(280, (catalogPdfScroll ? catalogPdfScroll.clientWidth : 900) - 36));
      var placeholder = Math.round(available / ratio);
      for (var i = 1; i <= pdf.numPages; i++) {
        var wrap = document.createElement('div');
        wrap.className = 'pdf-page';
        wrap.dataset.page = i;
        wrap.style.aspectRatio = String(ratio);
        wrap.style.height = placeholder + 'px';
        var canvas = document.createElement('canvas');
        wrap.appendChild(canvas);
        catalogPdfPages.appendChild(wrap);
      }
      if (catalogPdfLoading) catalogPdfLoading.hidden = true;
      observeCatalogPdfPages();
    });
  }

  function observeCatalogPdfPages() {
    if (!catalogPdfPages) return;
    var wraps = catalogPdfPages.querySelectorAll('.pdf-page');
    if (!wraps.length) return;
    if (!('IntersectionObserver' in window)) {
      Array.prototype.forEach.call(wraps, function (wrap) { queueCatalogPdfPage(wrap); });
      return;
    }
    if (catalogPdfObserver) catalogPdfObserver.disconnect();
    catalogPdfObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          catalogPdfObserver.unobserve(entry.target);
          queueCatalogPdfPage(entry.target);
        }
      });
    }, { root: catalogPdfScroll, rootMargin: '600px 0px' });
    Array.prototype.forEach.call(wraps, function (wrap) { catalogPdfObserver.observe(wrap); });
  }

  function queueCatalogPdfPage(wrap) {
    if (!wrap || wrap.dataset.rendered === 'true' || wrap.dataset.queued === 'true') return;
    wrap.dataset.queued = 'true';
    catalogPdfQueue = catalogPdfQueue.then(function () {
      return renderCatalogPdfPage(wrap);
    }).catch(function () {
      wrap.dataset.rendered = 'error';
      wrap.innerHTML = '<p class="catalog-pdf-error">No se pudo cargar esta página.</p>';
    });
  }

  function renderCatalogPdfPage(wrap) {
    if (!catalogPdfDoc) return Promise.resolve();
    var pageNumber = Number(wrap.dataset.page);
    return catalogPdfDoc.getPage(pageNumber).then(function (page) {
      var base = page.getViewport({ scale: 1 });
      var available = Math.min(900, Math.max(280, (catalogPdfScroll ? catalogPdfScroll.clientWidth : 900) - 36));
      var scale = available / base.width;
      var dpr = Math.min(window.devicePixelRatio || 1, available < 600 ? 1.5 : 2);
      var viewport = page.getViewport({ scale: scale * dpr });
      var canvas = wrap.querySelector('canvas');
      if (!canvas) return;
      var ctx = canvas.getContext('2d');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      return page.render({ canvasContext: ctx, viewport: viewport }).promise.then(function () {
        wrap.dataset.rendered = 'true';
        wrap.style.height = '';
      });
    });
  }


  var catalogTutorialKey = 'seoCatalogTutorialV1';
  var catalogTutorialTimers = [];
  var catalogTutorialActive = false;
  var catalogTutorialFox = $('#fox');
  var catalogTutorialBtn = $('[data-catalog-type="neumaticos"]');
  var catalogTutorialLock = $('#catalogTutorialLock');

  function hasSeenCatalogTutorial() {
    try { return sessionStorage.getItem(catalogTutorialKey) === '1'; } catch (e) { return true; }
  }

  function markCatalogTutorialSeen() {
    try { sessionStorage.setItem(catalogTutorialKey, '1'); } catch (e) {}
  }

  function tutorialLater(fn, ms) {
    catalogTutorialTimers.push(window.setTimeout(fn, ms));
  }

  function clearCatalogTutorialTimers() {
    catalogTutorialTimers.forEach(window.clearTimeout);
    catalogTutorialTimers = [];
  }

  function placeTutorialFox(x, y, size) {
    if (!catalogTutorialFox) return;
    var w = size || 120;
    catalogTutorialFox.style.setProperty('--fox-w', w + 'px');
    catalogTutorialFox.style.setProperty('--fox-r', Math.max(8, window.innerWidth - x - w / 2) + 'px');
    catalogTutorialFox.style.setProperty('--fox-b', Math.max(8, window.innerHeight - y - w / 2) + 'px');
  }

  function resetTutorialFox() {
    if (!catalogTutorialFox) return;
    catalogTutorialFox.classList.remove('is-tutorial');
    catalogTutorialFox.style.removeProperty('--fox-w');
    catalogTutorialFox.style.removeProperty('--fox-r');
    catalogTutorialFox.style.removeProperty('--fox-b');
    if (catalogTutorialBtn) catalogTutorialBtn.classList.remove('is-tutorial-target', 'is-tutorial-click');
  }

  function setCatalogTutorialLock(locked) {
    if (catalogTutorialLock) catalogTutorialLock.hidden = !locked;
    if (catalogModal) catalogModal.classList.toggle('is-tutorial', locked);
    var blocks = [$('#presentation'), $('#dock'), $('.top'), $('#fox')];
    blocks.forEach(function (el) { if (el) el.inert = locked ? true : catalogModalOpen; });
    if (!locked) {
      var closeBtn = catalogModal && catalogModal.querySelector('.catalog-modal-close');
      if (closeBtn) closeBtn.classList.remove('is-tutorial-click');
    }
  }

  function cancelCatalogTutorial() {
    if (!catalogTutorialActive) return;
    catalogTutorialActive = false;
    clearCatalogTutorialTimers();
    resetTutorialFox();
    setCatalogTutorialLock(false);
    hideBubble();
  }

  function startCatalogTutorial() {
    if (catalogTutorialActive || catalogModalOpen || !catalogTutorialFox || !catalogTutorialBtn) return;
    if (hasSeenCatalogTutorial()) return;
    markCatalogTutorialSeen();
    catalogTutorialActive = true;
    setCatalogTutorialLock(true);
    catalogTutorialFox.classList.add('is-tutorial');
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    placeTutorialFox(vw / 2, vh * 0.46, vw < 600 ? 104 : 136);
    showBubble('Seleccione un producto para ver su catálogo.', false);

    tutorialLater(function () {
      if (!catalogTutorialActive) return;
      var r = catalogTutorialBtn.getBoundingClientRect();
      var w = vw < 600 ? 92 : 116;
      if (vw < 900) {
        placeTutorialFox(r.left + r.width / 2, r.top - w / 2 - 12, w);
      } else {
        var x = r.left - 20 - w / 2;
        if (x - w / 2 < 10) x = r.right + 20 + w / 2;
        placeTutorialFox(x, r.top + r.height / 2, w);
      }
      catalogTutorialBtn.classList.add('is-tutorial-target');
      showBubble('Toca Neumáticos para ver su catálogo.', false);
    }, 2400);

    tutorialLater(function () {
      if (!catalogTutorialActive) return;
      catalogTutorialBtn.classList.add('is-tutorial-click');
      openCatalog('neumaticos', catalogTutorialBtn);
      var w = vw < 600 ? 88 : 112;
      placeTutorialFox(vw - w / 2 - 22, vh - w / 2 - 22, w);
      showBubble('Aquí podrás ver nuestro catálogo de productos.', false);
    }, 4800);

    tutorialLater(function () {
      if (!catalogTutorialActive) return;
      hideBubble();
      var closeBtn = catalogModal && catalogModal.querySelector('.catalog-modal-close');
      if (closeBtn) {
        var r = closeBtn.getBoundingClientRect();
        var w = vw < 600 ? 72 : 92;
        placeTutorialFox(r.left - 14 - w / 2, r.top + r.height / 2, w);
      }
    }, 6800);

    tutorialLater(function () {
      if (!catalogTutorialActive) return;
      var closeBtn = catalogModal && catalogModal.querySelector('.catalog-modal-close');
      if (closeBtn) closeBtn.classList.add('is-tutorial-click');
    }, 8000);

    tutorialLater(function () {
      if (!catalogTutorialActive) return;
      tutorialClosing = true;
      closeCatalog();
      tutorialClosing = false;
      setCatalogTutorialLock(true);
      if (catalogTutorialFox) {
        catalogTutorialFox.style.removeProperty('--fox-w');
        catalogTutorialFox.style.removeProperty('--fox-r');
        catalogTutorialFox.style.removeProperty('--fox-b');
      }
      if (catalogTutorialBtn) catalogTutorialBtn.classList.remove('is-tutorial-target', 'is-tutorial-click');
      tutorialLater(function () {
        catalogTutorialActive = false;
        resetTutorialFox();
        setCatalogTutorialLock(false);
        if (current === 3) showBubble('Explora los catálogos cuando quieras.', true);
      }, 1400);
    }, 8500);
  }

  function maybeStartCatalogTutorial() {
    if (current !== 3 || catalogModalOpen || hasSeenCatalogTutorial()) return;
    if (document.body.classList.contains('is-loading')) {
      window.setTimeout(maybeStartCatalogTutorial, 700);
      return;
    }
    startCatalogTutorial();
  }

  /* Gestos táctiles con respeto al scroll interno */
  var touchX = 0;
  var touchY = 0;
  var touchBlocked = false;
  window.addEventListener('touchstart', function (event) {
    touchX = event.touches[0].clientX;
    touchY = event.touches[0].clientY;
    touchBlocked = Boolean(event.target.closest('.dock, .top, .fox, .catalog-modal, .catalog-tutorial-lock'));
  }, { passive: true });

  window.addEventListener('touchend', function (event) {
    if (catalogModalOpen || catalogTutorialActive || touchBlocked || busy) return;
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
    if (catalogModalOpen || catalogTutorialActive) return;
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

  /* Inicio */
  var start = names.indexOf(location.hash.slice(1));
  setActiveStop(5);
  setScene(start > -1 ? start : 0);
  sizePinBalloons();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(sizePinBalloons);
  void document.body.offsetWidth;
  initIntro();
})();