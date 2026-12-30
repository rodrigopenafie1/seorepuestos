<?php
/**
 * Hash de la clave de administración del catálogo.
 *
 * Para generar un hash nuevo:
 *
 *   docker exec seo-repuestos-web php -r "echo password_hash('TU_NUEVA_CLAVE', PASSWORD_DEFAULT), PHP_EOL;"
 *
 * Reemplaza el valor de password_hash y guarda este archivo. No guardes la
 * clave en texto plano en el repositorio ni en capturas de pantalla.
 */
return [
    'password_hash' => '$2y$10$Ll/Say.U.pot4xe7CyoQiuQZnflsQRpIaDQ0g5EgG8v89Oazxk5Qy',
    'session_name' => 'seocat',
];
