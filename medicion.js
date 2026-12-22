// Envía eventos de reproducción a PostHog. La ubicación aproximada la calcula PostHog a partir de la IP.
// Nunca se envía la dirección completa de la página, porque contiene la clave del video.
window.medirVideo = (video, total) => {
  const { apiKey, host } = window.MEDICION || {};
  if (!apiKey) return;
  document.getElementById("nota").hidden = false;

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

  let sesion = null;
  let visto = 0; // segundos realmente reproducidos
  let maximo = 0; // mayor porcentaje alcanzado reproduciendo
  let anterior = null;
  let ultimoEnviado = -1;

  const enviar = (evento) => {
    ultimoEnviado = Math.round(visto);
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
          reproduccion: sesion,
          segundos_vistos: Math.round(visto),
          porcentaje: Math.round(maximo),
          dispositivo, sistema, navegador, origen, enlace,
          zona_horaria: Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
      }),
    }).catch(() => {});
  };

  video.addEventListener("playing", () => {
    anterior = video.currentTime;
    if (sesion) return;
    sesion = id();
    visto = maximo = 0;
    enviar("video_inicio");
  });
  video.addEventListener("seeking", () => (anterior = null));
  video.addEventListener("seeked", () => (anterior = video.currentTime));
  video.addEventListener("timeupdate", () => {
    if (!sesion) return;
    const t = video.currentTime;
    if (anterior !== null && t > anterior && t - anterior < 3) {
      visto += t - anterior;
      maximo = Math.max(maximo, Math.min(100, (t / total) * 100));
    }
    anterior = video.seeking ? null : t;
    if (visto - ultimoEnviado >= 30) enviar("video_avance");
  });
  const cierre = () => {
    if (sesion && Math.round(visto) !== ultimoEnviado) enviar("video_avance");
  };
  video.addEventListener("pause", () => !video.ended && cierre());
  document.addEventListener("visibilitychange", () => document.hidden && cierre());
  addEventListener("pagehide", cierre);
  video.addEventListener("ended", () => {
    if (!sesion) return;
    maximo = 100;
    enviar("video_fin");
    sesion = null; // volver a darle play cuenta como otra reproducción
  });
};
