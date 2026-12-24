// Muestra el documento a partir de páginas cifradas (AES-GCM).
// La clave viaja en el enlace, después de "#", y el navegador nunca la envía al servidor.
(async () => {
  const documento = document.getElementById("documento");
  const aviso = document.getElementById("aviso");
  const seccion = document.getElementById("seccion");
  const numero = document.getElementById("numero");

  documento.addEventListener("contextmenu", (e) => e.preventDefault());
  documento.addEventListener("dragstart", (e) => e.preventDefault());
  addEventListener("hashchange", () => location.reload());

  const clave = location.hash.slice(1).split("&")[0];
  let llave;
  try {
    const bytes = Uint8Array.from(atob(clave.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    if (bytes.length !== 16) throw new Error("clave");
    llave = await crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["decrypt"]);
  } catch {
    aviso.textContent = "El enlace está incompleto. Ábrelo de nuevo tal como te lo compartieron, sin cortar el final.";
    return;
  }

  const descargar = async (nombre) => {
    for (let intento = 0; ; intento++) {
      try {
        const r = await fetch("p/" + nombre);
        if (!r.ok) throw new Error("HTTP " + r.status);
        return await r.arrayBuffer();
      } catch (e) {
        if (intento >= 4) throw e;
        await new Promise((ok) => setTimeout(ok, 500 * 2 ** intento));
      }
    }
  };
  const abrir = async (nombre) => {
    const datos = await descargar(nombre);
    return crypto.subtle.decrypt({ name: "AES-GCM", iv: datos.slice(0, 12) }, llave, datos.slice(12));
  };

  let indice;
  try {
    indice = JSON.parse(new TextDecoder().decode(await abrir("indice.bin")));
  } catch (e) {
    aviso.textContent =
      e.name === "OperationError"
        ? "El enlace no es correcto. Pide que te lo compartan de nuevo."
        : "No se pudo cargar el documento. Revisa tu conexión y vuelve a abrir el enlace.";
    return;
  }

  const total = indice.paginas.length;
  const irA = (n) => hojas[n - 1].scrollIntoView();

  const hojas = indice.paginas.map((pagina, i) => {
    const hoja = document.createElement("section");
    hoja.className = "hoja";
    hoja.style.aspectRatio = indice.proporcion.join("/");
    hoja.setAttribute("aria-label", `Página ${i + 1} de ${total}`);
    for (const { caja, url, pagina: destino } of pagina.enlaces) {
      const e = document.createElement(url ? "a" : "button");
      e.className = "enlace";
      [e.style.left, e.style.top, e.style.width, e.style.height] = caja.map((v) => v + "%");
      if (url) {
        e.href = url;
        e.target = "_blank";
        e.rel = "noopener noreferrer";
        e.setAttribute("aria-label", "Abrir fuente: " + url);
      } else {
        e.type = "button";
        e.setAttribute("aria-label", "Ir a la página " + destino);
        e.onclick = () => irA(destino);
      }
      hoja.append(e);
    }
    return hoja;
  });

  const pedidas = new Set();
  let medicion = null;
  const cargar = async (i) => {
    if (i >= total || pedidas.has(i)) return;
    pedidas.add(i);
    const hoja = hojas[i];
    const espera = document.createElement("p");
    espera.textContent = "Cargando la página…";
    hoja.append(espera);
    try {
      const img = new Image();
      img.alt = indice.paginas[i].texto;
      img.draggable = false;
      img.src = URL.createObjectURL(new Blob([await abrir(String(i + 1).padStart(2, "0") + ".bin")], { type: "image/webp" }));
      await img.decode();
      espera.remove();
      hoja.prepend(img);
      // Cuenta como apertura cuando la primera página ya se puede leer.
      medicion ||= window.medirDocumento?.(total);
    } catch {
      const otra = document.createElement("button");
      otra.type = "button";
      otra.textContent = "Reintentar";
      otra.onclick = () => {
        espera.remove();
        pedidas.delete(i);
        cargar(i);
      };
      espera.textContent = "No se pudo cargar esta página.";
      espera.append(otra);
    }
  };

  for (const [titulo, pagina] of [["Portada", 1], ["Contenido", 2], ...indice.secciones]) seccion.add(new Option(titulo, pagina));
  seccion.onchange = () => irA(+seccion.value);

  // La página actual es la que cruza el centro de la ventana.
  let actual = 0;
  const ubicar = () => {
    const centro = innerHeight / 2;
    let n = hojas.findIndex((h) => h.getBoundingClientRect().bottom >= centro) + 1;
    if (!n) n = total;
    if (n === actual) return;
    actual = n;
    numero.textContent = `${n} / ${total}`;
    // Varias secciones pueden empezar en la misma página: se conserva la elegida.
    const inicio = Math.max(...[...seccion.options].map((o) => +o.value).filter((v) => v <= n));
    if (+seccion.value !== inicio) seccion.value = inicio;
  };

  aviso.remove();
  documento.append(...hojas);
  document.querySelector("header").hidden = false;
  const cercanas = new IntersectionObserver(
    (entradas) => entradas.forEach((e) => e.isIntersecting && cargar(hojas.indexOf(e.target))),
    { rootMargin: "150% 0px" }
  );
  hojas.forEach((h) => cercanas.observe(h));
  addEventListener("scroll", ubicar, { passive: true });
  addEventListener("resize", ubicar);
  ubicar();
  setInterval(() => hojas[actual - 1].querySelector("img") && medicion?.leer(actual), 1000);
})();
