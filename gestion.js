import { equivalencesFor, saveEquivalence, storageKey } from './storage.js';
import {
  keepSelectionInUrl, publicDestinationId, renderEquivalences, setMessage, setupDestinationField, setupOriginFields,
} from './ui.js';

const originForm = document.querySelector('#origin-form');
const editor = document.querySelector('#editor');
const editorTitle = document.querySelector('#editor-title');
const editorForm = document.querySelector('#equivalence-form');
const editorMessage = document.querySelector('#editor-message');
const recordsOrigin = document.querySelector('#records-origin');
const recordsList = document.querySelector('#records-list');
const recordsMessage = document.querySelector('#records-message');
const newButton = document.querySelector('#new-equivalence');
const consultationLink = document.querySelector('#consultation-link');
const selectionChanged = () => {
  keepSelectionInUrl(getOrigin().id, getDestination().id);
  showRecords();
};
const getOrigin = setupOriginFields(originForm, selectionChanged);
const getDestination = setupDestinationField(originForm, selectionChanged);

let draft = null;
let previousFocus = null;

function subjectPicker(key) {
  const search = document.querySelector(`#${key}-search`);
  const options = document.querySelector(`#${key}-options`);
  const normalize = (text) => text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');

  search.addEventListener('input', () => {
    const query = normalize(search.value.trim());
    for (const option of options.querySelectorAll('label')) {
      option.hidden = !normalize(option.textContent).includes(query);
    }
    options.querySelector('.search-empty').hidden = Boolean(options.querySelector('label:not([hidden])'));
  });

  return {
    show(subjects, selected) {
      const remaining = Object.keys(subjects).filter((id) => !selected.includes(id));
      const items = [...selected, ...remaining].map((id) => {
        const label = document.createElement('label');
        label.className = 'check-label';
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.name = key;
        checkbox.value = id;
        checkbox.checked = selected.includes(id);
        label.append(checkbox, subjects[id]);
        return label;
      });
      const empty = document.createElement('p');
      empty.className = 'field-hint search-empty';
      empty.textContent = 'No hay materias que coincidan.';
      empty.hidden = true;
      options.replaceChildren(...items, empty);
      search.value = '';
      options.scrollTop = 0;
    },
  };
}

const requiredPicker = subjectPicker('required');
const recognizedPicker = subjectPicker('recognized');

function showRecords(success = '') {
  const origin = getOrigin();
  const destination = getDestination();
  recordsOrigin.textContent = `${origin.institution} · ${origin.label} → ${destination.program}`;
  consultationLink.href = `./?plan=${encodeURIComponent(origin.id)}&destino=${encodeURIComponent(publicDestinationId(destination.id))}`;
  newButton.disabled = !Object.keys(origin.subjects).length;
  recordsList.replaceChildren();

  try {
    const records = equivalencesFor(origin.id, destination.id);
    renderEquivalences(recordsList, records, origin, destination, openEditor);
    setMessage(recordsMessage, success || (records.length ? '' : emptyMessage(origin)));
  } catch {
    setMessage(recordsMessage, 'No se pudieron leer las equivalencias en este navegador.', true);
    newButton.disabled = true;
  }
}

function toggleEditing(active) {
  editor.hidden = !active;
  newButton.disabled = active;
  recordsList.inert = active;
  for (const select of originForm.querySelectorAll('select')) select.disabled = active;
}

function emptyMessage(origin) {
  return Object.keys(origin.subjects).length
    ? 'Todavía no hay equivalencias registradas entre estos planes.'
    : 'Este plan de prueba no tiene materias ni equivalencias registradas.';
}

function openEditor(record) {
  const origin = getOrigin();
  const destination = getDestination();
  previousFocus = document.activeElement;
  draft = record ?? {
    id: crypto.randomUUID(),
    originPlanId: origin.id,
    destinationPlanId: destination.id,
    required: [],
    recognized: [],
    complement: '',
    extracurricular: false,
  };

  editorTitle.textContent = record ? 'Editar equivalencia' : 'Nueva equivalencia';
  document.querySelector('#editor-origin').textContent = `${origin.institution} · ${origin.program} · ${origin.label} → ${destination.program}`;
  editorForm.elements.complement.value = draft.complement;
  editorForm.elements.extracurricular.checked = draft.extracurricular;
  requiredPicker.show(origin.subjects, draft.required);
  recognizedPicker.show(destination.subjects, draft.recognized);
  setMessage(editorMessage, '');
  setMessage(recordsMessage, '');
  toggleEditing(true);
  editorTitle.focus();
}

function closeEditor() {
  draft = null;
  toggleEditing(false);
}

originForm.addEventListener('submit', (event) => event.preventDefault());
newButton.addEventListener('click', () => openEditor());
document.querySelector('#cancel').addEventListener('click', () => {
  closeEditor();
  previousFocus.focus();
});

editorForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!draft) return;

  const fields = new FormData(editorForm);
  const required = fields.getAll('required');
  const recognized = fields.getAll('recognized');
  if (!required.length || !recognized.length) {
    setMessage(editorMessage, 'Seleccioná al menos una materia de origen y una de destino.', true);
    return;
  }

  try {
    saveEquivalence({
      ...draft,
      required,
      recognized,
      complement: fields.get('complement').trim(),
      extracurricular: fields.has('extracurricular'),
    });
  } catch {
    setMessage(editorMessage, 'No se pudo guardar la equivalencia en este navegador. Tus cambios siguen en el formulario.', true);
    return;
  }

  closeEditor();
  showRecords('Equivalencia guardada. Ya podés verla en Consulta.');
  document.querySelector('#records-title').focus();
});

window.addEventListener('storage', (event) => {
  if ((event.key === storageKey || event.key === null) && !draft) showRecords();
});

window.addEventListener('pageshow', (event) => {
  if (event.persisted && !draft) showRecords();
});

showRecords();
