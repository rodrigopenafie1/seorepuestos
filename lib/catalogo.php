<?php
declare(strict_types=1);

/**
 * Catálogo administrable sin base de datos.
 *
 * Las categorías viven en data/catalogo.json y las imágenes subidas desde el
 * panel se guardan en img/catalogo/. Este archivo solo contiene utilidades
 * (lectura, validación, escritura y sesión); no imprime nada.
 */

const CATALOGO_MAX_TITULO = 80;
const CATALOGO_MAX_DESCRIPCION = 600;
const CATALOGO_MAX_PRECIO = 48;
const CATALOGO_MAX_CATEGORIAS = 60;
const CATALOGO_MAX_PRODUCTOS = 80;
const CATALOGO_MAX_PRODUCTO_TITULO = 120;
const CATALOGO_MAX_PRODUCTO_DESCRIPCION = 600;
const CATALOGO_MAX_IMAGEN_BYTES = 6291456; // 6 MB

function catalogo_root(): string
{
    return dirname(__DIR__);
}

function catalogo_data_file(): string
{
    return catalogo_root() . '/data/catalogo.json';
}

function catalogo_upload_dir(): string
{
    return catalogo_root() . '/img/catalogo';
}

function catalogo_upload_rel(): string
{
    return 'img/catalogo';
}

/**
 * Normaliza texto libre: recorta, unifica saltos de línea, quita controles y
 * limita el largo sin romper caracteres UTF-8.
 */
function catalogo_text(mixed $value, int $max): string
{
    if (is_array($value) || is_object($value)) {
        return '';
    }
    $text = trim((string) $value);
    $text = str_replace(["\r\n", "\r"], "\n", $text);
    $text = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $text) ?? '';
    if (function_exists('mb_substr')) {
        $text = mb_substr($text, 0, $max, 'UTF-8');
    } else {
        $text = substr($text, 0, $max);
    }
    return trim($text);
}

function catalogo_strlen(string $text): int
{
    return function_exists('mb_strlen') ? mb_strlen($text, 'UTF-8') : strlen($text);
}

/**
 * Acepta solo rutas locales de imagen dentro de img/ y devuelve la ruta
 * normalizada, o '' si no es válida.
 */
function catalogo_clean_image_path(string $path): string
{
    $path = trim(str_replace('\\', '/', $path));
    $path = preg_replace('~/+~', '/', $path) ?? '';
    if ($path === '' || strlen($path) > 255) {
        return '';
    }
    if ($path[0] === '/' || str_contains($path, '..') || !str_starts_with($path, 'img/')) {
        return '';
    }
    return preg_match('~^img/[A-Za-z0-9][A-Za-z0-9._/-]*\.(?:jpe?g|png|webp|avif)$~i', $path) ? $path : '';
}

function catalogo_new_id(): string
{
    return 'c-' . bin2hex(random_bytes(6));
}

function catalogo_valid_id(string $id): bool
{
    return (bool) preg_match('/^c-[a-f0-9]{12}$/', $id);
}

function catalogo_new_product_id(): string
{
    return 'p-' . bin2hex(random_bytes(6));
}

function catalogo_valid_product_id(string $id): bool
{
    return (bool) preg_match('/^p-[a-f0-9]{12}$/', $id);
}

/**
 * Convierte un producto crudo del JSON en una entrada válida.
 *
 * Los productos sin id válido reciben uno determinista para que una migración
 * desde un JSON antiguo no cambie los identificadores en cada lectura.
 */
function catalogo_normalize_product(mixed $raw, string $fallbackKey = ''): ?array
{
    if (!is_array($raw)) {
        return null;
    }

    $titulo = catalogo_text($raw['titulo'] ?? '', CATALOGO_MAX_PRODUCTO_TITULO);
    $descripcion = catalogo_text($raw['descripcion'] ?? '', CATALOGO_MAX_PRODUCTO_DESCRIPCION);
    $precio = catalogo_text($raw['precio'] ?? '', CATALOGO_MAX_PRECIO);
    $imagen = catalogo_clean_image_path((string) ($raw['imagen'] ?? ''));

    if ($titulo === '' || $descripcion === '') {
        return null;
    }

    $id = (string) ($raw['id'] ?? '');
    if (!catalogo_valid_product_id($id)) {
        $id = 'p-' . substr(hash('sha256', $fallbackKey . '|' . $titulo . '|' . $descripcion . '|' . $precio), 0, 12);
    }

    return [
        'id' => $id,
        'titulo' => $titulo,
        'descripcion' => $descripcion,
        'precio' => $precio,
        'imagen' => $imagen,
    ];
}

/**
 * Convierte una entrada cruda del JSON en una categoría válida.
 */
function catalogo_normalize(mixed $raw): ?array
{
    if (!is_array($raw)) {
        return null;
    }

    $id = (string) ($raw['id'] ?? '');
    $titulo = catalogo_text($raw['titulo'] ?? '', CATALOGO_MAX_TITULO);
    $descripcion = catalogo_text($raw['descripcion'] ?? '', CATALOGO_MAX_DESCRIPCION);
    $imagen = catalogo_clean_image_path((string) ($raw['imagen'] ?? ''));

    if (!catalogo_valid_id($id) || $titulo === '' || $descripcion === '' || $imagen === '') {
        return null;
    }

    $productos = [];
    $vistos = [];
    $productosRaw = $raw['productos'] ?? [];
    if (is_array($productosRaw)) {
        foreach ($productosRaw as $index => $productoRaw) {
            $producto = catalogo_normalize_product($productoRaw, $id . '|' . $index);
            if ($producto === null || isset($vistos[$producto['id']])) {
                continue;
            }
            $vistos[$producto['id']] = true;
            $productos[] = $producto;
            if (count($productos) >= CATALOGO_MAX_PRODUCTOS) {
                break;
            }
        }
    }

    $creado = trim((string) ($raw['creado'] ?? ''));
    if ($creado === '' || strtotime($creado) === false) {
        $creado = gmdate('c');
    }

    return [
        'id' => $id,
        'titulo' => $titulo,
        'descripcion' => $descripcion,
        'imagen' => $imagen,
        'creado' => $creado,
        'productos' => $productos,
    ];
}

/**
 * @return array<int, array<string, string>>
 */
function catalogo_load(): array
{
    $file = catalogo_data_file();
    if (!is_file($file)) {
        return [];
    }
    $raw = @file_get_contents($file);
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $data = json_decode($raw, true);
    if (!is_array($data)) {
        return [];
    }

    $items = $data['categorias'] ?? $data;
    if (!is_array($items)) {
        return [];
    }

    $out = [];
    $seen = [];
    foreach ($items as $item) {
        $cat = catalogo_normalize($item);
        if ($cat === null || isset($seen[$cat['id']])) {
            continue;
        }
        $seen[$cat['id']] = true;
        $out[] = $cat;
    }
    return $out;
}

/**
 * Guarda las categorías de forma atómica (temporal + rename) para no dejar
 * nunca un JSON a medio escribir.
 *
 * @param array<int, array<string, string>> $categorias
 */
function catalogo_save(array $categorias): bool
{
    $file = catalogo_data_file();
    $dir = dirname($file);
    if (!is_dir($dir) && !@mkdir($dir, 0775, true) && !is_dir($dir)) {
        return false;
    }

    $payload = json_encode([
        'actualizado' => gmdate('c'),
        'categorias' => array_values($categorias),
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

    if ($payload === false) {
        return false;
    }

    $tmp = @tempnam($dir, 'catalogo-');
    if ($tmp === false) {
        return false;
    }
    if (@file_put_contents($tmp, $payload . "\n", LOCK_EX) === false) {
        @unlink($tmp);
        return false;
    }
    @chmod($tmp, 0664);
    if (!@rename($tmp, $file)) {
        @unlink($tmp);
        return false;
    }
    return true;
}

/**
 * @param array<int, array<string, string>> $items
 */
function catalogo_find(array $items, string $id): ?array
{
    foreach ($items as $item) {
        if ($item['id'] === $id) {
            return $item;
        }
    }
    return null;
}

function catalogo_managed_image(string $path): bool
{
    return str_starts_with($path, catalogo_upload_rel() . '/');
}

/**
 * Borra las subidas del panel que ya no referencia ninguna categoría ni
 * producto. Solo toca archivos `cat-*` con cierta antigüedad, para no
 * eliminar una imagen recién subida desde un formulario que aún no se guarda.
 *
 * @param array<int, array<string, mixed>> $categorias
 */
function catalogo_sweep_uploads(array $categorias, int $minAgeSeconds = 300): void
{
    $dir = realpath(catalogo_upload_dir());
    if ($dir === false) {
        return;
    }

    $referenced = [];
    foreach ($categorias as $categoria) {
        $imagen = (string) ($categoria['imagen'] ?? '');
        if ($imagen !== '') {
            $referenced[$imagen] = true;
        }
        foreach (($categoria['productos'] ?? []) as $producto) {
            $productoImagen = (string) ($producto['imagen'] ?? '');
            if ($productoImagen !== '') {
                $referenced[$productoImagen] = true;
            }
        }
    }

    $limit = time() - max(0, $minAgeSeconds);
    foreach (glob($dir . '/cat-*') ?: [] as $file) {
        if (!is_file($file)) {
            continue;
        }
        $rel = catalogo_upload_rel() . '/' . basename($file);
        if (isset($referenced[$rel])) {
            continue;
        }
        $mtime = @filemtime($file);
        if ($mtime !== false && $mtime > $limit) {
            continue;
        }
        @unlink($file);
    }
}


/**
 * Borra únicamente imágenes subidas por el panel, nunca fotos originales.
 */
function catalogo_delete_image(string $path): void
{
    $path = catalogo_clean_image_path($path);
    if ($path === '' || !catalogo_managed_image($path)) {
        return;
    }
    $real = realpath(catalogo_root() . '/' . $path);
    $dir = realpath(catalogo_upload_dir());
    if ($real === false || $dir === false) {
        return;
    }
    if (str_starts_with($real, $dir . DIRECTORY_SEPARATOR) && is_file($real)) {
        @unlink($real);
    }
}

function catalogo_whatsapp(string $titulo = ''): string
{
    $titulo = trim($titulo);
    $texto = $titulo === ''
        ? 'Hola SEO Repuestos SPA, quisiera cotizar con ustedes.'
        : 'Hola SEO Repuestos SPA, quisiera cotizar ' . $titulo . '.';
    return 'https://wa.me/56992550408?text=' . rawurlencode($texto);
}

function catalogo_e(mixed $value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/**
 * @return array{password_hash: string, session_name: string}
 */
function catalogo_config(): array
{
    static $config = null;
    if (is_array($config)) {
        return $config;
    }
    $file = catalogo_root() . '/catalogo-config.php';
    $loaded = is_file($file) ? include $file : [];
    if (!is_array($loaded)) {
        $loaded = [];
    }
    $config = $loaded + [
        'password_hash' => '',
        'session_name' => 'seocat',
    ];
    return $config;
}

function catalogo_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $config = catalogo_config();
    $name = (string) ($config['session_name'] ?? 'seocat');
    if ($name === '') {
        $name = 'seocat';
    }
    $secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['SERVER_PORT'] ?? '') === '443');
    session_name($name);
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax',
        'secure' => $secure,
    ]);
    @session_start();
}

function catalogo_is_admin(): bool
{
    return ($_SESSION['catalogo_admin'] ?? false) === true;
}

function catalogo_csrf(): string
{
    if (empty($_SESSION['catalogo_csrf']) || !is_string($_SESSION['catalogo_csrf'])) {
        $_SESSION['catalogo_csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['catalogo_csrf'];
}

function catalogo_check_csrf(mixed $token): bool
{
    if (!is_string($token) || $token === '') {
        return false;
    }
    $expected = $_SESSION['catalogo_csrf'] ?? '';
    return is_string($expected) && $expected !== '' && hash_equals($expected, $token);
}

function catalogo_login_wait(): int
{
    $until = (int) ($_SESSION['catalogo_login_until'] ?? 0);
    return max(0, $until - time());
}

/**
 * Verifica la clave con un límite simple de intentos por sesión.
 */
function catalogo_login_attempt(string $password): bool
{
    if (catalogo_login_wait() > 0) {
        return false;
    }

    $config = catalogo_config();
    $hash = (string) ($config['password_hash'] ?? '');
    $ok = $hash !== '' && password_verify($password, $hash);

    if ($ok) {
        session_regenerate_id(true);
        $_SESSION['catalogo_admin'] = true;
        $_SESSION['catalogo_login_fails'] = 0;
        unset($_SESSION['catalogo_login_until']);
        $_SESSION['catalogo_csrf'] = bin2hex(random_bytes(32));
        return true;
    }

    $fails = (int) ($_SESSION['catalogo_login_fails'] ?? 0) + 1;
    $_SESSION['catalogo_login_fails'] = $fails;
    if ($fails >= 5) {
        $_SESSION['catalogo_login_until'] = time() + 60;
        $_SESSION['catalogo_login_fails'] = 0;
    }
    return false;
}

function catalogo_logout(): void
{
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(
            session_name(),
            '',
            [
                'expires' => time() - 42000,
                'path' => $params['path'],
                'domain' => $params['domain'],
                'secure' => (bool) $params['secure'],
                'httponly' => (bool) $params['httponly'],
                'samesite' => 'Lax',
            ]
        );
    }
    @session_destroy();
}
