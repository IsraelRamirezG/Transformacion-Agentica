// Reproduce el video a partir de fragmentos cifrados (AES-GCM).
// La clave viaja en el enlace, después de "#", y el navegador nunca la envía al servidor.
(async () => {
  const video = document.getElementById("video");
  const aviso = document.getElementById("aviso");
  const ADELANTO = 45; // segundos que se cargan por delante del punto actual

  const mostrarAviso = (texto) => {
    aviso.textContent = texto;
    aviso.hidden = false;
    video.hidden = true;
  };

  video.addEventListener("contextmenu", (e) => e.preventDefault());
  addEventListener("hashchange", () => location.reload());

  const clave = location.hash.slice(1).split("&")[0];
  let llave;
  try {
    const bytes = Uint8Array.from(atob(clave.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    if (bytes.length !== 16) throw new Error("clave");
    llave = await crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["decrypt"]);
  } catch {
    mostrarAviso("El enlace está incompleto. Ábrelo de nuevo tal como te lo compartieron, sin cortar el final.");
    return;
  }

  const descargar = async (nombre) => {
    for (let intento = 0; ; intento++) {
      try {
        const r = await fetch("v/" + nombre);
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
  const fragmento = (i) => abrir(String(i).padStart(3, "0") + ".bin");

  let inicial, indice;
  try {
    [indice, inicial] = await Promise.all([fetch("v/index.json").then((r) => r.json()), abrir("init.bin")]);
  } catch (e) {
    mostrarAviso(
      e.name === "OperationError"
        ? "El enlace no es correcto. Pide que te lo compartan de nuevo."
        : "No se pudo cargar el video. Revisa tu conexión y vuelve a abrir el enlace."
    );
    return;
  }

  abrir("poster.bin")
    .then((b) => (video.poster = URL.createObjectURL(new Blob([b], { type: "image/jpeg" }))))
    .catch(() => {});

  const total = indice.durations.reduce((a, b) => a + b, 0);
  const inicios = [];
  indice.durations.reduce((t, d) => (inicios.push(t), t + d), 0);

  const Fuente = window.ManagedMediaSource || window.MediaSource;
  if (Fuente && Fuente.isTypeSupported(indice.type)) {
    porFragmentos();
  } else {
    completo();
  }

  // Dispositivos sin MediaSource (iPhone anterior a iOS 17.1): se arma en memoria antes de reproducir.
  async function completo() {
    try {
      const partes = [inicial];
      for (let i = 0; i < inicios.length; i++) {
        partes.push(await fragmento(i));
        aviso.textContent = `Cargando el video… ${Math.round(((i + 1) / inicios.length) * 100)} %`;
      }
      video.src = URL.createObjectURL(new Blob(partes, { type: "video/mp4" }));
      listo();
    } catch {
      mostrarAviso("No se pudo cargar el video. Revisa tu conexión y vuelve a abrir el enlace.");
    }
  }

  function porFragmentos() {
    const fuente = new Fuente();
    video.disableRemotePlayback = true;
    video.src = URL.createObjectURL(fuente);
    fuente.addEventListener("sourceopen", () => cargar(fuente), { once: true });
    listo();
  }

  async function cargar(fuente) {
    URL.revokeObjectURL(video.src);
    const buffer = fuente.addSourceBuffer(indice.type);
    const operar = (accion) =>
      new Promise((ok, mal) => {
        const fin = () => (buffer.removeEventListener("error", error), ok());
        const error = () => (buffer.removeEventListener("updateend", fin), mal(new Error("buffer")));
        buffer.addEventListener("updateend", fin, { once: true });
        buffer.addEventListener("error", error, { once: true });
        accion();
      });
    const enBuffer = (t) => {
      for (let i = 0; i < buffer.buffered.length; i++)
        if (buffer.buffered.start(i) <= t && t < buffer.buffered.end(i)) return true;
      return false;
    };
    // Primer fragmento que falta entre el punto actual y el adelanto.
    const faltante = () => {
      const t = video.currentTime;
      return inicios.findIndex((ini, i) => {
        const medio = ini + indice.durations[i] / 2;
        const fin = ini + indice.durations[i];
        return fin > t && ini < t + ADELANTO && !(enBuffer(Math.max(medio, Math.min(t, fin - 0.2))) && enBuffer(Math.max(ini + 0.2, Math.min(t, fin - 0.2))));
      });
    };

    try {
      await operar(() => buffer.appendBuffer(inicial));
      fuente.duration = total;
      let ocupado = false;
      let terminado = false;
      const avanzar = async () => {
        if (ocupado) return;
        ocupado = true;
        try {
          let i;
          while ((i = faltante()) >= 0) {
            const datos = await fragmento(i);
            try {
              await operar(() => buffer.appendBuffer(datos));
            } catch (e) {
              if (e.name !== "QuotaExceededError") throw e;
              // Memoria llena: se libera lo ya visto y se reintenta en el siguiente avance.
              const limite = video.currentTime - 10;
              if (limite > 0) await operar(() => buffer.remove(0, limite));
              break;
            }
            if (i === inicios.length - 1) terminado = true;
          }
          if (terminado && fuente.readyState === "open" && video.currentTime + ADELANTO >= total) {
            terminado = false;
            fuente.endOfStream();
          }
        } catch {
          if (video.readyState < 3) mostrarAviso("Se perdió la conexión. Vuelve a abrir el enlace para continuar.");
        } finally {
          ocupado = false;
        }
      };
      for (const e of ["timeupdate", "seeking", "waiting", "play"]) video.addEventListener(e, avanzar);
      avanzar();
    } catch {
      mostrarAviso("Este navegador no pudo reproducir el video. Prueba con Chrome, Edge o Safari actualizados.");
    }
  }

  function listo() {
    aviso.hidden = true;
    video.hidden = false;
    window.medirVideo?.(video, total);
  }
})();
