const list = document.querySelector('.equivalence-list');
const search = document.querySelector('#subject-filter');
const filters = [...document.querySelectorAll('[data-mode]')];
const normalize = (value) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
let mode = 'all';

function updateFilters() {
  const query = normalize(search.value);
  const cards = [...list.querySelectorAll('.equivalence')];
  let visible = 0;
  let extraVisible = false;
  for (const card of cards) {
    const names = [...card.querySelectorAll('.subjects li')].map((li) => li.textContent).join(' ');
    const hasCondition = !card.querySelector('[data-condition]').hidden;
    const extra = card.dataset.extra === 'true';
    const matchesMode = mode === 'all' || (mode === 'condition' && hasCondition)
      || (mode === 'direct' && !hasCondition && !extra) || (mode === 'extra' && extra);
    card.hidden = !matchesMode || !normalize(names).includes(query);
    if (!card.hidden) {
      visible++;
      if (extra) extraVisible = true;
    }
  }
  const heading = list.querySelector('.group-heading');
  if (heading) heading.hidden = !extraVisible;
  document.querySelector('.column-guide').hidden = visible === 0;
  document.querySelector('.filter-empty').hidden = cards.length === 0 || visible > 0;
  const count = document.querySelector('#result-total');
  if (count && cards.length) count.textContent = query || mode !== 'all'
    ? visible + ' de ' + cards.length : cards.length + (cards.length === 1 ? ' equivalencia' : ' equivalencias');
}
search.addEventListener('input', updateFilters);
for (const button of filters) button.addEventListener('click', () => {
  mode = button.dataset.mode;
  for (const choice of filters) choice.setAttribute('aria-pressed', String(choice === button));
  updateFilters();
});
document.querySelector('.print-button')?.addEventListener('click', () => window.print());
new MutationObserver(updateFilters).observe(list, {childList: true});
updateFilters();
