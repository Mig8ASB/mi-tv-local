MI TV LOCAL - INSTRUCCIONES

1) Descomprime el ZIP.
2) Abre index.html en tu navegador.

Si algunos canales no cargan desde archivo local:
1) Abre una terminal dentro de la carpeta mi_tv_local.
2) Ejecuta:
   python -m http.server 8080
3) Abre:
   http://localhost:8080

Por qué esto es mejor que solo M3U:
- Puedes mezclar señales HLS directas y páginas oficiales.
- Si un stream no abre por CORS, geobloqueo o token, queda el botón "Abrir oficial".
- Puedes categorizar, buscar y mantener la lista en channels.js.

Archivos:
- index.html: estructura de la página.
- styles.css: diseño visual.
- channels.js: listado de canales.
- app.js: lógica del reproductor, búsqueda y categorías.

Notas:
- La reproducción directa HLS depende de CORS, geobloqueo y del navegador.
- En Safari/iPhone el soporte HLS suele ser mejor.
- En Chrome/Edge/Firefox se usa hls.js desde CDN.

Soporte adicional:
- Si más adelante agregas un campo embed en channels.js, la página puede cargar un reproductor iframe.
