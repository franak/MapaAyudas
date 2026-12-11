/* Formulario del recurso descargable (/guia-comunidades/).
 * Envía el alta a POST /excel/lead-magnet; el servidor manda por email el enlace de descarga.
 * Analítica: solo se registra el evento (sin email ni nombre) y solo con consentimiento de cookies.
 */
(function () {
  'use strict';

  var form = document.getElementById('lead-form');
  if (!form) return;
  var msg = document.getElementById('lm-msg');
  var btn = document.getElementById('lm-submit');

  if (/[?&]enlace=invalido/.test(location.search)) {
    var aviso = document.getElementById('aviso-enlace');
    if (aviso) aviso.hidden = false;
  }

  function mostrar(texto, ok) {
    msg.textContent = texto;
    msg.className = 'form-msg ' + (ok ? 'ok' : 'error');
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = form.elements;
    var email = (f.email.value || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return mostrar('Escribe un correo electrónico válido.', false);
    if (!f.aceptaRGPD.checked) return mostrar('Debes aceptar la Política de Privacidad para recibir la guía.', false);

    btn.disabled = true;
    mostrar('Enviando…', true);

    fetch('/excel/lead-magnet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email,
        nombre: f.nombre.value,
        recurso: f.recurso.value,
        aceptaRGPD: f.aceptaRGPD.checked,
        marketing: f.marketing.checked,
        origen: origen,
        web: f.web.value
      })
    })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (data) { return { ok: r.ok, data: data }; });
      })
      .then(function (res) {
        if (!res.ok) throw new Error(res.data.error || 'No hemos podido enviar la guía. Inténtalo de nuevo.');
        mostrar(res.data.message || 'Te hemos enviado la guía por email.', true);
        if (window.isamartAnalytics) {
          window.isamartAnalytics.track('generate_lead', {
            form_id: 'lead_magnet',
            recurso: f.recurso.value,
            origen: origen || 'directo',
            suscripcion: f.marketing.checked
          });
        }
        form.reset();
      })
      .catch(function (err) { mostrar(err.message, false); })
      .then(function () { btn.disabled = false; });
  });
})();
