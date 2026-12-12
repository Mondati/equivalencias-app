import { destinationPlans, originPlans } from './data.js';

export function showDestination(destination) {
  document.querySelector('[data-destination-program]').textContent = destination.program;
  document.querySelector('[data-destination-institution]').textContent = destination.institution;
  document.querySelector('[data-destination-plan]').textContent = destination.label;
}

function setOptions(select, options) {
  select.replaceChildren(...options.map(([value, label]) => new Option(label, value)));
}

export function setupOriginFields(form, onChange) {
  const { institution, program, plan } = form.elements;
  const initial = originPlans.find(({ id }) => id === new URLSearchParams(location.search).get('plan'));

  function updatePlans(selectedId) {
    const available = originPlans.filter((entry) => (
      entry.institution === institution.value && entry.program === program.value
    ));
    setOptions(plan, available.map(({ id, label }) => [id, label]));
    if (selectedId) plan.value = selectedId;
  }

  function updatePrograms(selectedProgram) {
    const matching = originPlans.filter((entry) => entry.institution === institution.value);
    const programs = [...new Set(matching.map((entry) => entry.program))];
    setOptions(program, programs.map((name) => [name, name]));
    if (selectedProgram) program.value = selectedProgram;
  }

  const institutions = [...new Set(originPlans.map((entry) => entry.institution))];
  setOptions(institution, institutions.map((name) => [name, name]));
  if (initial) institution.value = initial.institution;
  updatePrograms(initial?.program);
  updatePlans(initial?.id);

  institution.addEventListener('change', () => {
    updatePrograms();
    updatePlans();
    onChange();
  });
  program.addEventListener('change', () => {
    updatePlans();
    onChange();
  });
  plan.addEventListener('change', onChange);

  return () => originPlans.find(({ id }) => id === plan.value);
}

export function publicDestinationId(id) {
  return id.replace(/^maza-/, '');
}

export function setupDestinationField(form, onChange) {
  const { destination } = form.elements;
  setOptions(destination, destinationPlans.map(({ id, program }) => [id, program]));
  const requested = new URLSearchParams(location.search).get('destino');
  const initial = destinationPlans.find(({ id }) => id === requested || publicDestinationId(id) === requested);
  if (initial) destination.value = initial.id;

  const getDestination = () => destinationPlans.find(({ id }) => id === destination.value);
  destination.addEventListener('change', () => {
    showDestination(getDestination());
    onChange();
  });
  showDestination(getDestination());
  return getDestination;
}

export function keepSelectionInUrl(planId, destinationId) {
  const url = new URL(location.href);
  url.searchParams.set('plan', planId);
  url.searchParams.set('destino', publicDestinationId(destinationId));
  history.replaceState(null, '', url);
}

function fillSubjects(list, ids, catalog) {
  const items = ids.map((id) => {
    const item = document.createElement('li');
    item.textContent = catalog[id];
    return item;
  });
  list.replaceChildren(...items);
}

export function renderEquivalences(container, records, origin, destination, onEdit) {
  const template = document.querySelector('#equivalence-template');

  function renderRecord(record) {
    const card = template.content.firstElementChild.cloneNode(true);
    card.dataset.extra = String(record.extracurricular);
    card.setAttribute('aria-label', record.recognized.map((id) => destination.subjects[id]).join(', '));
    fillSubjects(card.querySelector('[data-required]'), record.required, origin.subjects);
    fillSubjects(card.querySelector('[data-recognized]'), record.recognized, destination.subjects);
    const joint = card.querySelector('[data-joint]');
    if (joint) joint.hidden = record.required.length < 2;
    const condition = card.querySelector('[data-condition]');
    condition.hidden = !record.complement;
    condition.querySelector('p').textContent = record.complement;
    if (onEdit) {
      const button = card.querySelector('[data-edit]');
      button.setAttribute('aria-label', `Editar equivalencia de ${record.required.map((id) => origin.subjects[id]).join(' y ')}`);
      button.addEventListener('click', () => onEdit(record));
    }
    return card;
  }

  const content = records.filter((record) => !record.extracurricular).map(renderRecord);
  const extracurricular = records.filter((record) => record.extracurricular);
  if (extracurricular.length) {
    const heading = document.createElement('h3');
    heading.className = 'group-heading';
    heading.textContent = 'Asignaturas extracurriculares';
    content.push(heading, ...extracurricular.map(renderRecord));
  }
  container.replaceChildren(...content);
}

export function setMessage(element, message, isError = false) {
  element.textContent = message;
  element.hidden = !message;
  element.classList.toggle('message-error', isError);
}
