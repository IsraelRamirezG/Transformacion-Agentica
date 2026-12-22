// Medición de reproducciones. Con apiKey vacío no se envía ningún dato.
// apiKey es la clave pública de proyecto de PostHog (empieza con "phc_"): solo permite enviar eventos, no leerlos.
window.MEDICION = {
  apiKey: "",
  host: "https://us.i.posthog.com",
};
