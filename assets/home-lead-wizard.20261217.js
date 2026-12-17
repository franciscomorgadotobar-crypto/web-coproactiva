// Recorrido del formulario del Home. Conserva los campos que recibe el CRM.
document.addEventListener('DOMContentLoaded', function () {
  'use strict';
  var form = document.getElementById('conForm');
  if (!form) return;
  function el(id) { return document.getElementById(id); }
  var flows = {
    a: { label: 'Cambio de administración', service: 'Administración de comunidades', details: true, relations: ['Vecino/a', 'Miembro del comité', 'Otro'], title: 'Cuéntanos sobre la comunidad', condoLabel: 'Nombre de la comunidad', placeholder: 'Nombre del condominio o edificio' },
    b: { label: 'Auditoría', service: 'Auditoría y asesoría', details: false, relations: [] },
    c: { label: 'Primera administración', service: 'Primera administración', details: true, relations: ['Inmobiliaria', 'Constructora', 'Comité', 'Otro'], title: 'Cuéntanos sobre el proyecto', condoLabel: 'Nombre del proyecto o futura comunidad', placeholder: 'Ej: Edificio Vista Andina' }
  };
  var steps = { service: el('lwStepService'), detalle: el('lwStepDetalle'), contacto: el('lwStepContacto') };
  var panels = el('lwPanels'), bar = el('lwBar'), stepLabel = el('lwStepLabel');
  var fSvc = el('f-svc'), fCondo = el('f-condo'), fDir = el('f-dir'), fUni = el('f-uni'), fMsg = el('f-msg');
  var fNom = el('f-nom'), fCargo = el('f-cargo'), fTel = el('f-tel'), fMail = el('f-mail'), privacy = el('f-privacy');
  var fOther = el('f-cargo-otro'), relationOptions = el('lwRelationOptions');
  var commentDetails = el('f-obs-detalle'), commentContact = el('f-obs-contacto');
  var next = el('lwContinuar'), submit = el('fSubmit'), success = el('fOk'), error = el('fErr'), restart = el('lwNewRequest');
  var currentFlow = null, currentStep = 'service', communityName = '';
  var relations = { a: { value: '', other: '' }, c: { value: '', other: '' } };

  function emailValid(value) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim()); }
  function phoneValid(value) {
    var n = value.replace(/[\s\-()]/g, '');
    if (n.indexOf('+56') === 0) n = n.slice(3);
    else if (n.indexOf('56') === 0 && n.length >= 11) n = n.slice(2);
    return /^\d{9}$/.test(n) && /[2-79]/.test(n[0]);
  }
  function updateRelation() {
    var state = relations[currentFlow];
    fCargo.value = state ? state.value + (state.value === 'Otro' && state.other.trim() ? ': ' + state.other.trim() : '') : '';
    el('lwRelationOtherGroup').hidden = !state || state.value !== 'Otro';
  }
  function composeMessage() {
    var lines = [];
    if (currentFlow && flows[currentFlow].details) {
      if (fDir.value.trim()) lines.push('Dirección: ' + fDir.value.trim());
      if (fUni.value.trim()) lines.push('Cantidad de unidades: ' + fUni.value.trim());
      if (fCargo.value.trim()) lines.push('Relación con la comunidad: ' + fCargo.value.trim());
    }
    var comment = commentDetails.value.trim();
    if (comment) lines.push('Observación: ' + comment);
    fMsg.value = lines.join('\n');
  }
  function validateDetails() {
    var missing = [];
    if (!fCondo.value.trim()) missing.push('nombre de la comunidad');
    if (!fDir.value.trim()) missing.push('dirección');
    if (!/^[1-9]\d*$/.test(fUni.value.trim())) missing.push('cantidad de unidades mayor que cero');
    next.disabled = missing.length > 0;
    el('lwDetalleHint').textContent = missing.length ? 'Falta completar: ' + missing.join(', ') + '.' : '';
    return missing.length === 0;
  }
  function validateContact() {
    var missing = [];
    if (!fNom.value.trim()) missing.push('nombre');
    if (currentFlow && flows[currentFlow].details && !fCargo.value) missing.push('relación con la comunidad');
    if (!phoneValid(fTel.value)) missing.push('teléfono chileno válido');
    if (!emailValid(fMail.value)) missing.push('correo electrónico válido');
    if (!privacy.checked) missing.push('autorización de privacidad');
    submit.disabled = missing.length > 0 || form.dataset.leadSending === 'true' || form.dataset.leadComplete === 'true';
    el('lwContactoHint').textContent = missing.length ? 'Para enviar, completa: ' + missing.join(', ') + '.' : '';
    return missing.length === 0;
  }
  function goTo(key) {
    Object.keys(steps).forEach(function (name) { steps[name].hidden = name !== key; });
    currentStep = key;
    var total = currentFlow && !flows[currentFlow].details ? 2 : 3;
    var number = key === 'service' ? 1 : key === 'detalle' ? 2 : total;
    bar.style.width = currentFlow ? Math.round(number / total * 100) + '%' : '0%';
    stepLabel.textContent = 'Paso ' + number + ' de ' + total;
    var heading = steps[key].querySelector('.lw-q');
    heading.setAttribute('tabindex', '-1');
    heading.focus();
  }
  function renderRelations() {
    relationOptions.replaceChildren();
    var state = relations[currentFlow];
    if (!state) { updateRelation(); return; }
    fOther.value = state.other;
    flows[currentFlow].relations.forEach(function (value, index) {
      var label = document.createElement('label');
      label.className = 'lw-option';
      var radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'community_relation';
      radio.value = value;
      radio.id = 'lw-relation-' + index;
      radio.checked = state.value === value;
      radio.required = true;
      var text = document.createElement('span');
      text.textContent = value;
      radio.addEventListener('change', function () {
        state.value = value;
        updateRelation(); composeMessage(); validateContact();
      });
      label.append(radio, text);
      relationOptions.append(label);
    });
    updateRelation();
  }
  function selectFlow(key, card) {
    if (currentFlow && flows[currentFlow].details) communityName = fCondo.value;
    currentFlow = key;
    var cfg = flows[key];
    form.querySelectorAll('.lw-card').forEach(function (button) {
      button.classList.toggle('is-selected', button === card);
      button.setAttribute('aria-pressed', button === card ? 'true' : 'false');
    });
    fSvc.value = cfg.service;
    fCondo.value = cfg.details ? communityName : 'No aplica (Auditoría)';
    el('lwCargoGroup').hidden = !cfg.details;
    el('lwObsContactoGroup').hidden = cfg.details;
    if (cfg.details) {
      el('lwCondoLabel').textContent = cfg.condoLabel;
      el('lwDetalleTitulo').textContent = cfg.title;
      fCondo.placeholder = cfg.placeholder;
    }
    renderRelations(); composeMessage(); validateDetails(); validateContact();
    goTo(cfg.details ? 'detalle' : 'contacto');
  }
  form.querySelectorAll('.lw-card').forEach(function (card) {
    card.addEventListener('click', function () { selectFlow(card.dataset.flow, card); });
  });
  [fCondo, fDir, fUni].forEach(function (input) {
    input.addEventListener('input', function () {
      if (currentFlow && flows[currentFlow].details) communityName = fCondo.value;
      composeMessage(); validateDetails();
    });
  });
  [[commentDetails, commentContact], [commentContact, commentDetails]].forEach(function (pair) {
    pair[0].addEventListener('input', function () { pair[1].value = pair[0].value; composeMessage(); });
  });
  fOther.addEventListener('input', function () {
    if (relations[currentFlow]) relations[currentFlow].other = fOther.value;
    updateRelation(); composeMessage();
  });
  [fNom, fTel, fMail].forEach(function (input) {
    input.addEventListener('input', validateContact);
    input.addEventListener('change', validateContact);
  });
  privacy.addEventListener('change', validateContact);
  next.addEventListener('click', function () { if (validateDetails()) goTo('contacto'); });
  el('lwBackDetalle').addEventListener('click', function () { goTo('service'); });
  el('lwBackContacto').addEventListener('click', function () { goTo(currentFlow && flows[currentFlow].details ? 'detalle' : 'service'); });
  form.addEventListener('keydown', function (event) {
    if (event.key !== 'Enter' || event.target.tagName.toLowerCase() !== 'input' || /^(radio|checkbox)$/.test(event.target.type)) return;
    if (currentStep !== 'contacto') {
      event.preventDefault();
      if (currentStep === 'detalle' && validateDetails()) goTo('contacto');
    }
  });
  form.addEventListener('submit', function (event) {
    var valid = currentFlow && currentStep === 'contacto' && validateContact();
    if (valid && flows[currentFlow].details) valid = validateDetails();
    if (!valid || form.dataset.leadComplete === 'true' || form.dataset.leadSending === 'true') {
      event.preventDefault(); event.stopImmediatePropagation(); return;
    }
    composeMessage();
  }, true);
  form.addEventListener('coproactiva:lead-success', function (event) {
    form.dataset.leadComplete = 'true';
    panels.hidden = true;
    var firstName = (event.detail.nombre || '').trim().split(/\s+/)[0];
    success.textContent = (firstName ? 'Gracias, ' + firstName + '. ' : 'Gracias. ') + 'Recibimos tu solicitud sobre ' + flows[currentFlow].label.toLowerCase() + '. Nos comunicaremos contigo para continuar la conversación.';
    stepLabel.textContent = 'Solicitud enviada';
    bar.style.width = '100%';
    restart.hidden = false;
    submit.disabled = true;
    error.style.display = 'none';
    success.setAttribute('tabindex', '-1');
    success.focus();
  });
  form.addEventListener('coproactiva:lead-settled', validateContact);
  restart.addEventListener('click', function () {
    form.reset();
    delete form.dataset.leadComplete;
    currentFlow = null; communityName = '';
    relations = { a: { value: '', other: '' }, c: { value: '', other: '' } };
    form.querySelectorAll('.lw-card').forEach(function (card) { card.classList.remove('is-selected'); card.setAttribute('aria-pressed', 'false'); });
    form.querySelectorAll('details').forEach(function (details) { details.open = false; });
    success.style.display = 'none'; error.style.display = 'none';
    restart.hidden = true; panels.hidden = false;
    fSvc.value = ''; fMsg.value = ''; fCargo.value = '';
    validateDetails(); validateContact(); goTo('service');
  });
  validateDetails(); validateContact();
  var waFab = document.querySelector('.wa-fab');
  if (waFab && 'IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) { waFab.classList.toggle('lw-hide', window.innerWidth <= 900 && entry.isIntersecting); });
    }, { threshold: 0.01 });
    observer.observe(document.querySelector('#contacto .con-form'));
    window.addEventListener('resize', function () { if (window.innerWidth > 900) waFab.classList.remove('lw-hide'); });
  }
});
