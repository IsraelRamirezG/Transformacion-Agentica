// Envía eventos de lectura a PostHog. La ubicación aproximada la calcula PostHog a partir de la IP.
// Nunca se envía la dirección completa de la página, porque contiene la clave del documento.
window.medirDocumento = (total) => {
  const { apiKey, host } = window.MEDICION || {};
  if (!apiKey) return null;

  const INACTIVO = 120000; // sin tocar la página durante 2 minutos, deja de contar tiempo
  const MINIMO = 2; // segundos en pantalla para dar una página por vista

  const id = () => ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));
  let visitante;
  try {
    visitante = localStorage.getItem("visitante") || id();
    localStorage.setItem("visitante", visitante);
  } catch {
    visitante = id();
  }

  const ua = navigator.userAgent;
  const iPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const dispositivo = iPad || /Tablet/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua)) ? "Tableta" : /Mobi|iPhone|Android/.test(ua) ? "Celular" : "Computadora";
  const sistema = iPad ? "iPadOS" : /iPhone/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "macOS" : /CrOS/.test(ua) ? "ChromeOS" : /Linux/.test(ua) ? "Linux" : "Otro";
  const navegador = /Edg/.test(ua) ? "Edge" : /OPR|Opera/.test(ua) ? "Opera" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "Otro";
  let origen = "Directo o app de mensajes";
  try {
    if (document.referrer) origen = new URL(document.referrer).hostname;
  } catch {}
  // Enlace personal opcional: …#clave&p=nombre
  const enlace = (new URLSearchParams(location.hash.slice(1).split("&").slice(1).join("&")).get("p") || "General").slice(0, 60);

  const apertura = id();
  const tiempos = Array(total).fill(0); // segundos en pantalla de cada página
  let leidos = 0;
  let ultimoEnviado = 0;
  let actividad = Date.now();

  const enviar = (evento) => {
    ultimoEnviado = leidos;
    const vistas = tiempos.filter((t) => t >= MINIMO).length;
    fetch(host + "/i/v0/e/", {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        event: evento,
        distinct_id: visitante,
        timestamp: new Date().toISOString(),
        properties: {
          $process_person_profile: false,
          documento: "marco-ia-first",
          apertura,
          segundos_leidos: leidos,
          paginas_vistas: vistas,
          paginas_total: total,
          porcentaje: Math.round((vistas / total) * 100),
          tiempo_paginas: tiempos.join(","),
          dispositivo, sistema, navegador, origen, enlace,
          zona_horaria: Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
      }),
    }).catch(() => {});
  };

  for (const e of ["scroll", "pointerdown", "pointermove", "keydown", "touchmove"]) addEventListener(e, () => (actividad = Date.now()), { passive: true });
  const cierre = () => leidos !== ultimoEnviado && enviar("pdf_avance");
  document.addEventListener("visibilitychange", () => (document.hidden ? cierre() : (actividad = Date.now())));
  addEventListener("pagehide", cierre);

  enviar("pdf_inicio");
  return {
    // Se llama una vez por segundo con la página que está en pantalla.
    leer(pagina) {
      if (document.hidden || Date.now() - actividad > INACTIVO) return;
      tiempos[pagina - 1]++;
      leidos++;
      if (leidos - ultimoEnviado >= 30) enviar("pdf_avance");
    },
  };
};
