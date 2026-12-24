# Empresa Agéntica

Página con reproductor para un video compartido por enlace.

- El video está dividido en fragmentos cifrados (`v/`). Solo se reproduce con el enlace completo, que incluye la clave después de `#`. No publiques ese enlace en este repositorio.
- `config.js` activa la medición de reproducciones con PostHog.
- Para saber quién abrió el video, agrega `&p=nombre` al final del enlace.

## Marco de referencia IA-First

`marco-ia-first/` muestra un documento por páginas cifradas (`marco-ia-first/p/`), con su propia clave y su propio enlace. Usa el mismo `config.js` para medir aperturas y también acepta `&p=nombre`.
