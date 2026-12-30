# seorepuestos

Sitio web de https://www.seorepuestos.cl/

Sitio estático (HTML, CSS y JavaScript) compatible con GitHub Pages y con cualquier servidor estático local.

## Probar en local

```bash
docker compose up -d
```

Luego abrir http://localhost:8082. Los cambios en los archivos se ven al recargar; no hay que compilar.

## Catálogo

Las categorías, productos, precios e imágenes se editan en `data/catalogo.json`. Las rutas de imagen deben ser locales dentro de `img/` (por ejemplo `img/fotos_seo/26.jpeg` o `img/productos/sm994.webp`). El catálogo y la portada leen ese JSON directamente en el navegador.

Con PHP (Docker Compose incluido) también puedes administrar el catálogo desde `http://localhost:8082/admin.php`; la clave se configura con `password_hash` en `catalogo-config.php`.
