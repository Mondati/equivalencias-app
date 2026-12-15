import { db } from './supabase.js?v=5';

const cacheKey = 'equivalencias-academicas:publico:v2';
let catalog;
let version = -1;

async function initialCatalog() {
  const { destinationPlans, initialEquivalences, originPlans } = await import('./data.js?v=4');
  return {
    origin: originPlans, rules: initialEquivalences, institutions: [],
    destination: destinationPlans.map((p) => ({ ...p, institution: 'Universidad Maza' })),
  };
}

export async function fallback() {
  catalog = await initialCatalog();
}

export function readCatalog() {
  const { rules, ...plans } = catalog;
  return { plans, equivalences: rules };
}

// En Gestión siempre se pide una copia del servidor antes de editar.
export async function refresh(canApply = () => true, force = false) {
  let cached;
  if (!force && version === -1) {
    try {
      const value = JSON.parse(localStorage.getItem(cacheKey));
      if (value?.plans?.length && value.rules?.length) cached = value;
    } catch { /* El caché es opcional. */ }
  }
  const conocida = force ? -1 : cached?.version ?? version;
  const { data } = await db.rpc('leer_academico', { conocida })
    .abortSignal(AbortSignal.timeout(10000)).throwOnError();
  if (!canApply() || data.version < version || (!force && data.version === version)) return false;
  const snapshot = data.plans ? data : cached;
  const next = { origin: [], destination: [], rules: snapshot.rules, institutions: snapshot.institutions };
  for (const { destination, subjects, ...plan } of snapshot.plans) {
    next[destination ? 'destination' : 'origin'].push({ ...plan, subjects: Object.fromEntries(subjects) });
  }
  catalog = next;
  version = data.version;
  if (data.plans) {
    try { localStorage.setItem(cacheKey, JSON.stringify(data)); } catch { /* Sin espacio o acceso local. */ }
  }
  return true;
}

export function watch(notify) {
  const check = async () => {
    const { data } = await db.from('version_academica').select('version').eq('id', 1).single();
    if (data?.version > version) notify();
  };
  window.addEventListener('focus', check);
  db.channel('version_academica').on('postgres_changes', {
    event: 'UPDATE', schema: 'public', table: 'version_academica',
  }, ({ new: row }) => {
    if (row.version > version) notify();
  }).subscribe((state) => { if (state === 'SUBSCRIBED') check(); });
}

export async function historyRows() {
  const { data } = await db.from('historial').select('fecha,autor,detalle')
    .order('version', { ascending: false }).limit(200).throwOnError();
  return data.map(({ fecha, autor, detalle }) =>
    `${new Date(fecha).toLocaleString('es-AR')} · ${autor} · ${detalle}`);
}

export function localHistory() {
  try {
    const entries = JSON.parse(localStorage.getItem('equivalencias-academicas:historial:v1') ?? '[]');
    return Array.isArray(entries) ? entries : [];
  } catch { return []; }
}

export async function save(edit, mensaje) {
  const next = structuredClone(catalog);
  edit(next);
  const datos = { institutions: next.institutions.filter((name) => !catalog.institutions.includes(name)) };
  if (next.rename) {
    datos.rename = next.rename;
    delete next.rename;
  }
  for (const key of ['origin', 'destination', 'rules']) {
    const prev = new Map(catalog[key].map((item) => [item.id, item]));
    // El cambio de nombre se propaga por FK, sin reescribir todos los planes.
    datos[key] = next[key].filter((item) => !(datos.rename && key === 'origin') && !same(item, prev.get(item.id)))
      .map((item) => key === 'rules' ? item : { ...item, subjects: Object.entries(item.subjects) });
  }
  const { data } = await db.rpc('guardar_academico', { anterior: version, datos, mensaje }).throwOnError();
  version = data;
  catalog = next;
}

export function put(items, item) {
  const index = items.findIndex(({ id }) => id === item.id);
  if (index < 0) items.push(item);
  else items[index] = item;
}

export function renameInstitution(next, oldName, name) {
  if (oldName) next.rename = { oldName, name };
  for (const plan of catalog.origin) {
    if (plan.institution === oldName) put(next.origin, { ...plan, institution: name });
  }
  next.institutions = [...next.institutions.filter((item) => item !== oldName), name];
}

// El formato anterior guardaba todas las reglas, incluso las que nunca se editaron.
function same(a, b) {
  const ordered = (_, value) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([x], [y]) => x.localeCompare(y))) : value;
  return JSON.stringify(a, ordered) === JSON.stringify(b, ordered);
}

export async function localEdits() {
  const initial = await initialCatalog();
  const plans = JSON.parse(localStorage.getItem('equivalencias-academicas:planes:v1') ?? '{}');
  const rules = JSON.parse(localStorage.getItem('equivalencias-academicas:v1') ?? '[]');
  const edits = [];
  for (const key of ['origin', 'destination', 'rules']) {
    for (const item of (key === 'rules' ? rules : plans[key] ?? [])) {
      const base = initial[key].find((x) => x.id === item.id);
      if (key === 'destination') item.institution = 'Universidad Maza';
      const online = catalog[key].find((x) => x.id === item.id);
      if (same(base, item) || same(online, item)) continue;
      const label = key === 'rules' ? `Equivalencia ${item.id}` : `${item.institution} · ${item.program} · ${item.label}`;
      edits.push({ key, item, label, conflict: !!online && !same(online, base), previous: online ?? base });
    }
  }
  for (const name of plans.institutions ?? []) {
    if (!catalog.institutions.includes(name)) edits.push({ key: 'institutions', item: name, label: name });
  }
  return edits;
}

export function importEdits(next, edits) {
  for (const { key, item } of edits) {
    if (key === 'institutions') next.institutions.push(item);
    else put(next[key], item);
  }
  for (const rule of next.rules) {
    for (const [key, ids] of [['origin', rule.required], ['destination', rule.recognized]]) {
      const id = rule[`${key}PlanId`];
      const plan = next[key].find((p) => p.id === id);
      if (!plan || ids.some((k) => !Object.hasOwn(plan.subjects, k))) {
        throw new Error(`Revisá los planes y materias de la equivalencia ${rule.id}.`, { cause: 'import' });
      }
    }
  }
}
