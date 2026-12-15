(function () {
  'use strict';

  var $ = function (selector, context) {
    return (context || document).querySelector(selector);
  };
  var $$ = function (selector, context) {
    return Array.prototype.slice.call((context || document).querySelectorAll(selector));
  };

  var grid = $('#catGrid');
  var search = $('#catSearch');
  var searchClear = $('#catSearchClear');
  var countEl = $('#catCount');
  var statsCats = $('#catStatsCats');
  var statsProds = $('#catStatsProds');
  var statsCatsLabel = $('#catStatsCatsLabel');
  var statsProdsLabel = $('#catStatsProdsLabel');
  var noResults = $('#catNoResults');
  var noResultsQuery = $('#catQuery');
  var emptyState = $('#catEmpty');
  var toast = $('#catToast');
  var toastTimer;

  var detail = $('#catDetail');
  var detailTitle = $('#catDetailTitle');
  var detailDesc = $('#catDetailDesc');
  var detailIcon = $('#catDetailIcon');
  var detailCount = $('#catDetailCount');
  var detailProducts = $('#catDetailProducts');
  var detailWa = $('#catDetailWa');
  var detailCloseBtn = $('.cat-dialog-close', detail);
  var detailTrigger = null;

  var initialDetail = '';
  try {
    initialDetail = new URLSearchParams(window.location.search).get('cat') || '';
  } catch (error) {}

  function normalize(value) {
    return (value || '')
      .toString()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function categoryWord(total) {
    return total === 1 ? 'categoría' : 'categorías';
  }

  function productWord(total) {
    return total === 1 ? 'producto' : 'productos';
  }

  function getProducts(card) {
    if (!card) return [];
    if (card._products) return card._products;
    var products = [];
    try {
      products = JSON.parse(card.dataset.productos || '[]');
    } catch (error) {
      products = [];
    }
    if (!Array.isArray(products)) products = [];
    card._products = products;
    return products;
  }

  function productWhatsapp(title) {
    return 'https://wa.me/56992550408?text=' +
      encodeURIComponent('Hola SEO Repuestos SPA, quisiera cotizar ' + title + '.');
  }

  function cardSearchText(card) {
    if (card._searchText) return card._searchText;
    var parts = [card.dataset.titulo || '', card.dataset.descripcion || ''];
    getProducts(card).forEach(function (product) {
      parts.push(product.titulo || '', product.descripcion || '', product.precio || '');
    });
    card._searchText = normalize(parts.join(' '));
    return card._searchText;
  }

  function findCard(id) {
    if (!grid || !id) return null;
    var cards = $$('.cat-card', grid);
    for (var i = 0; i < cards.length; i++) {
      if (cards[i].dataset.id === id) return cards[i];
    }
    return null;
  }

  function allCards() {
    return grid ? $$('.cat-card', grid) : [];
  }

  function updateCount() {
    if (!countEl) return;
    var total = allCards().length;
    var totalProducts = 0;
    allCards().forEach(function (card) { totalProducts += getProducts(card).length; });
    var query = search ? search.value.trim() : '';
    if (query) {
      var visible = allCards().filter(function (card) { return !card.hidden; }).length;
      countEl.textContent = visible + ' de ' + total + ' ' + categoryWord(total);
    } else {
      countEl.textContent = total + ' ' + categoryWord(total);
    }
    if (statsCats) statsCats.textContent = String(total);
    if (statsCatsLabel) statsCatsLabel.textContent = categoryWord(total);
    if (statsProds) statsProds.textContent = String(totalProducts);
    if (statsProdsLabel) statsProdsLabel.textContent = productWord(totalProducts);
  }

  function applyFilter() {
    if (!grid) return;
    var query = normalize(search ? search.value.trim() : '');
    var cards = allCards();
    var visible = 0;

    cards.forEach(function (card) {
      var match = query === '' || cardSearchText(card).indexOf(query) !== -1;
      card.hidden = !match;
      if (match) visible++;
    });

    if (searchClear) searchClear.hidden = !(search && search.value.trim() !== '');
    if (noResults) {
      noResults.hidden = !(cards.length > 0 && visible === 0);
      if (noResultsQuery) noResultsQuery.textContent = search ? search.value.trim() : '';
    }
    if (emptyState) emptyState.hidden = cards.length > 0;
    updateCount();
  }

  if (search) {
    search.addEventListener('input', applyFilter);
    search.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        search.value = '';
        applyFilter();
      }
    });
  }

  if (searchClear) {
    searchClear.addEventListener('click', function () {
      if (!search) return;
      search.value = '';
      applyFilter();
      search.focus();
    });
  }

  document.addEventListener('keydown', function (event) {
    if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target.closest('input, textarea, select, [contenteditable]')) return;
    if (document.querySelector('dialog[open]')) return;
    if (!search) return;
    event.preventDefault();
    search.focus();
  });

  /* ------------------------------- Imágenes -------------------------------- */
  function markBroken(img) {
    var media = img.closest('.cat-card-media, .cat-product-media');
    if (media) media.classList.add('is-broken');
  }

  function watchImage(img) {
    if (!img || img.dataset.watched) return;
    img.dataset.watched = '1';
    img.addEventListener('error', function () { markBroken(img); });
    if (img.complete && img.naturalWidth === 0) markBroken(img);
  }

  function watchImages() {
    $$('.cat-card-media img, .cat-product-media img').forEach(watchImage);
  }

  /* ------------------------------- Diálogos -------------------------------- */
  function syncScrollLock() {
    document.documentElement.classList.toggle('cat-locked', Boolean(document.querySelector('dialog[open]')));
  }

  function openDialog(dialog) {
    if (!dialog) return;
    if (dialog.open) dialog.close();
    try {
      dialog.showModal();
    } catch (error) {
      dialog.setAttribute('open', '');
    }
    syncScrollLock();
  }

  function closeDialog(dialog) {
    if (dialog && dialog.open) dialog.close();
    syncScrollLock();
  }

  document.addEventListener('close', syncScrollLock, true);

  /* --------------------------------- Detalle ------------------------------- */
  function fillDetail(card) {
    if (!card || !detail) return;
    var title = card.dataset.titulo || '';
    var description = card.dataset.descripcion || '';
    var image = card.dataset.imagen || '';
    var products = getProducts(card);

    if (detailTitle) detailTitle.textContent = title;
    if (detailDesc) detailDesc.textContent = description;
    if (detailCount) {
      detailCount.textContent = products.length + ' ' + productWord(products.length);
    }
    if (detailIcon) {
      if (image) detailIcon.src = image;
      detailIcon.alt = '';
    }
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
          watchImage(photo);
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
        link.href = productWhatsapp(product.titulo || title);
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
    if (detailWa) {
      detailWa.href = productWhatsapp(title);
    }
  }

  function openDetail(id, trigger) {
    var card = findCard(id);
    if (!card || !detail) return;
    detailTrigger = trigger || $('.cat-card-hit', card);
    fillDetail(card);
    openDialog(detail);
    if (detailCloseBtn) {
      window.setTimeout(function () { detailCloseBtn.focus(); }, 60);
    }
    try {
      history.replaceState(null, '', 'catalogo.html?cat=' + encodeURIComponent(id));
    } catch (error) {}
  }

  function closeDetail() {
    closeDialog(detail);
    try { history.replaceState(null, '', 'catalogo.html'); } catch (error) {}
  }

  if (detail) {
    $$('[data-cat-close]', detail).forEach(function (element) {
      element.addEventListener('click', function (event) {
        event.preventDefault();
        closeDetail();
      });
    });
    detail.addEventListener('click', function (event) {
      if (event.target === detail) closeDetail();
    });
    detail.addEventListener('close', function () {
      try { history.replaceState(null, '', 'catalogo.html'); } catch (error) {}
      if (detailTrigger && document.contains(detailTrigger)) detailTrigger.focus();
      detailTrigger = null;
    });
  }

  if (grid) {
    grid.addEventListener('click', function (event) {
      var link = event.target.closest('[data-cat-open]');
      if (!link || event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      openDetail(link.dataset.catOpen, link);
    });
  }

  /* ------------------------------ Notificaciones --------------------------- */
  function showToast(message) {
    if (!toast || !message) return;
    toast.textContent = message;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toast.hidden = true; }, 3200);
  }

  /* ------------------------------- Tarjetas -------------------------------- */
  function buildCard(category) {
    var article = document.createElement('article');
    article.className = 'cat-card';
    article.dataset.id = category.id;
    article.dataset.titulo = category.titulo;
    article.dataset.descripcion = category.descripcion;
    article.dataset.imagen = category.imagen;
    article.dataset.productos = JSON.stringify(category.productos || []);

    var media = document.createElement('div');
    media.className = 'cat-card-media';

    var img = document.createElement('img');
    img.src = category.imagen;
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    watchImage(img);
    media.appendChild(img);

    var products = category.productos || [];
    var badge = document.createElement('span');
    badge.className = 'cat-card-count';
    badge.textContent = products.length + ' ' + productWord(products.length);
    media.appendChild(badge);

    var content = document.createElement('div');
    content.className = 'cat-card-body';

    var title = document.createElement('h3');
    title.textContent = category.titulo;
    content.appendChild(title);

    var description = document.createElement('p');
    description.textContent = category.descripcion;
    content.appendChild(description);

    var cta = document.createElement('span');
    cta.className = 'cat-card-cta';
    cta.innerHTML = 'Ver productos <svg aria-hidden="true"><use href="#arrow"></use></svg>';
    content.appendChild(cta);

    var hit = document.createElement('a');
    hit.className = 'cat-card-hit';
    hit.href = 'catalogo.html?cat=' + encodeURIComponent(category.id);
    hit.dataset.catOpen = category.id;
    hit.setAttribute('aria-label', 'Ver productos de ' + category.titulo);

    article.appendChild(media);
    article.appendChild(content);
    article.appendChild(hit);

    return article;
  }

  /* ------------------------------- Datos JSON ------------------------------ */
  function cleanText(value) {
    if (value === null || value === undefined || typeof value === 'object') return '';
    return String(value).trim();
  }

  function simpleHash(value) {
    var hash = 2166136261;
    for (var i = 0; i < value.length; i++) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return ('00000000' + (hash >>> 0).toString(16)).slice(-8);
  }

  function validImagePath(value) {
    var path = cleanText(value).replace(/\\/g, '/').replace(/\/+/g, '/');
    if (!path || path.length > 255 || path.indexOf('..') !== -1) return '';
    return /^img\/[A-Za-z0-9][A-Za-z0-9._/-]*\.(?:jpe?g|png|webp|avif)$/i.test(path) ? path : '';
  }

  function normalizeProduct(raw, fallbackKey) {
    if (!raw || typeof raw !== 'object') return null;
    var titulo = cleanText(raw.titulo);
    var descripcion = cleanText(raw.descripcion);
    var precio = cleanText(raw.precio);
    var imagen = validImagePath(raw.imagen);
    if (!titulo || !descripcion) return null;
    var id = cleanText(raw.id);
    if (!/^p-[a-f0-9]{12}$/.test(id)) {
      id = 'p-' + (simpleHash(fallbackKey + '|' + titulo + '|' + descripcion + '|' + precio) + simpleHash(titulo + descripcion)).slice(0, 12);
    }
    return { id: id, titulo: titulo, descripcion: descripcion, precio: precio, imagen: imagen };
  }

  function normalizeCategory(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var id = cleanText(raw.id);
    var titulo = cleanText(raw.titulo);
    var descripcion = cleanText(raw.descripcion);
    var imagen = validImagePath(raw.imagen);
    if (!/^c-[a-f0-9]{12}$/.test(id) || !titulo || !descripcion || !imagen) return null;
    var productos = [];
    var vistos = {};
    var rawProductos = Array.isArray(raw.productos) ? raw.productos : [];
    rawProductos.forEach(function (rawProducto, index) {
      if (productos.length >= 80) return;
      var producto = normalizeProduct(rawProducto, id + '|' + index);
      if (!producto || vistos[producto.id]) return;
      vistos[producto.id] = true;
      productos.push(producto);
    });
    return { id: id, titulo: titulo, descripcion: descripcion, imagen: imagen, productos: productos };
  }

  function printDateLabel(value) {
    var date = value ? new Date(value) : new Date();
    if (isNaN(date.getTime())) date = new Date();
    var day = ('0' + date.getDate()).slice(-2);
    var month = ('0' + (date.getMonth() + 1)).slice(-2);
    return day + '/' + month + '/' + date.getFullYear();
  }

  function renderPrint(categories, updatedAt) {
    var printRoot = $('#catPrint');
    if (!printRoot) return;
    $$('.cat-print-cat', printRoot).forEach(function (element) { element.remove(); });

    var totalProducts = 0;
    categories.forEach(function (category) { totalProducts += category.productos.length; });
    var meta = $('#catPrintMeta');
    if (meta) {
      meta.textContent = categories.length + ' ' + categoryWord(categories.length) + ' · ' +
        totalProducts + ' ' + productWord(totalProducts) + ' · Actualizado el ' + printDateLabel(updatedAt);
    }

    categories.forEach(function (category) {
      var section = document.createElement('section');
      section.className = 'cat-print-cat';

      var head = document.createElement('header');
      head.className = 'cat-print-cat-head';
      var heading = document.createElement('h2');
      heading.textContent = category.titulo;
      var count = document.createElement('span');
      count.textContent = category.productos.length + ' ' + productWord(category.productos.length);
      head.appendChild(heading);
      head.appendChild(count);
      section.appendChild(head);

      var description = document.createElement('p');
      description.className = 'cat-print-cat-desc';
      description.textContent = category.descripcion;
      section.appendChild(description);

      category.productos.forEach(function (product) {
        var article = document.createElement('article');
        article.className = 'cat-print-product';

        if (product.imagen) {
          var photo = document.createElement('img');
          photo.className = 'cat-print-thumb';
          photo.src = product.imagen;
          photo.alt = '';
          photo.loading = 'lazy';
          photo.decoding = 'async';
          article.appendChild(photo);
        }

        var main = document.createElement('div');
        main.className = 'cat-print-product-main';
        var productHead = document.createElement('div');
        productHead.className = 'cat-print-product-head';
        var name = document.createElement('h3');
        name.textContent = product.titulo;
        var price = document.createElement('b');
        price.textContent = product.precio || 'A cotizar';
        productHead.appendChild(name);
        productHead.appendChild(price);
        var copy = document.createElement('p');
        copy.textContent = product.descripcion;
        main.appendChild(productHead);
        main.appendChild(copy);
        article.appendChild(main);
        section.appendChild(article);
      });

      printRoot.appendChild(section);
    });
  }

  function openInitialDetail() {
    if (!initialDetail || !detail) return;
    var card = findCard(initialDetail);
    if (!card) return;
    fillDetail(card);
    openDialog(detail);
    if (detailCloseBtn) {
      window.setTimeout(function () { detailCloseBtn.focus(); }, 80);
    }
  }

  function renderCatalog(categories, updatedAt) {
    if (grid) {
      grid.innerHTML = '';
      categories.forEach(function (category) {
        grid.appendChild(buildCard(category));
      });
    }
    renderPrint(categories, updatedAt);
    watchImages();
    applyFilter();
    openInitialDetail();
  }

  function loadCatalog() {
    fetch('data/catalogo.json', { cache: 'no-store' })
      .then(function (response) {
        if (!response.ok) throw new Error('No se pudo cargar el catálogo.');
        return response.json();
      })
      .then(function (data) {
        var rawCategories = Array.isArray(data) ? data : (data && Array.isArray(data.categorias) ? data.categorias : []);
        var categories = [];
        var seen = {};
        rawCategories.forEach(function (rawCategory) {
          var category = normalizeCategory(rawCategory);
          if (!category || seen[category.id]) return;
          seen[category.id] = true;
          categories.push(category);
        });
        renderCatalog(categories, data && data.actualizado ? data.actualizado : '');
      })
      .catch(function () {
        watchImages();
        applyFilter();
        openInitialDetail();
      });
  }

  /* --------------------------------- Inicio -------------------------------- */
  var pdfButton = $('#catPdf');
  if (pdfButton) {
    pdfButton.addEventListener('click', function () {
      window.print();
    });
  }

  var detailPdf = $('#catDetailPdf');
  if (detailPdf) {
    detailPdf.addEventListener('click', function () {
      window.print();
    });
  }

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(function () {});
    });
  }

  watchImages();
  applyFilter();
  loadCatalog();
})();
