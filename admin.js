(function () {
  'use strict';

  var $ = function (selector, context) { return (context || document).querySelector(selector); };
  var $$ = function (selector, context) {
    return Array.prototype.slice.call((context || document).querySelectorAll(selector));
  };

  var csrfMeta = $('meta[name="csrf-token"]');
  var csrf = csrfMeta ? csrfMeta.getAttribute('content') || '' : '';
  var dataEl = $('#admData');
  var categories = [];
  try {
    categories = JSON.parse(dataEl ? dataEl.textContent : '[]');
    if (!Array.isArray(categories)) categories = [];
  } catch (error) { categories = []; }

  var grid = $('#admGrid');
  var emptyState = $('#admEmpty');
  var search = $('#admSearch');
  var countLabel = $('#admCount');
  var toast = $('#admToast');
  var toastTimer = null;

  var editor = $('#admEditor');
  var form = $('#admForm');
  var formError = $('#admFormError');
  var fieldId = $('#admId');
  var fieldTitle = $('#admTitulo');
  var fieldDesc = $('#admDescripcion');
  var descCount = $('#admDescCount');
  var fieldTitleError = $('#admTituloError');
  var fieldDescError = $('#admDescError');
  var fieldImgError = $('#admImgError');
  var fieldProductsError = $('#admProductsError');
  var editorKicker = $('#admEditorKicker');
  var editorTitle = $('#admEditorTitle');
  var editorSub = $('#admEditorSub');
  var submitBtn = $('#admSubmit');
  var submitLabel = submitBtn ? $('span', submitBtn) : null;

  var drop = $('#admDrop');
  var imgInput = $('#admImagen');
  var imgPreview = $('#admImgPreview');
  var dropEmpty = $('#admDropEmpty');
  var imgClear = $('#admImgClear');

  var productsBox = $('#admProducts');
  var productTpl = $('#admProductTpl');
  var addProductBtn = $('#admAddProduct');

  var deleteDialog = $('#admDelete');
  var deleteName = $('#admDeleteName');
  var deleteError = $('#admDeleteError');
  var deleteConfirm = $('#admDeleteConfirm');

  var selectedImageFile = null;
  var existingImage = '';
  var deleteId = '';
  var dragDepth = 0;

  function normalize(value) {
    return (value || '').toString().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function categoryWord(total) { return total === 1 ? 'categoría' : 'categorías'; }
  function productWord(total) { return total === 1 ? 'producto' : 'productos'; }

  function showToast(message, kind) {
    if (!toast || !message) return;
    toast.textContent = message;
    toast.className = 'adm-toast' + (kind === 'error' ? ' is-error' : ' is-success');
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toast.hidden = true; }, 3400);
  }

  function setError(input, errorEl, message) {
    if (errorEl) {
      errorEl.textContent = message || '';
      errorEl.hidden = !message;
    }
    if (input) input.classList.toggle('is-invalid', Boolean(message));
  }

  function clearFieldErrors() {
    setError(fieldTitle, fieldTitleError, '');
    setError(fieldDesc, fieldDescError, '');
    setError(null, fieldImgError, '');
    setError(null, fieldProductsError, '');
    if (formError) { formError.textContent = ''; formError.hidden = true; }
  }

  function showFormError(message) {
    if (!formError) return;
    formError.textContent = message || '';
    formError.hidden = !message;
  }

  function updateStats() {
    var totalProducts = 0;
    var withProducts = 0;
    categories.forEach(function (category) {
      var count = (category.productos || []).length;
      totalProducts += count;
      if (count > 0) withProducts++;
    });
    var statCats = $('#statCats'); if (statCats) statCats.textContent = String(categories.length);
    var statProds = $('#statProds'); if (statProds) statProds.textContent = String(totalProducts);
    var statWith = $('#statWith'); if (statWith) statWith.textContent = String(withProducts);
    var sideCats = $('#sideCats'); if (sideCats) sideCats.textContent = String(categories.length);
    var sideProds = $('#sideProds'); if (sideProds) sideProds.textContent = String(totalProducts);
  }

  function matchesSearch(category, query) {
    if (!query) return true;
    var parts = [category.titulo || '', category.descripcion || ''];
    (category.productos || []).forEach(function (product) {
      parts.push(product.titulo || '', product.descripcion || '', product.precio || '');
    });
    return normalize(parts.join(' ')).indexOf(query) !== -1;
  }

  function icon(name) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('aria-hidden', 'true');
    var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#' + name);
    svg.appendChild(use);
    return svg;
  }

  function renderCard(category) {
    var article = document.createElement('article');
    article.className = 'adm-card';
    article.dataset.id = category.id;

    var media = document.createElement('div');
    media.className = 'adm-card-media';
    var img = document.createElement('img');
    img.src = category.imagen || '';
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    media.appendChild(img);
    var badge = document.createElement('span');
    badge.className = 'adm-card-badge';
    var productCount = (category.productos || []).length;
    badge.textContent = productCount + ' ' + productWord(productCount);
    media.appendChild(badge);
    article.appendChild(media);

    var body = document.createElement('div');
    body.className = 'adm-card-body';
    var title = document.createElement('h3');
    title.textContent = category.titulo || '';
    body.appendChild(title);
    var desc = document.createElement('p');
    desc.textContent = category.descripcion || '';
    body.appendChild(desc);

    var foot = document.createElement('div');
    foot.className = 'adm-card-foot';
    var meta = document.createElement('span');
    meta.className = 'adm-card-meta';
    meta.innerHTML = '<i></i>' + (productCount > 0 ? 'Publicada' : 'Sin productos');
    foot.appendChild(meta);

    var actions = document.createElement('div');
    actions.className = 'adm-card-actions';
    var editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'adm-icon-btn';
    editBtn.dataset.edit = category.id;
    editBtn.setAttribute('aria-label', 'Editar ' + category.titulo);
    editBtn.title = 'Editar';
    editBtn.appendChild(icon('i-pencil'));
    var deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'adm-icon-btn adm-icon-danger';
    deleteBtn.dataset.delete = category.id;
    deleteBtn.setAttribute('aria-label', 'Eliminar ' + category.titulo);
    deleteBtn.title = 'Eliminar';
    deleteBtn.appendChild(icon('i-trash'));
    actions.appendChild(editBtn);
    actions.appendChild(deleteBtn);
    foot.appendChild(actions);
    body.appendChild(foot);
    article.appendChild(body);
    return article;
  }

  function render() {
    if (!grid) return;
    var query = normalize(search ? search.value.trim() : '');
    var visible = categories.filter(function (category) { return matchesSearch(category, query); });
    grid.innerHTML = '';
    visible.forEach(function (category) { grid.appendChild(renderCard(category)); });
    if (emptyState) emptyState.hidden = visible.length > 0;
    if (countLabel) {
      if (query) {
        countLabel.textContent = visible.length + ' de ' + categories.length + ' ' + categoryWord(categories.length);
      } else {
        countLabel.textContent = categories.length + ' ' + categoryWord(categories.length);
      }
    }
    updateStats();
  }

  /* ----------------------------- Category image ---------------------------- */
  function showCategoryPreview(src) {
    if (imgPreview) {
      if (src) {
        imgPreview.src = src;
        imgPreview.hidden = false;
      } else {
        imgPreview.removeAttribute('src');
        imgPreview.hidden = true;
      }
    }
    if (dropEmpty) dropEmpty.hidden = Boolean(src);
  }

  function setCategoryFile(file) {
    clearFieldErrors();
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      setError(null, fieldImgError, 'Selecciona una imagen JPG, PNG, WebP o AVIF.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError(null, fieldImgError, 'La imagen debe pesar menos de 6 MB.');
      return;
    }
    selectedImageFile = file;
    var url = URL.createObjectURL(file);
    showCategoryPreview(url);
    if (imgClear) imgClear.hidden = false;
  }

  if (imgInput) {
    imgInput.addEventListener('change', function () {
      setCategoryFile(imgInput.files && imgInput.files[0] ? imgInput.files[0] : null);
    });
  }
  if (imgClear) {
    imgClear.addEventListener('click', function () {
      selectedImageFile = null;
      if (imgInput) imgInput.value = '';
      showCategoryPreview(existingImage);
      imgClear.hidden = true;
      setError(null, fieldImgError, '');
    });
  }
  if (drop) {
    ['dragenter', 'dragover'].forEach(function (type) {
      drop.addEventListener(type, function (event) {
        event.preventDefault();
        dragDepth++;
        drop.classList.add('is-over');
      });
    });
    ['dragleave', 'drop'].forEach(function (type) {
      drop.addEventListener(type, function (event) {
        event.preventDefault();
        dragDepth = Math.max(0, dragDepth - (type === 'drop' ? dragDepth : 1));
        if (type === 'drop' || dragDepth === 0) {
          drop.classList.remove('is-over');
          dragDepth = 0;
        }
      });
    });
    drop.addEventListener('drop', function (event) {
      var files = event.dataTransfer && event.dataTransfer.files;
      if (files && files[0]) setCategoryFile(files[0]);
    });
  }

  /* ----------------------------- Products ---------------------------------- */
  function renumberProducts() {
    if (!productsBox) return;
    $$('.adm-product', productsBox).forEach(function (row, index) {
      var num = $('[data-num]', row);
      if (num) num.textContent = String(index + 1);
    });
  }

  function setProductPreview(row, src) {
    var preview = $('[data-preview]', row);
    var empty = $('[data-empty]', row);
    var clear = $('[data-clear]', row);
    if (preview) {
      if (src) { preview.src = src; preview.hidden = false; }
      else { preview.removeAttribute('src'); preview.hidden = true; }
    }
    if (empty) empty.hidden = Boolean(src);
    if (clear) clear.hidden = !src;
  }

  function uploadProductImage(row, file) {
    var uploading = $('[data-uploading]', row);
    var dropBox = $('[data-drop]', row);
    var errorEl = $('[data-error]', row);
    if (errorEl) { errorEl.hidden = true; errorEl.textContent = ''; }
    if (!/^image\//.test(file.type)) {
      if (errorEl) { errorEl.textContent = 'Formato no permitido.'; errorEl.hidden = false; }
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      if (errorEl) { errorEl.textContent = 'La imagen supera 6 MB.'; errorEl.hidden = false; }
      return;
    }
    if (uploading) uploading.hidden = false;
    if (dropBox) dropBox.classList.add('is-uploading');
    var data = new FormData();
    data.append('imagen', file);
    fetch('admin.php?action=upload', {
      method: 'POST',
      headers: { 'X-CSRF-Token': csrf },
      body: data
    }).then(function (response) {
      return response.json().catch(function () { return { ok: false, error: 'Respuesta inválida del servidor.' }; });
    }).then(function (result) {
      if (!result || !result.ok || !result.imagen) {
        throw new Error((result && result.error) || 'No se pudo subir la foto.');
      }
      row.dataset.imagen = result.imagen;
      setProductPreview(row, result.imagen);
      var input = $('[data-file]', row);
      if (input) input.value = '';
    }).catch(function (error) {
      if (errorEl) { errorEl.textContent = error.message || 'No se pudo subir la foto.'; errorEl.hidden = false; }
    }).finally(function () {
      if (uploading) uploading.hidden = true;
      if (dropBox) dropBox.classList.remove('is-uploading');
    });
  }

  function addProduct(product) {
    if (!productTpl || !productsBox) return null;
    var fragment = productTpl.content.cloneNode(true);
    var row = $('.adm-product', fragment);
    if (!row) return null;
    product = product || {};
    row.dataset.id = product.id || '';
    row.dataset.imagen = product.imagen || '';
    var titleInput = $('[data-producto="titulo"]', row);
    var priceInput = $('[data-producto="precio"]', row);
    var descInput = $('[data-producto="descripcion"]', row);
    if (titleInput) titleInput.value = product.titulo || '';
    if (priceInput) priceInput.value = product.precio || '';
    if (descInput) descInput.value = product.descripcion || '';
    setProductPreview(row, product.imagen || '');

    var fileInput = $('[data-file]', row);
    if (fileInput) {
      fileInput.addEventListener('change', function () {
        var file = fileInput.files && fileInput.files[0];
        if (file) uploadProductImage(row, file);
      });
    }
    var clearBtn = $('[data-clear]', row);
    if (clearBtn) {
      clearBtn.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        row.dataset.imagen = '';
        if (fileInput) fileInput.value = '';
        setProductPreview(row, '');
        var empty = $('[data-empty]', row);
        if (empty) empty.hidden = false;
        var errorEl = $('[data-error]', row);
        if (errorEl) errorEl.hidden = true;
      });
    }
    var removeBtn = $('[data-remove]', row);
    if (removeBtn) {
      removeBtn.addEventListener('click', function () {
        row.remove();
        renumberProducts();
      });
    }
    productsBox.appendChild(fragment);
    renumberProducts();
    return productsBox.lastElementChild;
  }

  if (addProductBtn) {
    addProductBtn.addEventListener('click', function () {
      clearFieldErrors();
      var row = addProduct();
      var titleInput = row && $('[data-producto="titulo"]', row);
      if (titleInput) titleInput.focus();
    });
  }

  /* ----------------------------- Editor ------------------------------------ */
  function openEditor(categoryId) {
    if (!editor || !form) return;
    var category = null;
    if (categoryId) {
      category = categories.find(function (item) { return item.id === categoryId; }) || null;
    }
    form.reset();
    clearFieldErrors();
    selectedImageFile = null;
    existingImage = category ? (category.imagen || '') : '';
    if (imgInput) imgInput.value = '';
    if (drop) drop.classList.remove('is-over');
    if (dropEmpty) dropEmpty.hidden = Boolean(existingImage);
    showCategoryPreview(existingImage);
    if (imgClear) imgClear.hidden = true;
    if (fieldId) fieldId.value = category ? category.id : '';
    if (fieldTitle) fieldTitle.value = category ? category.titulo : '';
    if (fieldDesc) fieldDesc.value = category ? category.descripcion : '';
    if (descCount) descCount.textContent = String(fieldDesc ? fieldDesc.value.length : 0);
    if (productsBox) productsBox.innerHTML = '';

    var products = category && Array.isArray(category.productos) ? category.productos : [];
    if (products.length) {
      products.forEach(function (product) { addProduct(product); });
    } else {
      addProduct();
    }

    if (editorKicker) editorKicker.textContent = category ? 'Editar categoría' : 'Nueva categoría';
    if (editorTitle) editorTitle.textContent = category ? category.titulo : 'Crear categoría';
    if (editorSub) editorSub.textContent = category
      ? 'Actualiza la información, la portada y los productos de esta categoría.'
      : 'Completa los datos de la categoría y agrega sus productos.';
    if (submitLabel) submitLabel.textContent = category ? 'Guardar cambios' : 'Crear categoría';
    if (submitBtn) submitBtn.disabled = false;

    if (typeof editor.showModal === 'function') {
      if (editor.open) editor.close();
      editor.showModal();
    } else {
      editor.setAttribute('open', '');
    }
    window.setTimeout(function () { if (fieldTitle) fieldTitle.focus(); }, 60);
  }

  function closeEditor() {
    if (editor && editor.open) editor.close();
  }

  if (fieldDesc && descCount) {
    fieldDesc.addEventListener('input', function () {
      descCount.textContent = String(fieldDesc.value.length);
      if (fieldDesc.value.trim().length >= 10) setError(fieldDesc, fieldDescError, '');
    });
  }
  if (fieldTitle) {
    fieldTitle.addEventListener('input', function () {
      if (fieldTitle.value.trim().length >= 2) setError(fieldTitle, fieldTitleError, '');
    });
  }

  function collectProducts() {
    if (!productsBox) return { list: [], invalid: null };
    var rows = $$('.adm-product', productsBox);
    var list = [];
    var invalid = null;
    rows.forEach(function (row, index) {
      var titleInput = $('[data-producto="titulo"]', row);
      var priceInput = $('[data-producto="precio"]', row);
      var descInput = $('[data-producto="descripcion"]', row);
      var title = titleInput ? titleInput.value.trim() : '';
      var price = priceInput ? priceInput.value.trim() : '';
      var desc = descInput ? descInput.value.trim() : '';
      if (title.length < 2 || desc.length < 5) {
        if (!invalid) invalid = { row: row, input: title.length < 2 ? titleInput : descInput, message: 'Completa título y descripción del producto ' + (index + 1) + '.' };
        return;
      }
      var item = {
        titulo: title,
        descripcion: desc,
        precio: price,
        imagen: row.dataset.imagen || ''
      };
      if (row.dataset.id) item.id = row.dataset.id;
      list.push(item);
    });
    return { list: list, invalid: invalid };
  }

  function formToPayload() {
    return {
      id: fieldId ? fieldId.value.trim() : '',
      titulo: fieldTitle ? fieldTitle.value.trim() : '',
      descripcion: fieldDesc ? fieldDesc.value.trim() : ''
    };
  }

  if (form) {
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      clearFieldErrors();
      var payload = formToPayload();
      var valid = true;
      if (payload.titulo.length < 2) {
        setError(fieldTitle, fieldTitleError, 'El título es obligatorio (mínimo 2 caracteres).');
        valid = false;
      }
      if (payload.descripcion.length < 10) {
        setError(fieldDesc, fieldDescError, 'La descripción es obligatoria (mínimo 10 caracteres).');
        valid = false;
      }
      if (!payload.id && !selectedImageFile) {
        setError(null, fieldImgError, 'Selecciona una imagen de portada.');
        valid = false;
      }
      var collected = collectProducts();
      if (!collected.list.length && !collected.invalid) {
        setError(null, fieldProductsError, 'Agrega al menos un producto a la categoría.');
        valid = false;
      } else if (collected.invalid) {
        setError(null, fieldProductsError, collected.invalid.message);
        if (collected.invalid.input) collected.invalid.input.classList.add('is-invalid');
        if (!valid && collected.invalid.input) collected.invalid.input.focus();
        valid = false;
      }
      if (!valid) {
        if (collected.invalid && collected.invalid.input) collected.invalid.input.focus();
        showFormError('Revisa los campos marcados antes de guardar.');
        return;
      }
      if (collected.invalid) {
        showFormError(collected.invalid.message);
        if (collected.invalid.input) collected.invalid.input.focus();
        return;
      }

      var data = new FormData();
      data.append('id', payload.id);
      data.append('titulo', payload.titulo);
      data.append('descripcion', payload.descripcion);
      data.append('productos', JSON.stringify(collected.list));
      if (selectedImageFile) data.append('imagen', selectedImageFile);

      if (submitBtn) submitBtn.disabled = true;
      if (submitLabel) submitLabel.textContent = 'Guardando…';

      fetch('admin.php?action=save', {
        method: 'POST',
        headers: { 'X-CSRF-Token': csrf },
        body: data
      }).then(function (response) {
        return response.json().catch(function () { return { ok: false, error: 'Respuesta inválida del servidor.' }; });
      }).then(function (result) {
        if (!result || !result.ok || !result.categoria) {
          var message = (result && result.error) || 'No se pudo guardar la categoría.';
          var field = result && result.campo;
          if (field === 'titulo') setError(fieldTitle, fieldTitleError, message);
          else if (field === 'descripcion') setError(fieldDesc, fieldDescError, message);
          else if (field === 'imagen') setError(null, fieldImgError, message);
          else if (field === 'productos') setError(null, fieldProductsError, message);
          showFormError(message);
          throw new Error(message);
        }
        var saved = result.categoria;
        var index = categories.findIndex(function (item) { return item.id === saved.id; });
        if (index === -1) categories.unshift(saved);
        else categories[index] = saved;
        if (result.total === 0) categories = [];
        render();
        var now = new Date();
        var statDate = $('#statDate');
        var statTime = statDate && statDate.parentElement ? statDate.parentElement.querySelector('span:last-child') : null;
        if (statDate) statDate.textContent = ('0' + now.getDate()).slice(-2) + '/' + ('0' + (now.getMonth() + 1)).slice(-2);
        if (statTime) statTime.textContent = ('0' + now.getHours()).slice(-2) + ':' + ('0' + now.getMinutes()).slice(-2) + ' hrs';
        closeEditor();
        showToast(result.mensaje || 'Cambios guardados.');
      }).catch(function (error) {
        showFormError(error && error.message ? error.message : 'No se pudo guardar la categoría.');
      }).finally(function () {
        if (submitBtn) submitBtn.disabled = false;
        if (submitLabel) {
          var currentId = fieldId ? fieldId.value.trim() : '';
          submitLabel.textContent = currentId ? 'Guardar cambios' : 'Crear categoría';
        }
      });
    });
  }

  if ($('#admEditorClose')) $('#admEditorClose').addEventListener('click', closeEditor);
  if ($('#admCancel')) $('#admCancel').addEventListener('click', closeEditor);
  if (editor) {
    editor.addEventListener('click', function (event) {
      if (event.target === editor) closeEditor();
    });
  }

  /* ----------------------------- Delete ------------------------------------ */
  function openDelete(id) {
    if (!deleteDialog) return;
    var category = categories.find(function (item) { return item.id === id; });
    if (!category) return;
    deleteId = id;
    if (deleteName) deleteName.textContent = category.titulo;
    if (deleteError) { deleteError.textContent = ''; deleteError.hidden = true; }
    if (deleteConfirm) deleteConfirm.disabled = false;
    if (typeof deleteDialog.showModal === 'function') {
      if (deleteDialog.open) deleteDialog.close();
      deleteDialog.showModal();
    } else {
      deleteDialog.setAttribute('open', '');
    }
  }

  function closeDelete() {
    if (deleteDialog && deleteDialog.open) deleteDialog.close();
    deleteId = '';
  }

  if ($('#admDeleteCancel')) $('#admDeleteCancel').addEventListener('click', closeDelete);
  if (deleteDialog) {
    deleteDialog.addEventListener('click', function (event) {
      if (event.target === deleteDialog) closeDelete();
    });
  }
  if (deleteConfirm) {
    deleteConfirm.addEventListener('click', function () {
      if (!deleteId) return;
      deleteConfirm.disabled = true;
      var data = new FormData();
      data.append('id', deleteId);
      fetch('admin.php?action=delete', {
        method: 'POST',
        headers: { 'X-CSRF-Token': csrf },
        body: data
      }).then(function (response) {
        return response.json().catch(function () { return { ok: false, error: 'Respuesta inválida del servidor.' }; });
      }).then(function (result) {
        if (!result || !result.ok) {
          throw new Error((result && result.error) || 'No se pudo eliminar la categoría.');
        }
        var removed = deleteId;
        categories = categories.filter(function (item) { return item.id !== removed; });
        render();
        closeDelete();
        showToast(result.mensaje || 'Categoría eliminada.');
      }).catch(function (error) {
        if (deleteError) {
          deleteError.textContent = error && error.message ? error.message : 'No se pudo eliminar la categoría.';
          deleteError.hidden = false;
        }
        deleteConfirm.disabled = false;
      });
    });
  }

  /* ----------------------------- Events ------------------------------------ */
  if (grid) {
    grid.addEventListener('click', function (event) {
      var editBtn = event.target.closest('[data-edit]');
      if (editBtn) {
        openEditor(editBtn.dataset.edit);
        return;
      }
      var deleteBtn = event.target.closest('[data-delete]');
      if (deleteBtn) {
        openDelete(deleteBtn.dataset.delete);
      }
    });
  }
  if ($('#admNew')) $('#admNew').addEventListener('click', function () { openEditor(''); });
  if (search) {
    search.addEventListener('input', render);
    search.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && search.value) {
        search.value = '';
        render();
      }
    });
  }
  document.addEventListener('keydown', function (event) {
    if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey) {
      if (event.target.closest('input, textarea, select, [contenteditable]')) return;
      if (document.querySelector('dialog[open]')) return;
      if (!search) return;
      event.preventDefault();
      search.focus();
    }
  });

  render();
  if (window.location.hash === '#nueva') {
    window.setTimeout(function () { openEditor(''); }, 120);
  }
})();
