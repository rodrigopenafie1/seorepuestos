(function () {
  'use strict';

  var $ = function (selector, context) {
    return (context || document).querySelector(selector);
  };
  var $$ = function (selector, context) {
    return Array.prototype.slice.call((context || document).querySelectorAll(selector));
  };

  var body = document.body;
  var isAdmin = body.classList.contains('is-admin');
  var csrf = ($('meta[name="csrf-token"]') || {}).content || '';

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

  /* Los diálogos que vienen abiertos desde el servidor se "mejoran" a modales:
     primero se cierran (sin listeners todavía) y luego se abren con showModal. */
  var initialDetail = detail && detail.open ? body.dataset.open || '' : '';
  var login = $('#catLogin');
  var initialLogin = login && login.open ? true : false;
  if (detail && detail.open) detail.close();
  if (login && login.open) login.close();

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
      history.replaceState(null, '', 'catalogo.php?cat=' + encodeURIComponent(id));
    } catch (error) {}
  }

  function closeDetail() {
    closeDialog(detail);
    try { history.replaceState(null, '', 'catalogo.php'); } catch (error) {}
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
      try { history.replaceState(null, '', 'catalogo.php'); } catch (error) {}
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

  if (initialDetail) {
    var initialCard = findCard(initialDetail);
    if (initialCard) fillDetail(initialCard);
    if (detail) {
      openDialog(detail);
      if (detailCloseBtn) {
        window.setTimeout(function () { detailCloseBtn.focus(); }, 80);
      }
    }
  }

  /* ------------------------------- Login ----------------------------------- */
  function openLogin() {
    if (!login) return;
    openDialog(login);
    var password = $('#catPassword');
    if (password) window.setTimeout(function () { password.focus(); }, 80);
  }

  if (login) {
    $$('[data-cat-login-close]', login).forEach(function (element) {
      element.addEventListener('click', function (event) {
        event.preventDefault();
        closeDialog(login);
        try { history.replaceState(null, '', 'catalogo.php'); } catch (error) {}
      });
    });
    login.addEventListener('click', function (event) {
      if (event.target === login) {
        closeDialog(login);
        try { history.replaceState(null, '', 'catalogo.php'); } catch (error) {}
      }
    });
    if (initialLogin || body.dataset.login === '1') openLogin();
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
    hit.href = 'catalogo.php?cat=' + encodeURIComponent(category.id);
    hit.dataset.catOpen = category.id;
    hit.setAttribute('aria-label', 'Ver productos de ' + category.titulo);

    article.appendChild(media);
    article.appendChild(content);
    article.appendChild(hit);

    if (isAdmin) {
      var admin = document.createElement('div');
      admin.className = 'cat-card-admin';

      var edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'cat-icon-btn';
      edit.dataset.catEdit = category.id;
      edit.setAttribute('aria-label', 'Editar ' + category.titulo);
      edit.title = 'Editar';
      edit.innerHTML = '<svg aria-hidden="true"><use href="#pencil"></use></svg>';

      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'cat-icon-btn is-danger';
      remove.dataset.catDelete = category.id;
      remove.setAttribute('aria-label', 'Eliminar ' + category.titulo);
      remove.title = 'Eliminar';
      remove.innerHTML = '<svg aria-hidden="true"><use href="#trash"></use></svg>';

      admin.appendChild(edit);
      admin.appendChild(remove);
      article.appendChild(admin);
    }

    return article;
  }

  function upsertCard(category) {
    if (!grid || !category) return;
    var node = buildCard(category);
    var existing = findCard(category.id);
    if (existing) existing.replaceWith(node);
    else grid.prepend(node);
    applyFilter();
  }

  /* ------------------------------- Administración -------------------------- */
  if (isAdmin) {
    var editor = $('#catEditor');
    var form = $('#catForm');
    var editorTitle = $('#catEditorTitle');
    var submit = $('#catSubmit');
    var submitLabel = submit ? submit.querySelector('span') : null;
    var formError = $('#catFormError');
    var titleInput = $('#catTitulo');
    var descInput = $('#catDescripcion');
    var idInput = $('#catId');
    var descCount = $('#catDescCount');
    var titleError = $('#catTituloError');
    var descError = $('#catDescError');
    var imgError = $('#catImgError');
    var drop = $('#catDrop');
    var fileInput = $('#catImagen');
    var preview = $('#catImgPreview');
    var dropEmpty = $('#catDropEmpty');
    var imgClear = $('#catImgClear');
    var productsBox = $('#catProducts');
    var productsError = $('#catProductsError');
    var addProductBtn = $('#catAddProduct');
    var productTemplate = $('#catProductTemplate');
    var productsInput = $('#catProductos');
    var productSeq = 0;

    var editingId = '';
    var existingImage = '';
    var previewUrl = '';
    var pendingUploads = 0;

    var deleteDialog = $('#catDelete');
    var deleteName = $('#catDeleteName');
    var deleteError = $('#catDeleteError');
    var deleteConfirm = $('#catDeleteConfirm');
    var deletingId = '';

    function updateCounter() {
      if (descCount && descInput) descCount.textContent = String(descInput.value.length);
    }

    function hideError(element, input) {
      if (element) element.hidden = true;
      if (input) input.classList.remove('is-invalid');
    }

    function showFieldError(element, input, message) {
      if (element) {
        element.textContent = message;
        element.hidden = false;
      }
      if (input) input.classList.add('is-invalid');
    }

    function hideAllErrors() {
      hideError(formError);
      hideError(titleError, titleInput);
      hideError(descError, descInput);
      hideError(imgError);
      hideError(productsError);
      if (productsBox) {
        $$('.is-invalid', productsBox).forEach(function (input) {
          input.classList.remove('is-invalid');
        });
        $$('[data-product-error]', productsBox).forEach(function (error) {
          error.hidden = true;
        });
      }
    }

    function refreshProductNumbers() {
      if (!productsBox) return;
      $$('.cat-product-row', productsBox).forEach(function (row, index) {
        var number = $('[data-product-num]', row);
        if (number) number.textContent = String(index + 1);
      });
    }

    function addProductRow(product) {
      if (!productsBox || !productTemplate) return null;
      productSeq++;
      var fragment = productTemplate.content.cloneNode(true);
      var row = fragment.querySelector('.cat-product-row');
      if (!row) return null;

      row.dataset.productId = (product && product.id) || '';
      row.dataset.imagen = (product && product.imagen) || '';
      ['titulo', 'precio', 'descripcion'].forEach(function (name) {
        var input = row.querySelector('[data-product="' + name + '"]');
        var label = row.querySelector('[data-product-label="' + name + '"]');
        if (!input) return;
        var id = 'catProd' + productSeq + name;
        input.id = id;
        if (label) label.setAttribute('for', id);
        if (product && product[name]) input.value = product[name];
      });

      var fileField = row.querySelector('[data-product-file]');
      var clearField = row.querySelector('[data-product-clear]');
      if (row.dataset.imagen) setProductImage(row, row.dataset.imagen);

      if (fileField) {
        fileField.addEventListener('change', function () {
          var file = fileField.files && fileField.files[0];
          if (file) uploadProductImage(row, file);
        });
      }
      if (clearField) {
        clearField.addEventListener('click', function () {
          if (fileField) fileField.value = '';
          setProductImage(row, '');
          hideError(row.querySelector('[data-product-error]'));
        });
      }

      productsBox.appendChild(fragment);
      refreshProductNumbers();
      return row;
    }

    function setProductImage(row, path) {
      if (!row) return;
      row.dataset.imagen = path || '';
      var preview = row.querySelector('[data-product-preview]');
      var placeholder = row.querySelector('[data-product-placeholder]');
      var clearField = row.querySelector('[data-product-clear]');
      if (row._previewUrl) {
        URL.revokeObjectURL(row._previewUrl);
        row._previewUrl = '';
      }
      if (preview) {
        if (path) {
          preview.src = path;
          preview.hidden = false;
        } else {
          preview.hidden = true;
          preview.removeAttribute('src');
        }
      }
      if (placeholder) placeholder.hidden = Boolean(path);
      if (clearField) clearField.hidden = !path;
    }

    function productRowError(row, message) {
      var error = row && row.querySelector('[data-product-error]');
      if (!error) return;
      error.textContent = message;
      error.hidden = !message;
    }

    function updateSubmitState() {
      if (!submit) return;
      if (pendingUploads > 0) {
        submit.disabled = true;
      } else if (!submit.classList.contains('is-loading')) {
        submit.disabled = false;
      }
    }

    function uploadProductImage(row, file) {
      if (!row || !file) return;
      var drop = row.querySelector('[data-product-drop]');
      var uploading = row.querySelector('[data-product-uploading]');
      var fileField = row.querySelector('[data-product-file]');
      var allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

      productRowError(row, '');
      if (file.type && allowed.indexOf(file.type) === -1) {
        productRowError(row, 'Usa JPG, PNG, WebP o AVIF.');
        if (fileField) fileField.value = '';
        return;
      }
      if (file.size > 6 * 1024 * 1024) {
        productRowError(row, 'La foto debe pesar menos de 6 MB.');
        if (fileField) fileField.value = '';
        return;
      }

      if (row._previewUrl) URL.revokeObjectURL(row._previewUrl);
      row._previewUrl = URL.createObjectURL(file);
      var preview = row.querySelector('[data-product-preview]');
      var placeholder = row.querySelector('[data-product-placeholder]');
      if (preview) {
        preview.src = row._previewUrl;
        preview.hidden = false;
      }
      if (placeholder) placeholder.hidden = true;
      if (uploading) uploading.hidden = false;
      if (drop) drop.classList.add('is-uploading');

      pendingUploads++;
      updateSubmitState();

      var payload = new FormData();
      payload.append('imagen', file);

      fetch('catalogo.php?action=upload', {
        method: 'POST',
        body: payload,
        credentials: 'same-origin',
        headers: {
          'X-CSRF-Token': csrf,
          'Accept': 'application/json'
        }
      })
        .then(function (response) {
          return response.text().then(function (text) {
            var data;
            try {
              data = JSON.parse(text);
            } catch (error) {
              throw new Error('No se pudo subir la foto. Intenta de nuevo.');
            }
            if (!response.ok || !data.ok) {
              throw new Error(data.error || 'No se pudo subir la foto.');
            }
            return data;
          });
        })
        .then(function (data) {
          if (row.isConnected) setProductImage(row, data.imagen);
        })
        .catch(function (error) {
          if (!row.isConnected) return;
          productRowError(row, error.message);
          setProductImage(row, row.dataset.imagen || '');
          if (fileField) fileField.value = '';
        })
        .finally(function () {
          pendingUploads = Math.max(0, pendingUploads - 1);
          updateSubmitState();
          if (uploading) uploading.hidden = true;
          if (drop) drop.classList.remove('is-uploading');
        });
    }

    function clearProducts() {
      if (!productsBox) return;
      $$('.cat-product-row', productsBox).forEach(function (row) {
        if (row._previewUrl) {
          URL.revokeObjectURL(row._previewUrl);
          row._previewUrl = '';
        }
      });
      productsBox.innerHTML = '';
    }

    function collectProducts() {
      if (!productsBox) return [];
      return $$('.cat-product-row', productsBox).map(function (row) {
        var product = {
          id: row.dataset.productId || '',
          imagen: row.dataset.imagen || ''
        };
        ['titulo', 'precio', 'descripcion'].forEach(function (name) {
          var input = row.querySelector('[data-product="' + name + '"]');
          product[name] = input ? input.value.trim() : '';
        });
        return product;
      });
    }

    function validateProducts() {
      if (!productsBox) return true;
      var rows = $$('.cat-product-row', productsBox);
      if (!rows.length) {
        showFieldError(productsError, null, 'Agrega al menos un producto a la categoría.');
        return false;
      }

      var valid = true;
      rows.forEach(function (row) {
        var title = row.querySelector('[data-product="titulo"]');
        var description = row.querySelector('[data-product="descripcion"]');
        if (!title || title.value.trim().length < 2) {
          if (title) title.classList.add('is-invalid');
          valid = false;
        }
        if (!description || description.value.trim().length < 5) {
          if (description) description.classList.add('is-invalid');
          valid = false;
        }
      });

      if (!valid) {
        showFieldError(productsError, null, 'Cada producto necesita título (mínimo 2 caracteres) y descripción (mínimo 5).');
      }
      return valid;
    }

    function resetPreview() {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        previewUrl = '';
      }
      if (preview) {
        preview.hidden = true;
        preview.removeAttribute('src');
      }
      if (dropEmpty) dropEmpty.hidden = false;
      if (imgClear) imgClear.hidden = true;
    }

    function showExistingImage() {
      if (!preview) return;
      if (existingImage) {
        preview.src = existingImage;
        preview.hidden = false;
        if (dropEmpty) dropEmpty.hidden = true;
      } else {
        resetPreview();
      }
    }

    function resetEditor() {
      if (form) form.reset();
      editingId = '';
      existingImage = '';
      resetPreview();
      hideAllErrors();
      clearProducts();
      addProductRow();
      if (idInput) idInput.value = '';
      if (productsInput) productsInput.value = '[]';
      updateCounter();
    }

    function openEditor(id) {
      if (!editor) return;
      resetEditor();
      if (id) {
        var card = findCard(id);
        if (!card) return;
        editingId = id;
        existingImage = card.dataset.imagen || '';
        if (idInput) idInput.value = id;
        if (titleInput) titleInput.value = card.dataset.titulo || '';
        if (descInput) descInput.value = card.dataset.descripcion || '';
        showExistingImage();
        clearProducts();
        var products = getProducts(card);
        if (products.length) {
          products.forEach(function (product) { addProductRow(product); });
        } else {
          addProductRow();
        }
        if (editorTitle) editorTitle.textContent = 'Editar categoría';
        if (submitLabel) submitLabel.textContent = 'Guardar cambios';
      } else {
        if (editorTitle) editorTitle.textContent = 'Nueva categoría';
        if (submitLabel) submitLabel.textContent = 'Crear categoría';
      }
      updateCounter();
      openDialog(editor);
      if (titleInput) {
        window.setTimeout(function () { titleInput.focus(); }, 80);
      }
    }

    function handleFile() {
      if (!fileInput) return;
      var file = fileInput.files && fileInput.files[0];
      if (!file) return;

      var allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
      if (file.type && allowed.indexOf(file.type) === -1) {
        showFieldError(imgError, null, 'Formato no permitido. Usa JPG, PNG, WebP o AVIF.');
        fileInput.value = '';
        return;
      }
      if (file.size > 6 * 1024 * 1024) {
        showFieldError(imgError, null, 'La imagen debe pesar menos de 6 MB.');
        fileInput.value = '';
        return;
      }

      hideError(imgError);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(file);
      if (preview) {
        preview.src = previewUrl;
        preview.hidden = false;
      }
      if (dropEmpty) dropEmpty.hidden = true;
      if (imgClear) imgClear.hidden = false;
    }

    function clearNewImage() {
      if (fileInput) fileInput.value = '';
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        previewUrl = '';
      }
      hideError(imgError);
      if (imgClear) imgClear.hidden = true;
      if (existingImage) {
        showExistingImage();
      } else {
        if (preview) {
          preview.hidden = true;
          preview.removeAttribute('src');
        }
        if (dropEmpty) dropEmpty.hidden = false;
      }
    }

    function validate() {
      var valid = true;
      hideAllErrors();

      var title = titleInput ? titleInput.value.trim() : '';
      var description = descInput ? descInput.value.trim() : '';
      var hasFile = Boolean(fileInput && fileInput.files && fileInput.files[0]);

      if (title.length < 2) {
        showFieldError(titleError, titleInput, 'Escribe un título de al menos 2 caracteres.');
        valid = false;
      }
      if (description.length < 10) {
        showFieldError(descError, descInput, 'Escribe una descripción de al menos 10 caracteres.');
        valid = false;
      }
      if (!hasFile && !existingImage) {
        showFieldError(imgError, null, 'Selecciona una imagen para la categoría.');
        valid = false;
      }
      if (!validateProducts()) valid = false;
      return valid;
    }

    function focusFirstError() {
      var candidates = [titleInput, descInput];
      if (productsBox) candidates = candidates.concat($$('.is-invalid', productsBox));
      var first = candidates.find(function (input) {
        return input && input.classList.contains('is-invalid');
      });
      if (first) first.focus();
      else if (productsError && !productsError.hidden && productsBox) {
        productsBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else if (drop) {
        drop.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }

    function setBusy(button, busy, label) {
      if (!button) return;
      button.disabled = busy;
      button.classList.toggle('is-loading', busy);
      if (label) label.textContent = busy ? 'Guardando…' : button.dataset.label || '';
    }

    if (titleInput) {
      titleInput.addEventListener('input', function () { hideError(titleError, titleInput); });
    }
    if (descInput) {
      descInput.addEventListener('input', function () {
        hideError(descError, descInput);
        updateCounter();
      });
    }
    if (fileInput) {
      fileInput.addEventListener('change', handleFile);
    }
    if (imgClear) {
      imgClear.addEventListener('click', clearNewImage);
    }

    if (addProductBtn) {
      addProductBtn.addEventListener('click', function () {
        var row = addProductRow();
        if (!row) return;
        var input = $('[data-product="titulo"]', row);
        if (input) {
          input.focus();
          row.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
    }

    if (productsBox) {
      productsBox.addEventListener('click', function (event) {
        var remove = event.target.closest('[data-product-remove]');
        if (!remove) return;
        var row = remove.closest('.cat-product-row');
        if (row) row.remove();
        refreshProductNumbers();
        hideError(productsError);
      });
      productsBox.addEventListener('input', function (event) {
        if (event.target.matches('[data-product]')) {
          event.target.classList.remove('is-invalid');
          hideError(productsError);
        }
      });
    }

    if (drop) {
      ['dragenter', 'dragover'].forEach(function (type) {
        drop.addEventListener(type, function (event) {
          event.preventDefault();
          drop.classList.add('is-over');
        });
      });
      ['dragleave', 'dragend'].forEach(function (type) {
        drop.addEventListener(type, function () { drop.classList.remove('is-over'); });
      });
      drop.addEventListener('drop', function (event) {
        event.preventDefault();
        drop.classList.remove('is-over');
        var file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
        if (!file || !fileInput) return;
        try {
          var transfer = new DataTransfer();
          transfer.items.add(file);
          fileInput.files = transfer.files;
        } catch (error) {}
        handleFile();
      });
    }

    if (editor) {
      $$('[data-cat-editor-close]', editor).forEach(function (element) {
        element.addEventListener('click', function () { closeDialog(editor); });
      });
      editor.addEventListener('click', function (event) {
        if (event.target === editor) closeDialog(editor);
      });
      editor.addEventListener('close', function () {
        if (previewUrl) {
          URL.revokeObjectURL(previewUrl);
          previewUrl = '';
        }
      });
    }

    if (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        if (pendingUploads > 0) {
          if (formError) {
            formError.textContent = 'Espera a que terminen de subir las fotos de los productos.';
            formError.hidden = false;
          }
          return;
        }
        if (!validate()) {
          focusFirstError();
          return;
        }

        var originalLabel = submitLabel ? submitLabel.textContent : '';
        setBusy(submit, true, submitLabel);
        hideError(formError);

        if (productsInput) productsInput.value = JSON.stringify(collectProducts());
        var data = new FormData(form);

        fetch('catalogo.php?action=save', {
          method: 'POST',
          body: data,
          credentials: 'same-origin',
          headers: {
            'X-CSRF-Token': csrf,
            'Accept': 'application/json'
          }
        })
          .then(function (response) {
            return response.text().then(function (text) {
              var payload;
              try {
                payload = JSON.parse(text);
              } catch (error) {
                throw new Error('El servidor respondió de forma inesperada. Intenta de nuevo.');
              }
              if (!response.ok || !payload.ok) {
                var failure = new Error(payload.error || 'No se pudo guardar la categoría.');
                failure.campo = payload.campo || '';
                throw failure;
              }
              return payload;
            });
          })
          .then(function (payload) {
            closeDialog(editor);
            if (payload.creada && search) {
              search.value = '';
            }
            upsertCard(payload.categoria);
            showToast(payload.mensaje || 'Categoría guardada.');
          })
          .catch(function (error) {
            if (formError) {
              formError.textContent = error.message;
              formError.hidden = false;
            }
            if (error.campo === 'titulo' && titleInput) titleInput.focus();
            if (error.campo === 'descripcion' && descInput) descInput.focus();
            if (error.campo === 'productos') {
              showFieldError(productsError, null, error.message);
              if (productsBox) productsBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            if (error.campo === 'imagen' && drop) drop.scrollIntoView({ behavior: 'smooth', block: 'center' });
          })
          .finally(function () {
            setBusy(submit, false, submitLabel);
            if (submitLabel) submitLabel.textContent = originalLabel;
          });
      });
    }

    /* Eliminar */
    function openDelete(id) {
      var card = findCard(id);
      if (!card || !deleteDialog) return;
      deletingId = id;
      if (deleteName) deleteName.textContent = card.dataset.titulo || '';
      if (deleteError) deleteError.hidden = true;
      openDialog(deleteDialog);
    }

    if (deleteDialog) {
      $$('[data-cat-delete-cancel]', deleteDialog).forEach(function (element) {
        element.addEventListener('click', function () { closeDialog(deleteDialog); });
      });
      deleteDialog.addEventListener('click', function (event) {
        if (event.target === deleteDialog) closeDialog(deleteDialog);
      });
      deleteDialog.addEventListener('close', function () {
        deletingId = '';
        if (deleteError) deleteError.hidden = true;
      });
    }

    if (deleteConfirm) {
      deleteConfirm.addEventListener('click', function () {
        if (!deletingId) return;
        var original = deleteConfirm.textContent;
        deleteConfirm.disabled = true;
        deleteConfirm.textContent = 'Eliminando…';
        if (deleteError) deleteError.hidden = true;

        var data = new FormData();
        data.append('id', deletingId);

        fetch('catalogo.php?action=delete', {
          method: 'POST',
          body: data,
          credentials: 'same-origin',
          headers: {
            'X-CSRF-Token': csrf,
            'Accept': 'application/json'
          }
        })
          .then(function (response) {
            return response.text().then(function (text) {
              var payload;
              try {
                payload = JSON.parse(text);
              } catch (error) {
                throw new Error('El servidor respondió de forma inesperada. Intenta de nuevo.');
              }
              if (!response.ok || !payload.ok) {
                throw new Error(payload.error || 'No se pudo eliminar la categoría.');
              }
              return payload;
            });
          })
          .then(function (payload) {
            var card = findCard(deletingId);
            if (card) card.remove();
            closeDialog(deleteDialog);
            applyFilter();
            showToast(payload.mensaje || 'Categoría eliminada.');
          })
          .catch(function (error) {
            if (deleteError) {
              deleteError.textContent = error.message;
              deleteError.hidden = false;
            }
          })
          .finally(function () {
            deleteConfirm.disabled = false;
            deleteConfirm.textContent = original;
          });
      });
    }

    if (grid) {
      grid.addEventListener('click', function (event) {
        var edit = event.target.closest('[data-cat-edit]');
        if (edit) {
          event.preventDefault();
          openEditor(edit.dataset.catEdit);
          return;
        }
        var remove = event.target.closest('[data-cat-delete]');
        if (remove) {
          event.preventDefault();
          openDelete(remove.dataset.catDelete);
        }
      });
    }

    var newButton = $('#catNew');
    if (newButton) newButton.addEventListener('click', function () { openEditor(); });

    var emptyNew = $('#catEmptyNew');
    if (emptyNew) emptyNew.addEventListener('click', function () { openEditor(); });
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

  watchImages();
  applyFilter();
})();
