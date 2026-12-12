import { initialEquivalences } from './data.js';

export const storageKey = 'equivalencias-academicas:v1';

// Lo guardado en el navegador tiene prioridad. Las equivalencias de la carga inicial que todavía
// no estén guardadas se agregan, así una versión nueva suma tablas sin pisar correcciones.
function readEquivalences() {
  const saved = localStorage.getItem(storageKey);
  if (saved === null) return structuredClone(initialEquivalences);

  const records = JSON.parse(saved);
  if (!Array.isArray(records)) throw new Error('Las equivalencias guardadas tienen un formato inválido.');
  const savedIds = new Set(records.map(({ id }) => id));
  const missing = initialEquivalences.filter(({ id }) => !savedIds.has(id));
  return [...records, ...structuredClone(missing)];
}

export function equivalencesFor(originPlanId, destinationPlanId) {
  return readEquivalences().filter((record) => (
    record.originPlanId === originPlanId && record.destinationPlanId === destinationPlanId
  ));
}

export function saveEquivalence(record) {
  const records = readEquivalences();
  const index = records.findIndex(({ id }) => id === record.id);
  if (index === -1) {
    records.push(record);
  } else {
    records[index] = record;
  }
  localStorage.setItem(storageKey, JSON.stringify(records));
}
