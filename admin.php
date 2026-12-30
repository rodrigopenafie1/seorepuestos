<?php
declare(strict_types=1);

require __DIR__ . '/lib/catalogo.php';

header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: strict-origin-when-cross-origin');

catalogo_session();

/**
 * Responde JSON y termina la ejecución.
 */
function cat_json(array $payload, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, max-age=0');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/**
 * Valida y guarda una imagen subida desde el panel.
 *
 * @return array{0: ?string, 1: ?string} [ruta relativa, error]
 */
function cat_store_upload(array $file): array
{
    $error = $file['error'] ?? UPLOAD_ERR_NO_FILE;
    if (is_array($error)) {
        return [null, 'La imagen no se recibió correctamente.'];
    }
    $error = (int) $error;
    if ($error === UPLOAD_ERR_NO_FILE) {
        return [null, 'Selecciona una imagen.'];
    }
    if ($error === UPLOAD_ERR_INI_SIZE || $error === UPLOAD_ERR_FORM_SIZE) {
        return [null, 'La imagen supera el tamaño máximo de 6 MB.'];
    }
    if ($error !== UPLOAD_ERR_OK) {
        return [null, 'No se pudo subir la imagen. Intenta de nuevo.'];
    }

    $size = (int) ($file['size'] ?? 0);
    if ($size <= 0 || $size > CATALOGO_MAX_IMAGEN_BYTES) {
        return [null, 'La imagen debe pesar menos de 6 MB.'];
    }

    $tmp = (string) ($file['tmp_name'] ?? '');
    if ($tmp === '' || !is_uploaded_file($tmp)) {
        return [null, 'La imagen no llegó al servidor.'];
    }

    $info = @getimagesize($tmp);
    $mime = is_array($info) ? (string) ($info['mime'] ?? '') : '';
    $allowed = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'image/avif' => 'avif',
    ];
    if (!isset($allowed[$mime])) {
        return [null, 'Formato no permitido. Usa JPG, PNG, WebP o AVIF.'];
    }

    $width = (int) ($info[0] ?? 0);
    $height = (int) ($info[1] ?? 0);
    if ($width < 200 || $height < 150) {
        return [null, 'La imagen es muy pequeña. Usa al menos 200 × 150 px.'];
    }
    if ($width > 8000 || $height > 8000) {
        return [null, 'La imagen es demasiado grande en dimensiones (máximo 8000 px).'];
    }

    $dir = catalogo_upload_dir();
    if (!is_dir($dir) && !@mkdir($dir, 0775, true) && !is_dir($dir)) {
        return [null, 'No existe la carpeta de imágenes. Revisa los permisos del servidor.'];
    }

    $name = 'cat-' . gmdate('Ymd') . '-' . bin2hex(random_bytes(5)) . '.' . $allowed[$mime];
    $dest = $dir . '/' . $name;
    if (!@move_uploaded_file($tmp, $dest)) {
        return [null, 'No se pudo guardar la imagen. Revisa los permisos de la carpeta.'];
    }
    @chmod($dest, 0644);

    return [catalogo_upload_rel() . '/' . $name, null];
}

$action = isset($_GET['action']) ? (string) $_GET['action'] : '';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$loginError = '';

/* ------------------------------ Acceso al panel ----------------------------- */
if ($action === 'login' && $method === 'POST') {
    $wait = catalogo_login_wait();
    if ($wait > 0) {
        $loginError = 'Demasiados intentos. Espera ' . $wait . ' segundos.';
    } elseif (!catalogo_check_csrf($_POST['csrf'] ?? '')) {
        $loginError = 'La sesión expiró. Intenta de nuevo.';
    } elseif (catalogo_login_attempt((string) ($_POST['password'] ?? ''))) {
        header('Location: admin.php', true, 303);
        exit;
    } else {
        $loginError = 'Clave incorrecta. Revisa e intenta de nuevo.';
    }
}

if ($action === 'logout' && $method === 'POST') {
    if (catalogo_check_csrf($_POST['csrf'] ?? '')) {
        catalogo_logout();
    }
    header('Location: admin.php', true, 303);
    exit;
}

$isAdmin = catalogo_is_admin();

/* ------------------------------ Subida de fotos ----------------------------- */
if ($action === 'upload') {
    if (!$isAdmin) {
        cat_json(['ok' => false, 'error' => 'Tu sesión expiró. Vuelve a iniciar sesión.'], 401);
    }
    if ($method !== 'POST') {
        cat_json(['ok' => false, 'error' => 'Método no permitido.'], 405);
    }
    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? ($_POST['csrf'] ?? '');
    if (!catalogo_check_csrf($token)) {
        cat_json(['ok' => false, 'error' => 'Token de seguridad inválido. Recarga la página.'], 419);
    }

    $upload = $_FILES['imagen'] ?? null;
    if (!is_array($upload)) {
        cat_json(['ok' => false, 'error' => 'Selecciona una imagen.'], 422);
    }
    [$path, $error] = cat_store_upload($upload);
    if ($error !== null || $path === null) {
        cat_json(['ok' => false, 'error' => $error ?? 'No se pudo subir la imagen.'], 422);
    }

    cat_json(['ok' => true, 'imagen' => $path]);
}

/* --------------------------------- API JSON -------------------------------- */
if ($action === 'save' || $action === 'delete') {
    if (!$isAdmin) {
        cat_json(['ok' => false, 'error' => 'Tu sesión expiró. Vuelve a iniciar sesión.'], 401);
    }
    if ($method !== 'POST') {
        cat_json(['ok' => false, 'error' => 'Método no permitido.'], 405);
    }
    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? ($_POST['csrf'] ?? '');
    if (!catalogo_check_csrf($token)) {
        cat_json(['ok' => false, 'error' => 'Token de seguridad inválido. Recarga la página.'], 419);
    }

    $items = catalogo_load();

    if ($action === 'delete') {
        $id = (string) ($_POST['id'] ?? '');
        if (!catalogo_valid_id($id)) {
            cat_json(['ok' => false, 'error' => 'Categoría no válida.'], 422);
        }
        $existing = catalogo_find($items, $id);
        if ($existing === null) {
            cat_json(['ok' => false, 'error' => 'Esa categoría ya no existe.'], 404);
        }

        $items = array_values(array_filter($items, static function (array $cat) use ($id): bool {
            return $cat['id'] !== $id;
        }));

        if (!catalogo_save($items)) {
            cat_json(['ok' => false, 'error' => 'No se pudo guardar el catálogo. Revisa los permisos de la carpeta data.'], 500);
        }
        catalogo_delete_image($existing['imagen']);
        catalogo_sweep_uploads($items);

        cat_json([
            'ok' => true,
            'id' => $id,
            'total' => count($items),
            'mensaje' => 'Categoría eliminada.',
        ]);
    }

    /* Guardar (crear o editar) */
    $id = (string) ($_POST['id'] ?? '');
    $existing = null;
    if ($id !== '') {
        if (!catalogo_valid_id($id)) {
            cat_json(['ok' => false, 'error' => 'Categoría no válida.'], 422);
        }
        $existing = catalogo_find($items, $id);
        if ($existing === null) {
            cat_json(['ok' => false, 'error' => 'Esa categoría ya no existe. Recarga la página.'], 404);
        }
    }

    $titulo = catalogo_text($_POST['titulo'] ?? '', CATALOGO_MAX_TITULO);
    $descripcion = catalogo_text($_POST['descripcion'] ?? '', CATALOGO_MAX_DESCRIPCION);

    if (catalogo_strlen($titulo) < 2) {
        cat_json(['ok' => false, 'error' => 'El título es obligatorio (mínimo 2 caracteres).', 'campo' => 'titulo'], 422);
    }
    if (catalogo_strlen($descripcion) < 10) {
        cat_json(['ok' => false, 'error' => 'La descripción es obligatoria (mínimo 10 caracteres).', 'campo' => 'descripcion'], 422);
    }

    if ($existing === null && count($items) >= CATALOGO_MAX_CATEGORIAS) {
        cat_json(['ok' => false, 'error' => 'Llegaste al límite de ' . CATALOGO_MAX_CATEGORIAS . ' categorías.'], 422);
    }

    /* Productos: llegan como JSON dentro del formulario de la categoría. */
    $productosRaw = $_POST['productos'] ?? '[]';
    $productosData = is_string($productosRaw) ? json_decode($productosRaw, true) : null;
    if (!is_array($productosData)) {
        cat_json(['ok' => false, 'error' => 'Los productos no se recibieron correctamente. Intenta de nuevo.', 'campo' => 'productos'], 422);
    }
    if (count($productosData) === 0) {
        cat_json(['ok' => false, 'error' => 'Agrega al menos un producto a la categoría.', 'campo' => 'productos'], 422);
    }
    if (count($productosData) > CATALOGO_MAX_PRODUCTOS) {
        cat_json(['ok' => false, 'error' => 'Llegaste al límite de ' . CATALOGO_MAX_PRODUCTOS . ' productos por categoría.'], 422);
    }

    $productos = [];
    $productosVistos = [];
    foreach ($productosData as $index => $productoRaw) {
        if (!is_array($productoRaw)) {
            cat_json(['ok' => false, 'error' => 'Hay un producto con datos inválidos.', 'campo' => 'productos'], 422);
        }

        $ptitulo = catalogo_text($productoRaw['titulo'] ?? '', CATALOGO_MAX_PRODUCTO_TITULO);
        $pdescripcion = catalogo_text($productoRaw['descripcion'] ?? '', CATALOGO_MAX_PRODUCTO_DESCRIPCION);
        $pprecio = catalogo_text($productoRaw['precio'] ?? '', CATALOGO_MAX_PRECIO);
        $pimagen = catalogo_clean_image_path((string) ($productoRaw['imagen'] ?? ''));
        if ($pimagen !== '' && !is_file(catalogo_root() . '/' . $pimagen)) {
            $pimagen = '';
        }
        $numero = $index + 1;

        if (catalogo_strlen($ptitulo) < 2) {
            cat_json(['ok' => false, 'error' => 'El producto ' . $numero . ' necesita un título (mínimo 2 caracteres).', 'campo' => 'productos'], 422);
        }
        if (catalogo_strlen($pdescripcion) < 5) {
            cat_json(['ok' => false, 'error' => 'El producto ' . $numero . ' necesita una descripción (mínimo 5 caracteres).', 'campo' => 'productos'], 422);
        }

        $pid = (string) ($productoRaw['id'] ?? '');
        if (!catalogo_valid_product_id($pid) || isset($productosVistos[$pid])) {
            $pid = catalogo_new_product_id();
        }
        $productosVistos[$pid] = true;

        $productos[] = [
            'id' => $pid,
            'titulo' => $ptitulo,
            'descripcion' => $pdescripcion,
            'precio' => $pprecio,
            'imagen' => $pimagen,
        ];
    }

    $imagen = $existing['imagen'] ?? '';
    $upload = $_FILES['imagen'] ?? null;
    $newUpload = null;
    if (is_array($upload) && (int) ($upload['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
        [$newUpload, $uploadError] = cat_store_upload($upload);
        if ($uploadError !== null) {
            cat_json(['ok' => false, 'error' => $uploadError, 'campo' => 'imagen'], 422);
        }
        $imagen = (string) $newUpload;
    }

    if ($imagen === '') {
        cat_json(['ok' => false, 'error' => 'La imagen es obligatoria.', 'campo' => 'imagen'], 422);
    }

    $now = gmdate('c');
    $categoria = [
        'id' => $existing['id'] ?? catalogo_new_id(),
        'titulo' => $titulo,
        'descripcion' => $descripcion,
        'imagen' => $imagen,
        'creado' => $existing['creado'] ?? $now,
        'productos' => $productos,
    ];

    if ($existing !== null) {
        foreach ($items as $index => $cat) {
            if ($cat['id'] === $existing['id']) {
                $items[$index] = $categoria;
                break;
            }
        }
    } else {
        array_unshift($items, $categoria);
    }

    if (!catalogo_save($items)) {
        if ($newUpload !== null) {
            catalogo_delete_image($newUpload);
        }
        cat_json(['ok' => false, 'error' => 'No se pudo guardar el catálogo. Revisa los permisos de la carpeta data.'], 500);
    }

    if ($existing !== null && $newUpload !== null && $existing['imagen'] !== $newUpload) {
        catalogo_delete_image($existing['imagen']);
    }
    catalogo_sweep_uploads($items);

    cat_json([
        'ok' => true,
        'categoria' => $categoria,
        'total' => count($items),
        'creada' => $existing === null,
        'mensaje' => $existing === null ? 'Categoría creada.' : 'Cambios guardados.',
    ]);
}


/* ------------------------------- Página admin ------------------------------ */
$categorias = catalogo_load();
$total = count($categorias);
$totalProductos = 0;
$totalConProductos = 0;
foreach ($categorias as $categoriaConteo) {
    $cantidad = count($categoriaConteo['productos']);
    $totalProductos += $cantidad;
    if ($cantidad > 0) {
        $totalConProductos++;
    }
}
$csrf = catalogo_csrf();
$actualizado = is_file(catalogo_data_file()) ? (int) filemtime(catalogo_data_file()) : time();
$catalogoJson = json_encode($categorias, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);

if (!$isAdmin):
?>
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="robots" content="noindex, nofollow">
  <title>Administrar catálogo · SEO Repuestos SpA</title>
  <link rel="icon" type="image/png" href="img/favicon.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Space+Grotesk:wght@600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="admin.css">
</head>
<body class="adm-page adm-login-page">
  <main class="adm-login-wrap">
    <section class="adm-login-card" aria-labelledby="admLoginTitle">
      <div class="adm-brand-box">
        <img src="img/logo_seo_header.webp" alt="SEO Repuestos SpA" width="480" height="165">
      </div>
      <p class="adm-eyebrow">Área privada</p>
      <h1 id="admLoginTitle">Administrar catálogo</h1>
      <p class="adm-login-lead">Ingresa la clave de administración para editar categorías, productos y fotos.</p>
      <?php if ($loginError !== ''): ?>
        <p class="adm-alert" role="alert"><?= catalogo_e($loginError) ?></p>
      <?php endif; ?>
      <form method="post" action="admin.php?action=login" class="adm-login-form">
        <input type="hidden" name="csrf" value="<?= catalogo_e($csrf) ?>">
        <label for="catPassword">Clave de administración</label>
        <input type="password" id="catPassword" name="password" required autocomplete="current-password" autofocus placeholder="••••••••••">
        <button type="submit" class="adm-btn adm-btn-primary adm-btn-block">Entrar al panel</button>
      </form>
      <a class="adm-login-back" href="catalogo.html">← Volver al catálogo público</a>
    </section>
  </main>
</body>
</html>
<?php
exit;
endif;

$categoriasJson = $catalogoJson;
?>
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="robots" content="noindex, nofollow">
  <meta name="csrf-token" content="<?= catalogo_e($csrf) ?>">
  <title>Panel de catálogo · SEO Repuestos SpA</title>
  <link rel="icon" type="image/png" href="img/favicon.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Space+Grotesk:wght@600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="admin.css">
</head>
<body class="adm-page">
  <svg class="adm-svg" aria-hidden="true">
    <defs>
      <symbol id="i-grid" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="14" y="3" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="3" y="14" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="14" y="14" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/></symbol>
      <symbol id="i-external" viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M10 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
      <symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></symbol>
      <symbol id="i-pencil" viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="m13 7 4 4" fill="none" stroke="currentColor" stroke-width="1.9"/></symbol>
      <symbol id="i-trash" viewBox="0 0 24 24"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></symbol>
      <symbol id="i-close" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></symbol>
      <symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m16.5 16.5 4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></symbol>
      <symbol id="i-image" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="8.5" cy="9.5" r="1.5" fill="currentColor"/><path d="m4 17 5-5 4 4 3-3 4 4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></symbol>
      <symbol id="i-check" viewBox="0 0 24 24"><path d="m4 12 5 5 11-11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></symbol>
      <symbol id="i-logout" viewBox="0 0 24 24"><path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M14 8l4 4-4 4M18 12H9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
      <symbol id="i-box" viewBox="0 0 24 24"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="m4.3 7.6 7.7 4.5 7.7-4.5M12 12.1V21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></symbol>
      <symbol id="i-layers" viewBox="0 0 24 24"><path d="m12 3 9 5-9 5-9-5 9-5ZM3 13l9 5 9-5M3 17l9 5 9-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></symbol>
      <symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></symbol>
    </defs>
  </svg>

  <div class="adm-app">
    <aside class="adm-side" aria-label="Navegación">
      <a class="adm-side-brand" href="admin.php" aria-label="Panel de catálogo">
        <img src="img/logo_seo_header.webp" alt="SEO Repuestos SpA" width="480" height="165">
      </a>

      <nav class="adm-nav">
        <span class="adm-nav-label">Espacio de trabajo</span>
        <a class="adm-nav-link is-active" href="admin.php">
          <svg aria-hidden="true"><use href="#i-grid"/></svg><span>Catálogo</span>
        </a>
        <a class="adm-nav-link" href="catalogo.html" target="_blank" rel="noopener">
          <svg aria-hidden="true"><use href="#i-external"/></svg><span>Ver catálogo</span>
        </a>
      </nav>

      <div class="adm-side-card">
        <span class="adm-nav-label">Resumen</span>
        <div class="adm-side-row"><span>Categorías</span><b id="sideCats"><?= $total ?></b></div>
        <div class="adm-side-row"><span>Productos</span><b id="sideProds"><?= $totalProductos ?></b></div>
      </div>

      <form method="post" action="admin.php?action=logout" class="adm-logout-form">
        <input type="hidden" name="csrf" value="<?= catalogo_e($csrf) ?>">
        <button type="submit" class="adm-logout">
          <svg aria-hidden="true"><use href="#i-logout"/></svg><span>Cerrar sesión</span>
        </button>
      </form>
    </aside>

    <main class="adm-main">
      <header class="adm-top">
        <div class="adm-top-copy">
          <p class="adm-eyebrow">Administración</p>
          <h1>Catálogo</h1>
          <p class="adm-sub">Edita categorías, productos y fotos del catálogo público.</p>
        </div>
        <div class="adm-top-actions">
          <a class="adm-btn adm-btn-ghost" href="catalogo.html" target="_blank" rel="noopener">
            <svg aria-hidden="true"><use href="#i-external"/></svg><span>Ver catálogo</span>
          </a>
          <button type="button" class="adm-btn adm-btn-primary" id="admNew">
            <svg aria-hidden="true"><use href="#i-plus"/></svg><span>Nueva categoría</span>
          </button>
        </div>
      </header>

      <section class="adm-stats" aria-label="Resumen del catálogo">
        <article class="adm-stat">
          <span class="adm-stat-icon"><svg aria-hidden="true"><use href="#i-layers"/></svg></span>
          <small>Categorías</small>
          <b id="statCats"><?= $total ?></b>
          <span>Activas en el catálogo</span>
        </article>
        <article class="adm-stat">
          <span class="adm-stat-icon"><svg aria-hidden="true"><use href="#i-box"/></svg></span>
          <small>Productos</small>
          <b id="statProds"><?= $totalProductos ?></b>
          <span>En todas las categorías</span>
        </article>
        <article class="adm-stat">
          <span class="adm-stat-icon"><svg aria-hidden="true"><use href="#i-grid"/></svg></span>
          <small>Categorías con productos</small>
          <b id="statWith"><?= $totalConProductos ?></b>
          <span>Listas para mostrar</span>
        </article>
        <article class="adm-stat">
          <span class="adm-stat-icon"><svg aria-hidden="true"><use href="#i-clock"/></svg></span>
          <small>Última actualización</small>
          <b id="statDate"><?= date('d/m', $actualizado) ?></b>
          <span><?= date('H:i', $actualizado) ?> hrs</span>
        </article>
      </section>

      <section class="adm-list" aria-labelledby="admListTitle">
        <div class="adm-list-head">
          <div>
            <h2 id="admListTitle">Categorías</h2>
            <p id="admCount"><?= $total === 1 ? '1 categoría' : $total . ' categorías' ?></p>
          </div>
          <label class="adm-search">
            <svg aria-hidden="true"><use href="#i-search"/></svg>
            <span class="sr-only">Buscar categoría o producto</span>
            <input type="search" id="admSearch" placeholder="Buscar categoría o producto…" autocomplete="off">
          </label>
        </div>
        <div class="adm-grid" id="admGrid" aria-live="polite"></div>
        <div class="adm-empty" id="admEmpty" hidden>
          <svg aria-hidden="true"><use href="#i-search"/></svg>
          <h3>Sin resultados</h3>
          <p>Prueba con otra palabra o crea una nueva categoría.</p>
        </div>
      </section>
    </main>
  </div>

  <dialog class="adm-modal" id="admEditor" aria-labelledby="admEditorTitle">
    <div class="adm-modal-card">
      <header class="adm-modal-head">
        <div>
          <p class="adm-modal-kicker" id="admEditorKicker">Nueva categoría</p>
          <h2 id="admEditorTitle">Crear categoría</h2>
          <p class="adm-modal-sub" id="admEditorSub">Completa los datos de la categoría y agrega sus productos.</p>
        </div>
        <button type="button" class="adm-icon-btn" id="admEditorClose" aria-label="Cerrar editor">
          <svg aria-hidden="true"><use href="#i-close"/></svg>
        </button>
      </header>
      <form id="admForm" enctype="multipart/form-data" novalidate>
        <div class="adm-modal-body">
          <input type="hidden" name="id" id="admId" value="">
          <div class="adm-form-grid">
            <div class="adm-field adm-field-full">
              <label for="admTitulo">Título <span class="adm-required">*</span></label>
              <input type="text" id="admTitulo" name="titulo" maxlength="80" required autocomplete="off" placeholder="Ej: Neumáticos">
              <p class="adm-field-error" id="admTituloError" hidden></p>
            </div>
            <div class="adm-field adm-field-full">
              <label for="admDescripcion">Descripción <span class="adm-required">*</span></label>
              <textarea id="admDescripcion" name="descripcion" rows="3" maxlength="600" required placeholder="Describe qué incluye esta categoría…"></textarea>
              <div class="adm-field-foot">
                <p class="adm-field-error" id="admDescError" hidden></p>
                <span class="adm-counter"><b id="admDescCount">0</b> / 600</span>
              </div>
            </div>
            <div class="adm-field adm-field-full">
              <label>Imagen de portada <span class="adm-required">*</span></label>
              <div class="adm-drop" id="admDrop">
                <img id="admImgPreview" alt="" hidden>
                <div class="adm-drop-empty" id="admDropEmpty">
                  <span class="adm-drop-icon"><svg aria-hidden="true"><use href="#i-image"/></svg></span>
                  <b>Arrastra una foto o haz clic para elegir</b>
                  <small>JPG, PNG, WebP o AVIF · máx. 6 MB</small>
                </div>
                <input type="file" id="admImagen" name="imagen" accept="image/jpeg,image/png,image/webp,image/avif" class="adm-file" aria-label="Imagen de la categoría">
              </div>
              <div class="adm-drop-foot">
                <p class="adm-hint">Se recorta automáticamente en la tarjeta del catálogo.</p>
                <button type="button" class="adm-linkbtn" id="admImgClear" hidden>Quitar imagen nueva</button>
              </div>
              <p class="adm-field-error" id="admImgError" hidden></p>
            </div>
            <div class="adm-field adm-field-full">
              <div class="adm-products-head">
                <div>
                  <label>Productos <span class="adm-required">*</span></label>
                  <p class="adm-hint">Cada producto lleva foto opcional, título, precio y descripción.</p>
                </div>
                <button type="button" class="adm-btn adm-btn-soft adm-btn-sm" id="admAddProduct">
                  <svg aria-hidden="true"><use href="#i-plus"/></svg><span>Agregar producto</span>
                </button>
              </div>
              <div class="adm-products" id="admProducts"></div>
              <p class="adm-field-error" id="admProductsError" hidden></p>
            </div>
          </div>
          <p class="adm-alert" id="admFormError" role="alert" hidden></p>
        </div>
        <footer class="adm-modal-foot">
          <button type="button" class="adm-btn adm-btn-ghost" id="admCancel">Cancelar</button>
          <button type="submit" class="adm-btn adm-btn-primary" id="admSubmit">
            <svg aria-hidden="true"><use href="#i-check"/></svg><span>Guardar categoría</span>
          </button>
        </footer>
      </form>
    </div>
  </dialog>

  <template id="admProductTpl">
    <div class="adm-product" data-product>
      <div class="adm-product-head">
        <span class="adm-product-num">Producto <b data-num>1</b></span>
        <button type="button" class="adm-icon-btn adm-icon-btn-sm adm-icon-danger" data-remove aria-label="Quitar producto" title="Quitar producto">
          <svg aria-hidden="true"><use href="#i-trash"/></svg>
        </button>
      </div>
      <div class="adm-product-grid">
        <div class="adm-product-media">
          <div class="adm-product-drop" data-drop>
            <img data-preview alt="" hidden>
            <span class="adm-product-empty" data-empty><svg aria-hidden="true"><use href="#i-image"/></svg><small>Foto</small></span>
            <span class="adm-product-uploading" data-uploading hidden>Subiendo…</span>
            <input type="file" class="adm-file" accept="image/jpeg,image/png,image/webp,image/avif" data-file aria-label="Foto del producto">
            <button type="button" class="adm-product-clear" data-clear hidden aria-label="Quitar foto">
              <svg aria-hidden="true"><use href="#i-close"/></svg>
            </button>
          </div>
          <p class="adm-field-error" data-error hidden></p>
        </div>
        <div class="adm-product-fields">
          <div class="adm-field">
            <label>Título <span class="adm-required">*</span></label>
            <input type="text" data-producto="titulo" maxlength="120" autocomplete="off" placeholder="Ej: 295/80R22.5 SUPERMEALLIR SM994">
          </div>
          <div class="adm-field">
            <label>Precio <span class="adm-optional">(opcional)</span></label>
            <input type="text" data-producto="precio" maxlength="48" autocomplete="off" placeholder="Ej: $175.000 + IVA">
          </div>
          <div class="adm-field adm-field-full">
            <label>Descripción <span class="adm-required">*</span></label>
            <textarea rows="2" data-producto="descripcion" maxlength="600" placeholder="Medida, posición, telas, rendimiento…"></textarea>
          </div>
        </div>
      </div>
    </div>
  </template>

  <dialog class="adm-modal adm-modal-sm" id="admDelete" aria-labelledby="admDeleteTitle">
    <div class="adm-modal-card adm-confirm-card">
      <span class="adm-confirm-icon"><svg aria-hidden="true"><use href="#i-trash"/></svg></span>
      <h2 id="admDeleteTitle">¿Eliminar categoría?</h2>
      <p>Vas a eliminar <strong id="admDeleteName"></strong> y todos sus productos del catálogo. Esta acción no se puede deshacer.</p>
      <p class="adm-alert" id="admDeleteError" role="alert" hidden></p>
      <div class="adm-confirm-actions">
        <button type="button" class="adm-btn adm-btn-ghost" id="admDeleteCancel">Cancelar</button>
        <button type="button" class="adm-btn adm-btn-danger" id="admDeleteConfirm">Sí, eliminar</button>
      </div>
    </div>
  </dialog>

  <div class="adm-toast" id="admToast" role="status" aria-live="polite" hidden></div>

  <script id="admData" type="application/json"><?= $catalogoJson ?></script>
  <script src="admin.js" defer></script>
</body>
</html>
