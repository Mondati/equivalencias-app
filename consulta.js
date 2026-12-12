import { equivalencesFor, storageKey } from './storage.js';
import {
  keepSelectionInUrl, renderEquivalences, setMessage, setupDestinationField, setupOriginFields,
} from './ui.js';

const form = document.querySelector('#origin-form');
const results = document.querySelector('#results');
const resultTitle = document.querySelector('#results-title');
const resultOrigin = document.querySelector('#result-origin');
const resultTotal = document.querySelector('#result-total');
const resultList = document.querySelector('#result-list');
const resultMessage = document.querySelector('#result-message');
const hideResults = () => {
  results.hidden = true;
};
const getOrigin = setupOriginFields(form, hideResults);
const getDestination = setupDestinationField(form, hideResults);

function consult() {
  const origin = getOrigin();
  const destination = getDestination();
  resultOrigin.textContent = `${origin.institution} · ${origin.program} · ${origin.label} → ${destination.program} · ${destination.label}`;
  resultTotal.hidden = true;
  resultList.replaceChildren();
  results.hidden = false;

  try {
    const records = equivalencesFor(origin.id, destination.id);
    renderEquivalences(resultList, records, origin, destination);
    resultTotal.textContent = records.length === 1 ? '1 equivalencia' : `${records.length} equivalencias`;
    resultTotal.hidden = records.length === 0;
    setMessage(resultMessage, records.length ? '' : 'Sin equivalencias registradas para este plan. Consultá a la dirección de carrera');
  } catch {
    setMessage(resultMessage, 'No se pudieron leer las equivalencias en este navegador.', true);
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  keepSelectionInUrl(getOrigin().id, getDestination().id);
  consult();
  resultTitle.focus();
});

window.addEventListener('storage', (event) => {
  if ((event.key === storageKey || event.key === null) && !results.hidden) consult();
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted && !results.hidden) consult();
});

consult();
