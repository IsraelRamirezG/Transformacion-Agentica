// Envía eventos de reproducción a PostHog. La ubicación aproximada la calcula PostHog a partir de la IP.
// Nunca se envía la dirección completa de la página, porque contiene la clave de la presentación.
window.medirPresentacion = (total) => {
  const { apiKey, host } = window.MEDICION || {};
  if (!apiKey) return null;

  const INACTIVO = 300000; // sin tocar la página durante 5 minutos, deja de contar tiempo
  const MINIMO = 2; // segundos en pantalla para dar una diapositiva por vista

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

  const reproduccion = id();
  const tiempos = Array(total).fill(0); // segundos en pantalla de cada diapositiva
  let vistos = 0;
  let ultimoEnviado = 0;
  let actividad = Date.now();

  const enviar = (evento) => {
    ultimoEnviado = vistos;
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
          documento: "presentacion-ia-first-v2",
          reproduccion,
          segundos_vistos: vistos,
          diapositivas_vistas: vistas,
          diapositivas_total: total,
          porcentaje: Math.round((vistas / total) * 100),
          tiempo_diapositivas: tiempos.join(","),
          dispositivo, sistema, navegador, origen, enlace,
          idioma: navigator.language,
          zona_horaria: Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
      }),
    }).catch(() => {});
  };

  for (const e of ["pointerdown", "pointermove", "keydown", "touchmove", "wheel"]) addEventListener(e, () => (actividad = Date.now()), { passive: true });
  const cierre = () => vistos !== ultimoEnviado && enviar("presentacion_avance");
  document.addEventListener("visibilitychange", () => (document.hidden ? cierre() : (actividad = Date.now())));
  addEventListener("pagehide", cierre);

  enviar("presentacion_inicio");
  return {
    // Se llama una vez por segundo con la diapositiva que está en pantalla.
    ver(n) {
      if (document.hidden || Date.now() - actividad > INACTIVO) return;
      tiempos[n - 1]++;
      vistos++;
      if (vistos - ultimoEnviado >= 30) enviar("presentacion_avance");
    },
  };
};
