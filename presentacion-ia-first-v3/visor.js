// Muestra la presentación a partir de un archivo cifrado (AES-GCM).
// La clave viaja en el enlace, después de "#", y el navegador nunca la envía al servidor.
(async () => {
  const $ = (id) => document.getElementById(id);
  const aviso = $("aviso");
  addEventListener("hashchange", () => location.reload());

  let llave;
  try {
    const clave = location.hash.slice(1).split("&")[0];
    const bytes = Uint8Array.from(atob(clave.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    if (bytes.length !== 16) throw new Error("clave");
    llave = await crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["decrypt"]);
  } catch {
    aviso.textContent = "El enlace está incompleto. Ábrelo de nuevo tal como te lo compartieron, sin cortar el final.";
    return;
  }

  const descargar = async () => {
    for (let intento = 0; ; intento++) {
      try {
        const r = await fetch("presentacion.bin", { cache: "no-cache" });
        if (!r.ok) throw new Error("HTTP " + r.status);
        return await r.arrayBuffer();
      } catch (e) {
        if (intento >= 4) throw e;
        await new Promise((ok) => setTimeout(ok, 500 * 2 ** intento));
      }
    }
  };

  let partes;
  try {
    const datos = await descargar();
    const claro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: datos.slice(0, 12) }, llave, datos.slice(12));
    partes = JSON.parse(new TextDecoder().decode(claro));
  } catch (e) {
    aviso.textContent =
      e.name === "OperationError"
        ? "El enlace no es correcto. Pide que te lo compartan de nuevo."
        : "No se pudo cargar la presentación. Revisa tu conexión y vuelve a abrir el enlace.";
    return;
  }

  // Espera las tipografías, sin detenerse si no hay acceso a ellas.
  const fuentes = ["300 20px Montserrat", "800 20px Montserrat", "400 20px 'Open Sans'", "400 20px Lato"].map((f) => document.fonts.load(f));
  await Promise.race([Promise.allSettled(fuentes), new Promise((ok) => setTimeout(ok, 2500))]);

  const total = (partes.cuerpo.match(/<section class="slide/g) || []).length;
  let actual = 1;
  addEventListener("diapositiva", (e) => {
    actual = e.detail;
    $("numero").textContent = `${actual} / ${total}`;
    $("atras").disabled = actual === 1;
    $("adelante").disabled = actual === total;
  });

  const estilo = document.createElement("style");
  estilo.textContent = partes.css;
  document.head.append(estilo);
  aviso.remove();
  $("mandos").insertAdjacentHTML("beforebegin", partes.cuerpo);
  const codigo = document.createElement("script");
  codigo.textContent = partes.js;
  document.body.append(codigo);

  // Los botones se ocultan solos para no tapar la presentación.
  const mandos = $("mandos");
  let espera;
  const mostrar = () => {
    mandos.classList.remove("quieto");
    clearTimeout(espera);
    espera = setTimeout(() => mandos.classList.add("quieto"), 3000);
  };
  for (const t of ["pointermove", "pointerdown", "touchstart"]) addEventListener(t, mostrar, { passive: true });
  const boton = (id, accion) => ($(id).onclick = (e) => (accion(), e.currentTarget.blur()));
  boton("atras", () => window.deck.prev());
  boton("adelante", () => window.deck.next());
  boton("completa", () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()));
  $("completa").hidden = !document.fullscreenEnabled;
  // Con el foco en un botón, Enter y espacio lo activan una sola vez.
  mandos.addEventListener("keydown", (e) => ["Enter", " "].includes(e.key) && e.stopPropagation());
  mandos.hidden = false;
  mostrar();

  const medicion = window.medirPresentacion?.(total);
  setInterval(() => medicion?.ver(actual), 1000);
})();
