(function () {
  'use strict';

  const DEFAULT_ENDPOINT = 'https://vnjqzpbtcccpnxngoqfx.supabase.co/functions/v1/contacto-web-crm';

  function emailValido(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
  }

  function telefonoValido(value) {
    let normalized = value.replace(/[\s\-()]/g, '');
    if (normalized.startsWith('+56')) normalized = normalized.slice(3);
    else if (normalized.startsWith('56') && normalized.length >= 11) normalized = normalized.slice(2);
    if (!/^\d{9}$/.test(normalized)) return false;
    const prefix = Number.parseInt(normalized[0], 10);
    return prefix === 2 || (prefix >= 3 && prefix <= 7) || prefix === 9;
  }

  function value(form, name) {
    const field = form.elements.namedItem(name);
    return field && typeof field.value === 'string' ? field.value.trim() : '';
  }

  function showMessage(form, message, isError) {
    const ok = form.querySelector('[data-form-success]') || document.getElementById('fOk');
    const error = form.querySelector('[data-form-error]') || document.getElementById('fErr');
    if (ok) ok.style.display = 'none';
    if (error) error.style.display = 'none';
    const target = isError ? (error || ok) : (ok || error);
    if (!target) return;
    target.textContent = message;
    target.style.display = 'block';
    target.setAttribute('role', isError ? 'alert' : 'status');
    target.setAttribute('aria-live', isError ? 'assertive' : 'polite');
  }

  function focusField(form, name) {
    const field = form.elements.namedItem(name);
    if (field && typeof field.focus === 'function') field.focus();
  }

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('form[data-lead-form]').forEach(function (form) {
      let sending = false;
      form.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (sending || form.dataset.leadComplete === 'true') return;

        const nombre = value(form, 'nombre');
        const telefono = value(form, 'telefono');
        const email = value(form, 'email');
        const condominio = value(form, 'condominio');
        const servicio = value(form, 'servicio');
        const mensaje = value(form, 'mensaje');
        const website = value(form, 'website');
        const privacy = form.elements.namedItem('privacy');
        const submit = form.querySelector('[type="submit"]');

        if (!nombre) {
          showMessage(form, 'Por favor ingresa tu nombre.', true);
          focusField(form, 'nombre');
          return;
        }
        if (!condominio) {
          showMessage(form, 'Por favor ingresa el nombre o la dirección del condominio.', true);
          focusField(form, 'condominio');
          return;
        }
        if (!email || !emailValido(email)) {
          showMessage(form, 'Ingresa un correo electrónico válido.', true);
          focusField(form, 'email');
          return;
        }
        if (!telefono || !telefonoValido(telefono)) {
          showMessage(form, 'Ingresa un teléfono chileno válido, por ejemplo +56 9 1234 5678.', true);
          focusField(form, 'telefono');
          return;
        }
        if (privacy && !privacy.checked) {
          showMessage(form, 'Debes leer y aceptar la política de privacidad para enviar tus datos.', true);
          privacy.focus();
          return;
        }

        const params = new URLSearchParams(window.location.search);
        const payload = {
          nombre: nombre,
          telefono: telefono,
          email: email,
          condominio: condominio,
          servicio: servicio,
          mensaje: mensaje,
          website: website,
          privacy: Boolean(privacy?.checked),
          form_id: form.dataset.formId || form.id || 'contact_form',
          utm_source: params.get('utm_source') || '',
          utm_medium: params.get('utm_medium') || '',
          utm_campaign: params.get('utm_campaign') || ''
        };

        sending = true;
        form.dataset.leadSending = 'true';
        if (submit) {
          submit.disabled = true;
          submit.dataset.originalText = submit.textContent;
          submit.textContent = 'Enviando…';
        }

        try {
          const response = await fetch(form.dataset.endpoint || DEFAULT_ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          const result = await response.json().catch(function () { return {}; });
          if (!response.ok || !result.ok) {
            const detail = Array.isArray(result.errores)
              ? result.errores.join(' · ')
              : (result.error || 'No pudimos enviar el mensaje.');
            throw new Error(detail);
          }

          showMessage(form, 'Recibimos tu mensaje. Una persona de Coproactiva te contactará en horario hábil.', false);
          try {
            if (typeof window.coproactivaTrackLead === 'function') {
              window.coproactivaTrackLead({
                form_id: form.dataset.formId || form.id || 'contact_form',
                lead_method: 'form',
                service_interest: servicio || 'sin_especificar'
              });
            }
          } catch (trackingError) {
            console.warn('No se pudo registrar la medición del contacto.', trackingError);
          }
          form.reset();
          form.dispatchEvent(new CustomEvent('coproactiva:lead-success', { detail: { nombre: nombre, servicio: servicio } }));
        } catch (error) {
          showMessage(
            form,
            (error && error.message) || 'No pudimos enviar el mensaje. Intenta nuevamente o escríbenos por WhatsApp.',
            true
          );
        } finally {
          sending = false;
          delete form.dataset.leadSending;
          if (submit) {
            submit.disabled = form.dataset.leadComplete === 'true';
            submit.textContent = submit.dataset.originalText || 'Enviar mensaje';
          }
          form.dispatchEvent(new CustomEvent('coproactiva:lead-settled'));
        }
      });
    });
  });
})();

