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
        header('Location: catalogo.php', true, 303);
        exit;
    } else {
        $loginError = 'Clave incorrecta. Revisa e intenta de nuevo.';
    }
}

if ($action === 'logout' && $method === 'POST') {
    if (catalogo_check_csrf($_POST['csrf'] ?? '')) {
        catalogo_logout();
    }
    header('Location: catalogo.php', true, 303);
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

/* ------------------------------- Datos de página ---------------------------- */
$categorias = catalogo_load();
$total = count($categorias);
$totalProductos = 0;
foreach ($categorias as $categoriaConteo) {
    $totalProductos += count($categoriaConteo['productos']);
}
$openId = isset($_GET['cat']) ? (string) $_GET['cat'] : '';
$openCat = catalogo_valid_id($openId) ? catalogo_find($categorias, $openId) : null;
$showLogin = !$isAdmin && $openCat === null
    && ($loginError !== '' || isset($_GET['admin']) || $action === 'login');
$csrf = catalogo_csrf();
$totalLabel = $total === 1 ? '1 categoría' : $total . ' categorías';
$productosLabel = $totalProductos === 1 ? '1 producto' : $totalProductos . ' productos';
$actualizado = is_file(catalogo_data_file()) ? (int) filemtime(catalogo_data_file()) : time();

$detalle = $openCat;
$detalleTitulo = $detalle['titulo'] ?? '';
$detalleDescripcion = $detalle['descripcion'] ?? '';
$detalleProductos = $detalle['productos'] ?? [];
$detalleImagen = $detalle['imagen'] ?? 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
$detalleWhatsapp = catalogo_whatsapp($detalleTitulo);

?>
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Catálogo de productos · SEO Repuestos SpA</title>
  <meta name="description" content="Catálogo de neumáticos, lubricantes, frenos y filtros para camiones, buses y flotas en Atacama y Coquimbo. Stock inmediato y cotización directa por WhatsApp.">
  <meta name="theme-color" content="#0f0f12">
  <meta name="csrf-token" content="<?= catalogo_e($csrf) ?>">

  <meta property="og:type" content="website">
  <meta property="og:url" content="https://www.seorepuestos.cl/catalogo.php">
  <meta property="og:title" content="Catálogo · SEO Repuestos SpA">
  <meta property="og:description" content="Neumáticos, lubricantes, frenos y filtros con stock inmediato en la III y IV Región.">
  <meta property="og:image" content="https://www.seorepuestos.cl/img/logo_seo_header.webp">

  <link rel="icon" type="image/png" href="img/favicon.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Space+Grotesk:wght@600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="style.css">
  <link rel="stylesheet" href="catalogo.css">
</head>
<body class="cat-page<?= $isAdmin ? ' is-admin' : '' ?>"<?= $openCat !== null ? ' data-open="' . catalogo_e($openCat['id']) . '"' : '' ?><?= $showLogin ? ' data-login="1"' : '' ?>>
  <a class="skip-link" href="#catalogo">Ir al catálogo</a>

  <svg class="svg-defs" aria-hidden="true">
    <defs>
      <symbol id="wa" viewBox="0 0 32 32"><path d="M16 3C9 3 3.4 8.6 3.4 15.5c0 2.3.6 4.4 1.7 6.3L3 29l7.4-2c1.8 1 3.8 1.5 5.6 1.5 6.9 0 12.6-5.6 12.6-12.5S22.9 3 16 3zm6.5 17.5c-.3.8-1.6 1.5-2.2 1.6-.6.1-1.3.1-2.1-.1-.5-.2-1.2-.4-2-.8-3.5-1.5-5.8-5-6-5.3-.2-.2-1.4-1.9-1.4-3.6s.9-2.5 1.2-2.9c.3-.3.7-.4.9-.4h.7c.2 0 .5-.1.8.6.3.7 1 2.5 1.1 2.7.1.2.1.4 0 .6-.1.2-.2.4-.4.6l-.5.6c-.2.2-.4.4-.2.8.2.4 1 1.6 2.1 2.6 1.4 1.2 2.6 1.6 3 1.8.4.2.6.2.8-.1.2-.3.9-1 1.1-1.4.2-.4.5-.3.8-.2.3.1 2 .9 2.3 1.1.3.2.6.3.7.4.1.2.1.8-.2 1.6z"/></symbol>
      <symbol id="arrow" viewBox="0 0 24 24"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
      <symbol id="arrow-left" viewBox="0 0 24 24"><path d="M19 12H6M11 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
      <symbol id="close" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></symbol>
      <symbol id="search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m16.5 16.5 4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></symbol>
      <symbol id="plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></symbol>
      <symbol id="trash" viewBox="0 0 24 24"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></symbol>
      <symbol id="pencil" viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="m13 7 4 4" fill="none" stroke="currentColor" stroke-width="1.9"/></symbol>
      <symbol id="image" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="8.5" cy="9.5" r="1.5" fill="currentColor"/><path d="m4 17 5-5 4 4 3-3 4 4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></symbol>
      <symbol id="check" viewBox="0 0 24 24"><path d="m4 12 5 5 11-11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></symbol>
      <symbol id="grid" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="14" y="3" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="3" y="14" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="14" y="14" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/></symbol>
      <symbol id="tire" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" stroke="currentColor" stroke-width="1.5"/></symbol>
      <symbol id="download" viewBox="0 0 24 24"><path d="M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5M4 19.5h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
    </defs>
  </svg>

  <div class="ambient" aria-hidden="true"><i></i><i></i><i></i></div>

  <div class="cat-shell">
    <header class="cat-header">
      <div class="cat-wrap cat-header-in">
        <a class="cat-brand" href="index.php" aria-label="SEO Repuestos SPA, volver al inicio">
          <img src="img/logo_seo_header.webp" alt="SEO Repuestos SPA" width="480" height="165">
        </a>
        <div class="cat-header-actions">
          <a class="cat-back" href="index.php">
            <svg aria-hidden="true"><use href="#arrow-left"/></svg><span>Inicio</span>
          </a>
          <a class="btn y sm cat-header-wa" href="<?= catalogo_e(catalogo_whatsapp()) ?>" target="_blank" rel="noopener">
            <svg aria-hidden="true"><use href="#wa"/></svg><span>Cotizar</span>
          </a>
        </div>
      </div>
    </header>

    <main id="catalogo">
      <section class="cat-page-head">
        <div class="cat-wrap cat-page-head-in">
          <div class="cat-page-head-copy">
            <p class="cat-kicker"><span class="live-dot"></span> Catálogo SEO Repuestos</p>
            <h1 class="cat-title">Catálogo</h1>
            <p class="cat-head-meta">
              <span><b id="catStatsCats"><?= $total ?></b> <span id="catStatsCatsLabel"><?= $total === 1 ? 'categoría' : 'categorías' ?></span></span>
              <i aria-hidden="true"></i>
              <span><b id="catStatsProds"><?= $totalProductos ?></b> <span id="catStatsProdsLabel"><?= $totalProductos === 1 ? 'producto' : 'productos' ?></span></span>
            </p>
          </div>
          <div class="cat-head-actions">
            <button type="button" class="btn line cat-pdf" id="catPdf">
              <svg aria-hidden="true"><use href="#download"/></svg><span>Exportar PDF</span>
            </button>
            <a class="btn y cat-head-wa" href="<?= catalogo_e(catalogo_whatsapp()) ?>" target="_blank" rel="noopener">
              <svg aria-hidden="true"><use href="#wa"/></svg><span>Cotizar</span>
            </a>
          </div>
        </div>
      </section>

      <div class="cat-toolbar-wrap">
        <div class="cat-wrap cat-toolbar">
          <label class="cat-search" for="catSearch">
            <svg aria-hidden="true"><use href="#search"/></svg>
            <span class="sr-only">Buscar categoría o producto</span>
            <input type="search" id="catSearch" placeholder="Buscar categoría o producto…" autocomplete="off" spellcheck="false" enterkeyhint="search">
            <button type="button" class="cat-search-clear" id="catSearchClear" aria-label="Limpiar búsqueda" hidden>
              <svg aria-hidden="true"><use href="#close"/></svg>
            </button>
          </label>
          <p class="cat-count" id="catCount" aria-live="polite"><?= catalogo_e($totalLabel) ?></p>
        </div>
      </div>

      <section class="cat-wrap cat-grid-wrap" aria-labelledby="catGridTitle">
        <h2 class="sr-only" id="catGridTitle">Categorías del catálogo</h2>

        <div class="cat-grid" id="catGrid">
          <?php foreach ($categorias as $i => $cat): ?>
            <?php $catProductos = count($cat['productos']); ?>
            <article class="cat-card" data-id="<?= catalogo_e($cat['id']) ?>" data-titulo="<?= catalogo_e($cat['titulo']) ?>" data-descripcion="<?= catalogo_e($cat['descripcion']) ?>" data-imagen="<?= catalogo_e($cat['imagen']) ?>" data-productos="<?= catalogo_e(json_encode($cat['productos'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)) ?>">
              <div class="cat-card-media">
                <img src="<?= catalogo_e($cat['imagen']) ?>" alt="" loading="<?= $i < 3 ? 'eager' : 'lazy' ?>" decoding="async">
                <span class="cat-card-count"><?= $catProductos ?> <?= $catProductos === 1 ? 'producto' : 'productos' ?></span>
              </div>
              <div class="cat-card-body">
                <h3><?= catalogo_e($cat['titulo']) ?></h3>
                <p><?= catalogo_e($cat['descripcion']) ?></p>
                <span class="cat-card-cta">Ver productos <svg aria-hidden="true"><use href="#arrow"/></svg></span>
              </div>
              <a class="cat-card-hit" href="catalogo.php?cat=<?= rawurlencode($cat['id']) ?>" data-cat-open="<?= catalogo_e($cat['id']) ?>" aria-label="Ver productos de <?= catalogo_e($cat['titulo']) ?>"></a>
              <?php if ($isAdmin): ?>
                <div class="cat-card-admin">
                  <button type="button" class="cat-icon-btn" data-cat-edit="<?= catalogo_e($cat['id']) ?>" aria-label="Editar <?= catalogo_e($cat['titulo']) ?>" title="Editar">
                    <svg aria-hidden="true"><use href="#pencil"/></svg>
                  </button>
                  <button type="button" class="cat-icon-btn is-danger" data-cat-delete="<?= catalogo_e($cat['id']) ?>" aria-label="Eliminar <?= catalogo_e($cat['titulo']) ?>" title="Eliminar">
                    <svg aria-hidden="true"><use href="#trash"/></svg>
                  </button>
                </div>
              <?php endif; ?>
            </article>
          <?php endforeach; ?>
        </div>

        <div class="cat-state" id="catNoResults" hidden>
          <span class="cat-state-icon"><svg aria-hidden="true"><use href="#search"/></svg></span>
          <h2>Sin resultados para «<span id="catQuery"></span>»</h2>
          <p>Prueba con otra palabra o cuéntanos qué necesitas. Te lo conseguimos.</p>
          <a class="btn y" href="<?= catalogo_e(catalogo_whatsapp()) ?>" target="_blank" rel="noopener">
            <svg aria-hidden="true"><use href="#wa"/></svg> Consultar por WhatsApp
          </a>
        </div>

        <div class="cat-state" id="catEmpty" <?= $total > 0 ? 'hidden' : '' ?>>
          <span class="cat-state-icon"><svg aria-hidden="true"><use href="#grid"/></svg></span>
          <h2>Estamos preparando el catálogo</h2>
          <p>Muy pronto verás aquí todas nuestras categorías. Mientras tanto, escríbenos y te cotizamos al instante.</p>
          <div class="cat-state-actions">
            <a class="btn y" href="<?= catalogo_e(catalogo_whatsapp()) ?>" target="_blank" rel="noopener">
              <svg aria-hidden="true"><use href="#wa"/></svg> Cotizar por WhatsApp
            </a>
            <?php if ($isAdmin): ?>
              <button type="button" class="btn line" id="catEmptyNew">
                <svg aria-hidden="true"><use href="#plus"/></svg> Crear la primera categoría
              </button>
            <?php endif; ?>
          </div>
        </div>
      </section>

      <section class="cat-wrap cat-help" aria-labelledby="catHelpTitle">
        <div class="cat-help-in">
          <div>
            <p class="cat-kicker">¿No encuentras lo que buscas?</p>
            <h2 id="catHelpTitle">Te lo conseguimos.</h2>
            <p>Cuéntanos la medida, marca o repuesto que necesitas. Sergio te responde directo y coordinamos la entrega en terreno.</p>
          </div>
          <a class="btn y big" href="<?= catalogo_e(catalogo_whatsapp()) ?>" target="_blank" rel="noopener">
            <svg aria-hidden="true"><use href="#wa"/></svg> Hablar con Sergio
          </a>
        </div>
      </section>
    </main>

    <footer class="cat-footer">
      <div class="cat-wrap cat-footer-in">
        <div class="cat-footer-brand">
          <a class="cat-brand cat-brand-footer" href="index.php" aria-label="SEO Repuestos SPA, volver al inicio">
            <img src="img/logo_seo_header.webp" alt="SEO Repuestos SPA" width="480" height="165">
          </a>
          <p>Neumáticos, lubricantes, frenos y filtros para flotas de Atacama y Coquimbo.</p>
        </div>
        <nav class="cat-footer-nav" aria-label="Enlaces del sitio">
          <a href="index.php">Inicio</a>
          <a href="index.php#productos">Productos</a>
          <a href="index.php#cobertura">Cobertura</a>
          <a href="index.php#contacto">Contacto</a>
        </nav>
        <div class="cat-footer-contact">
          <a href="tel:+56992550408">+56 9 9255 0408</a>
          <a href="mailto:solmedo@seorepuestos.cl">solmedo@seorepuestos.cl</a>
          <span>Andrés Juliá 118, Coquimbo</span>
        </div>
      </div>
      <div class="cat-wrap cat-footer-base">
        <span>© <?= date('Y') ?> SEO Repuestos SpA</span>
        <span>Desde 2016 · Atacama + Coquimbo</span>
        <a href="catalogo.php?admin=1">Administrar catálogo</a>
      </div>
    </footer>
  </div>

  <!-- Documento para imprimir / exportar a PDF -->
  <section class="cat-print" id="catPrint" aria-hidden="true">
    <header class="cat-print-head">
      <img src="img/logo_seo_header.webp" alt="SEO Repuestos SpA" width="480" height="165">
      <div class="cat-print-head-copy">
        <p class="cat-print-brand">SEO Repuestos SpA</p>
        <h1>Catálogo de productos</h1>
        <p class="cat-print-meta"><?= catalogo_e($totalLabel) ?> · <?= catalogo_e($productosLabel) ?> · Actualizado el <?= date('d/m/Y', $actualizado) ?></p>
      </div>
      <div class="cat-print-contact">
        <b>+56 9 9255 0408</b>
        <span>solmedo@seorepuestos.cl</span>
        <span>Andrés Juliá 118, Coquimbo</span>
        <span>www.seorepuestos.cl</span>
      </div>
    </header>

    <?php foreach ($categorias as $cat): ?>
      <section class="cat-print-cat">
        <header class="cat-print-cat-head">
          <h2><?= catalogo_e($cat['titulo']) ?></h2>
          <span><?= count($cat['productos']) ?> <?= count($cat['productos']) === 1 ? 'producto' : 'productos' ?></span>
        </header>
        <p class="cat-print-cat-desc"><?= catalogo_e($cat['descripcion']) ?></p>
        <?php foreach ($cat['productos'] as $producto): ?>
          <article class="cat-print-product">
            <?php if (($producto['imagen'] ?? '') !== ''): ?>
              <img class="cat-print-thumb" src="<?= catalogo_e($producto['imagen']) ?>" alt="" loading="lazy" decoding="async">
            <?php endif; ?>
            <div class="cat-print-product-main">
              <div class="cat-print-product-head">
                <h3><?= catalogo_e($producto['titulo']) ?></h3>
                <b><?= catalogo_e($producto['precio'] !== '' ? $producto['precio'] : 'A cotizar') ?></b>
              </div>
              <p><?= catalogo_e($producto['descripcion']) ?></p>
            </div>
          </article>
        <?php endforeach; ?>
      </section>
    <?php endforeach; ?>
  </section>

  <a class="cat-fab" href="<?= catalogo_e(catalogo_whatsapp()) ?>" target="_blank" rel="noopener" aria-label="Cotizar por WhatsApp">
    <svg aria-hidden="true"><use href="#wa"/></svg><span>Cotizar</span>
  </a>

  <!-- Detalle de categoría -->
  <dialog class="cat-dialog cat-detail" id="catDetail" aria-labelledby="catDetailTitle"<?= $openCat !== null ? ' open' : '' ?>>
    <div class="cat-dialog-card cat-detail-card">
      <a class="cat-dialog-close" href="catalogo.php" data-cat-close aria-label="Cerrar detalle">
        <svg aria-hidden="true"><use href="#close"/></svg>
      </a>
      <div class="cat-detail-body">
        <div class="cat-detail-head">
          <img class="cat-detail-icon" id="catDetailIcon" src="<?= catalogo_e($detalleImagen) ?>" alt="" width="72" height="72">
          <div class="cat-detail-head-copy">
            <p class="cat-kicker"><span class="live-dot"></span> Categoría</p>
            <h2 id="catDetailTitle"><?= catalogo_e($detalleTitulo) ?></h2>
          </div>
        </div>
        <p class="cat-detail-desc" id="catDetailDesc"><?= catalogo_e($detalleDescripcion) ?></p>
        <div class="cat-detail-meta">
          <span id="catDetailCount"><?= count($detalleProductos) ?> <?= count($detalleProductos) === 1 ? 'producto' : 'productos' ?></span>
          <span>Stock inmediato · Entrega en terreno</span>
        </div>
        <div class="cat-detail-products" id="catDetailProducts">
          <?php foreach ($detalleProductos as $producto): ?>
            <?php $pImagen = (string) ($producto['imagen'] ?? ''); ?>
            <article class="cat-product">
              <div class="cat-product-media<?= $pImagen === '' ? ' is-empty' : '' ?>">
                <?php if ($pImagen !== ''): ?>
                  <img src="<?= catalogo_e($pImagen) ?>" alt="<?= catalogo_e($producto['titulo']) ?>" loading="lazy" decoding="async">
                <?php else: ?>
                  <svg aria-hidden="true"><use href="#image"/></svg>
                <?php endif; ?>
              </div>
              <div class="cat-product-body">
                <h3><?= catalogo_e($producto['titulo']) ?></h3>
                <b class="cat-product-price"><?= catalogo_e($producto['precio'] !== '' ? $producto['precio'] : 'A cotizar') ?></b>
                <p><?= catalogo_e($producto['descripcion']) ?></p>
                <a class="cat-product-wa" href="<?= catalogo_e(catalogo_whatsapp($producto['titulo'])) ?>" target="_blank" rel="noopener">
                  Cotizar <svg aria-hidden="true"><use href="#arrow"/></svg>
                </a>
              </div>
            </article>
          <?php endforeach; ?>
          <?php if (!$detalleProductos): ?>
            <p class="cat-detail-empty">Los productos de esta categoría se están actualizando. Escríbenos y te cotizamos.</p>
          <?php endif; ?>
        </div>
        <div class="cat-detail-actions">
          <a class="btn y" id="catDetailWa" href="<?= catalogo_e($detalleWhatsapp) ?>" target="_blank" rel="noopener">
            <svg aria-hidden="true"><use href="#wa"/></svg> Cotizar la categoría
          </a>
          <button type="button" class="btn line" id="catDetailPdf">
            <svg aria-hidden="true"><use href="#download"/></svg> Descargar PDF
          </button>
        </div>
        <p class="cat-detail-note">Precios referenciales. Confirma stock y disponibilidad con Sergio.</p>
      </div>
    </div>
  </dialog>

  <?php if (!$isAdmin): ?>
    <!-- Acceso al panel -->
    <dialog class="cat-dialog cat-login" id="catLogin" aria-labelledby="catLoginTitle"<?= $showLogin ? ' open' : '' ?>>
      <div class="cat-dialog-card cat-login-card">
        <a class="cat-dialog-close" href="catalogo.php" data-cat-login-close aria-label="Cerrar acceso">
          <svg aria-hidden="true"><use href="#close"/></svg>
        </a>
        <span class="cat-login-icon"><svg aria-hidden="true"><use href="#tire"/></svg></span>
        <p class="cat-kicker">Área privada</p>
        <h2 id="catLoginTitle">Administrar catálogo</h2>
        <p class="cat-login-lead">Ingresa la clave para administrar categorías y sus productos.</p>
        <?php if ($loginError !== ''): ?>
          <p class="cat-form-error" role="alert"><?= catalogo_e($loginError) ?></p>
        <?php endif; ?>
        <form method="post" action="catalogo.php?action=login" class="cat-login-form">
          <input type="hidden" name="csrf" value="<?= catalogo_e($csrf) ?>">
          <label for="catPassword">Clave de administración</label>
          <input type="password" id="catPassword" name="password" required autocomplete="current-password" autofocus placeholder="••••••••••">
          <button type="submit" class="btn y">Entrar</button>
        </form>
        <a class="cat-linkbtn" href="catalogo.php" data-cat-login-close>Volver al catálogo</a>
      </div>
    </dialog>
  <?php endif; ?>

  <?php if ($isAdmin): ?>
    <!-- Editor de categoría -->
    <dialog class="cat-dialog cat-editor" id="catEditor" aria-labelledby="catEditorTitle">
      <div class="cat-dialog-card cat-form-card">
        <div class="cat-form-head">
          <div>
            <p class="cat-kicker">Administración</p>
            <h2 id="catEditorTitle">Nueva categoría</h2>
          </div>
          <button type="button" class="cat-dialog-close" data-cat-editor-close aria-label="Cerrar editor">
            <svg aria-hidden="true"><use href="#close"/></svg>
          </button>
        </div>

        <form id="catForm" enctype="multipart/form-data" novalidate>
          <input type="hidden" name="id" id="catId" value="">
          <div class="cat-form-grid">
            <div class="cat-field cat-field-full">
              <label for="catTitulo">Título <span class="cat-required">*</span></label>
              <input type="text" id="catTitulo" name="titulo" maxlength="80" required autocomplete="off" placeholder="Ej: Neumáticos para camión">
              <p class="cat-field-error" id="catTituloError" hidden></p>
            </div>
            <div class="cat-field cat-field-full">
              <label for="catDescripcion">Descripción <span class="cat-required">*</span></label>
              <textarea id="catDescripcion" name="descripcion" rows="4" maxlength="600" required placeholder="Describe qué incluye esta categoría, medidas, marcas o aplicaciones…"></textarea>
              <div class="cat-field-foot">
                <p class="cat-field-error" id="catDescError" hidden></p>
                <span class="cat-counter"><b id="catDescCount">0</b> / 600</span>
              </div>
            </div>
            <div class="cat-field cat-field-full">
              <label for="catImagen">Imagen <span class="cat-required">*</span></label>
              <div class="cat-drop" id="catDrop">
                <img id="catImgPreview" alt="" hidden>
                <div class="cat-drop-empty" id="catDropEmpty">
                  <svg aria-hidden="true"><use href="#image"/></svg>
                  <b>Arrastra una foto o toca para elegir</b>
                  <small>JPG, PNG, WebP o AVIF · máx. 6 MB</small>
                </div>
                <input type="file" id="catImagen" name="imagen" accept="image/jpeg,image/png,image/webp,image/avif" class="cat-file">
              </div>
              <p class="cat-hint">La foto se recorta automáticamente en la tarjeta.
                <button type="button" class="cat-linkbtn" id="catImgClear" hidden>Quitar imagen nueva</button>
              </p>
              <p class="cat-field-error" id="catImgError" hidden></p>
            </div>
            <div class="cat-field cat-field-full">
              <div class="cat-products-head">
                <div>
                  <label>Productos <span class="cat-required">*</span></label>
                  <p class="cat-hint">Cada producto lleva título, descripción y valor.</p>
                </div>
                <button type="button" class="btn line sm" id="catAddProduct">
                  <svg aria-hidden="true"><use href="#plus"/></svg> Agregar producto
                </button>
              </div>
              <div class="cat-products" id="catProducts"></div>
              <p class="cat-field-error" id="catProductsError" hidden></p>
            </div>
          </div>
          <input type="hidden" name="productos" id="catProductos" value="[]">
          <p class="cat-form-error" id="catFormError" role="alert" hidden></p>
          <div class="cat-form-foot">
            <button type="button" class="btn line" data-cat-editor-close>Cancelar</button>
            <button type="submit" class="btn y" id="catSubmit">
              <svg aria-hidden="true"><use href="#check"/></svg><span>Crear categoría</span>
            </button>
          </div>
        </form>
      </div>
    </dialog>

    <template id="catProductTemplate">
      <div class="cat-product-row">
        <div class="cat-product-row-head">
          <span class="cat-product-row-title">Producto <b data-product-num></b></span>
          <button type="button" class="cat-icon-btn is-danger" data-product-remove aria-label="Quitar producto" title="Quitar producto">
            <svg aria-hidden="true"><use href="#trash"/></svg>
          </button>
        </div>
        <div class="cat-product-grid">
          <div class="cat-field cat-product-media-field">
            <label>Foto</label>
            <div class="cat-product-drop" data-product-drop>
              <img data-product-preview alt="" hidden>
              <span class="cat-product-drop-empty" data-product-placeholder>
                <svg aria-hidden="true"><use href="#image"/></svg>
                <small>Subir foto</small>
              </span>
              <span class="cat-product-uploading" data-product-uploading hidden>Subiendo…</span>
              <input type="file" class="cat-file" accept="image/jpeg,image/png,image/webp,image/avif" data-product-file aria-label="Foto del producto">
              <button type="button" class="cat-product-clear" data-product-clear hidden aria-label="Quitar foto del producto">
                <svg aria-hidden="true"><use href="#close"/></svg>
              </button>
            </div>
            <p class="cat-field-error" data-product-error hidden></p>
          </div>
          <div class="cat-field cat-product-title">
            <label data-product-label="titulo">Título <span class="cat-required">*</span></label>
            <input type="text" data-product="titulo" maxlength="120" autocomplete="off" placeholder="Ej: 295/80R22.5 SUPERMEALLIR SM994">
          </div>
          <div class="cat-field cat-product-price-field">
            <label data-product-label="precio">Valor <span class="cat-optional">(opcional)</span></label>
            <input type="text" data-product="precio" maxlength="48" autocomplete="off" placeholder="Ej: $175.000 + IVA">
          </div>
          <div class="cat-field cat-product-desc cat-field-full">
            <label data-product-label="descripcion">Descripción <span class="cat-required">*</span></label>
            <textarea rows="2" data-product="descripcion" maxlength="600" placeholder="Medida, posición, telas, rendimiento…"></textarea>
          </div>
        </div>
      </div>
    </template>

    <!-- Confirmar eliminación -->
    <dialog class="cat-dialog cat-confirm" id="catDelete" aria-labelledby="catDeleteTitle">
      <div class="cat-dialog-card cat-confirm-card">
        <span class="cat-confirm-icon"><svg aria-hidden="true"><use href="#trash"/></svg></span>
        <h2 id="catDeleteTitle">¿Eliminar categoría?</h2>
        <p>Vas a eliminar <strong id="catDeleteName"></strong> y todos sus productos del catálogo. Esta acción no se puede deshacer.</p>
        <p class="cat-form-error" id="catDeleteError" role="alert" hidden></p>
        <div class="cat-confirm-actions">
          <button type="button" class="btn line" data-cat-delete-cancel>Cancelar</button>
          <button type="button" class="btn is-danger" id="catDeleteConfirm">Sí, eliminar</button>
        </div>
      </div>
    </dialog>

    <!-- Barra de administración -->
    <div class="cat-adminbar" role="region" aria-label="Administración del catálogo">
      <span class="cat-adminbar-tag"><i></i><span>Modo administrador</span></span>
      <div class="cat-adminbar-actions">
        <button type="button" class="btn y sm" id="catNew">
          <svg aria-hidden="true"><use href="#plus"/></svg> Nueva categoría
        </button>
        <form method="post" action="catalogo.php?action=logout">
          <input type="hidden" name="csrf" value="<?= catalogo_e($csrf) ?>">
          <button type="submit" class="cat-adminbar-exit">Salir</button>
        </form>
      </div>
    </div>
  <?php endif; ?>

  <div class="toast" id="catToast" role="status" aria-live="polite" hidden></div>

  <script src="catalogo.js" defer></script>
</body>
</html>
