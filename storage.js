import {
  destinationInstitution, destinationPlans, initialEquivalences, originPlans,
} from './data.js?v=4';

export const storageKey = 'equivalencias-academicas:v1';
const plansKey = 'equivalencias-academicas:planes:v1';
const historyKey = 'equivalencias-academicas:historial:v1';

function readJson(key, fallback) {
  const saved = localStorage.getItem(key);
  return saved === null ? fallback : JSON.parse(saved);
}

// Lo guardado en el navegador tiene prioridad. Lo de la carga inicial que todavía no esté guardado
// se agrega, así una versión nueva suma tablas y planes sin pisar correcciones.
function merge(initial, saved) {
  const byId = new Map(saved.map((entry) => [entry.id, entry]));
  const merged = initial.map((entry) => byId.get(entry.id) ?? structuredClone(entry));
  const initialIds = new Set(initial.map(({ id }) => id));
  return [...merged, ...saved.filter(({ id }) => !initialIds.has(id))];
}

export function readEquivalences() {
  const records = readJson(storageKey, []);
  if (!Array.isArray(records)) throw new Error('Las equivalencias guardadas tienen un formato inválido.');
  const savedIds = new Set(records.map(({ id }) => id));
  return [...records, ...structuredClone(initialEquivalences.filter(({ id }) => !savedIds.has(id)))];
}

export function saveEquivalence(record) {
  const records = readEquivalences();
  const index = records.findIndex(({ id }) => id === record.id);
  if (index === -1) records.push(record);
  else records[index] = record;
  localStorage.setItem(storageKey, JSON.stringify(records));
}

// Planes: solo se guardan los que se crean o se editan en Gestión.
function readPlanStore() {
  const store = readJson(plansKey, {});
  return { origin: store.origin ?? [], destination: store.destination ?? [], institutions: store.institutions ?? [] };
}

export function readPlans() {
  const store = readPlanStore();
  return {
    origin: merge(originPlans, store.origin),
    destination: merge(destinationPlans, store.destination),
    institutions: store.institutions,
  };
}

export function savePlan(plan, isDestination) {
  const store = readPlanStore();
  const list = isDestination ? store.destination : store.origin;
  const index = list.findIndex(({ id }) => id === plan.id);
  const saved = isDestination ? { ...plan, institution: destinationInstitution } : plan;
  if (index === -1) list.push(saved);
  else list[index] = saved;
  localStorage.setItem(plansKey, JSON.stringify(store));
}

// Cambia el nombre de una institución en todos sus planes de origen.
export function renameInstitution(oldName, newName) {
  const store = readPlanStore();
  for (const plan of readPlans().origin.filter(({ institution }) => institution === oldName)) {
    const index = store.origin.findIndex(({ id }) => id === plan.id);
    const renamed = { ...plan, institution: newName };
    if (index === -1) store.origin.push(renamed);
    else store.origin[index] = renamed;
  }
  store.institutions = [...store.institutions.filter((name) => name !== oldName), newName];
  localStorage.setItem(plansKey, JSON.stringify(store));
}

export function readHistory() {
  return readJson(historyKey, []);
}

export function addHistory(message) {
  const entries = readHistory();
  entries.unshift(`${new Date().toLocaleString('es-AR')} · ${message}`);
  localStorage.setItem(historyKey, JSON.stringify(entries.slice(0, 200)));
}

export const watchedKeys = [storageKey, plansKey, historyKey];
