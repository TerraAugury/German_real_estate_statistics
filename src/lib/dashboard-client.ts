import type { DashboardLink } from './dashboard';

const storageKey = 'my-dashboard';
const seriesParam = 'series';

function mountDashboard(root: HTMLElement) {
  const get = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const messages: Record<string, string> = JSON.parse(root.dataset.messages!);
  const catalogue = new Map(Array.from(root.querySelectorAll<HTMLTemplateElement>('template[data-series]'), (template) => [template.dataset.series!, template]));
  const picker = get<HTMLDetailsElement>('.dashboard-picker');
  const search = get<HTMLInputElement>('#dashboard-search');
  const searchGroups = Array.from(picker.querySelectorAll<HTMLElement>('[data-picker-group]'), (group) => ({
    group, options: Array.from(group.querySelectorAll<HTMLButtonElement>('button[data-add]')),
  }));
  const seriesList = get('[data-series-list]');
  const indicatorHeadings = get<HTMLTableRowElement>('[data-indicator-headings]');
  const linkResults = get<HTMLTableSectionElement>('[data-link-results]');
  const insightTemplates = Array.from(root.querySelectorAll<HTMLTemplateElement>('template[data-insight]'));
  const copy = get<HTMLButtonElement>('[data-copy]');
  const shareFeedback = get('[data-share-feedback]');
  const shareField = get('[data-share-field]');
  const shareInput = get<HTMLInputElement>('[data-share-field] input');
  const currentUrl = new URL(location.href);
  const shared = currentUrl.searchParams.has(seriesParam);
  let unrestored = false;
  let storageFailed = false;

  function savedSelection(): unknown {
    let raw: string | null;
    try { raw = localStorage.getItem(storageKey); }
    catch { storageFailed = true; return []; }
    if (raw === null) return [];
    try { return JSON.parse(raw); }
    catch { unrestored = true; return []; }
  }

  const requested = shared ? currentUrl.searchParams.get(seriesParam)!.split(',').filter(Boolean) : savedSelection();
  const valid = (id: unknown): id is string => typeof id === 'string' && catalogue.has(id);
  const selected = new Set(Array.isArray(requested) ? requested.filter(valid) : []);
  unrestored ||= !Array.isArray(requested) || requested.some((id) => !valid(id));

  const title = (id: string) => catalogue.get(id)!.dataset.title!;

  function selectionUrl(base: string) {
    const url = new URL(base);
    url.search = '';
    url.hash = '';
    url.searchParams.set(seriesParam, [...selected].join(','));
    return url;
  }

  function filterPicker() {
    const query = search.value.trim().toLocaleLowerCase(document.documentElement.lang);
    for (const { group, options } of searchGroups) {
      for (const option of options) option.parentElement!.hidden = !option.firstElementChild!.textContent!.toLocaleLowerCase(document.documentElement.lang).includes(query);
      group.hidden = options.every((option) => option.parentElement!.hidden);
    }
    get('[data-search-empty]').textContent = searchGroups.every(({ group }) => group.hidden) ? messages.no_results : '';
  }

  function renderLinks(kpis: string[], indicators: string[]) {
    const hasPairs = kpis.length > 0 && indicators.length > 0;
    const guidance = get('[data-link-guidance]');
    guidance.hidden = hasPairs;
    guidance.textContent = kpis.length ? messages.add_indicator : messages.add_kpi;
    get('[data-dashboard-matrix]').hidden = !hasPairs;
    while (indicatorHeadings.cells.length > 1) indicatorHeadings.deleteCell(-1);
    linkResults.replaceChildren();
    if (!hasPairs) return;
    for (const id of indicators) {
      const heading = document.createElement('th');
      heading.scope = 'col';
      heading.setAttribute('role', 'columnheader');
      heading.textContent = title(id);
      indicatorHeadings.append(heading);
    }
    for (const id of kpis) {
      const row = linkResults.insertRow();
      row.setAttribute('role', 'row');
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.setAttribute('role', 'rowheader');
      heading.textContent = title(id);
      row.append(heading);
      const links: Record<string, DashboardLink> = JSON.parse(catalogue.get(id)!.dataset.links!);
      for (const indicator of indicators) {
        const cell = row.insertCell();
        cell.setAttribute('role', 'cell');
        const pairName = document.createElement('strong');
        pairName.className = 'dashboard-pair-name';
        pairName.setAttribute('aria-hidden', 'true');
        pairName.textContent = title(indicator);
        cell.append(pairName);
        const link = links[indicator];
        if (link?.href) {
          const a = document.createElement('a');
          a.href = link.href;
          a.textContent = link.text;
          a.setAttribute('aria-label', `${title(id)}, ${title(indicator)}. ${link.text}`);
          cell.append(a);
        } else {
          cell.append(link?.text ?? messages.link_unpublished);
        }
        if (link?.shade) cell.dataset.shade = link.shade;
        if (link?.share !== undefined) cell.style.setProperty('--share', `${link.share}%`);
        for (const text of [link?.chance, link?.note]) {
          if (!text) continue;
          const note = document.createElement('small');
          note.textContent = text;
          cell.append(note);
        }
      }
    }
  }

  function render(announce = false) {
    const ids = [...selected];
    const empty = ids.length === 0;
    get('[data-dashboard-empty]').hidden = !empty;
    for (const selector of ['[data-dashboard-selection]', '[data-dashboard-links]', '[data-dashboard-insights]']) get(selector).hidden = empty;
    copy.hidden = empty;
    seriesList.replaceChildren(...ids.map((id) => catalogue.get(id)!.content.cloneNode(true)));
    for (const { options } of searchGroups) {
      for (const option of options) {
        const added = selected.has(option.dataset.add!);
        option.setAttribute('aria-disabled', String(added));
        option.querySelector<HTMLElement>('.dashboard-added')!.hidden = !added;
      }
    }
    const kpis = ids.filter((id) => catalogue.get(id)!.dataset.kind === 'kpis');
    const indicators = ids.filter((id) => catalogue.get(id)!.dataset.kind === 'indicators');
    renderLinks(kpis, indicators);
    const matching = insightTemplates.filter((template) => template.dataset.insight!.split(',').every((id) => selected.has(id)));
    get('[data-insights-list]').replaceChildren(...matching.map((template) => template.content.cloneNode(true)));
    get('[data-insights-empty]').hidden = matching.length > 0;
    const warning = get('[data-dashboard-warning]');
    warning.textContent = [unrestored && messages.unrestored, storageFailed && messages.storage].filter(Boolean).join(' ');
    warning.hidden = !warning.textContent;
    if (announce) get('[data-dashboard-status]').textContent = messages.count.replace('{count}', String(ids.length));

    const language = document.querySelector<HTMLAnchorElement>('a.sw')!;
    language.href = selectionUrl(language.href).href;
  }

  function save() {
    unrestored = false;
    try {
      localStorage.setItem(storageKey, JSON.stringify([...selected]));
      storageFailed = false;
    } catch { storageFailed = true; }
    if (shared) history.replaceState(null, '', selectionUrl(location.href));
    shareFeedback.hidden = true;
    render(true);
  }

  search.addEventListener('input', filterPicker);
  picker.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !picker.open) return;
    picker.open = false;
    picker.querySelector('summary')!.focus();
  });
  for (const { options } of searchGroups) {
    for (const option of options) option.addEventListener('click', () => {
      const id = option.dataset.add!;
      if (selected.has(id)) return;
      selected.add(id);
      save();
    });
  }
  seriesList.addEventListener('click', (event) => {
    if (!(event.target instanceof HTMLElement)) return;
    const id = event.target.closest<HTMLButtonElement>('[data-remove]')?.dataset.remove;
    if (!id || !selected.has(id)) return;
    const index = [...selected].indexOf(id);
    selected.delete(id);
    save();
    const remaining = seriesList.querySelectorAll<HTMLButtonElement>('[data-remove]');
    (remaining[Math.min(index, remaining.length - 1)] ?? picker.querySelector('summary'))?.focus();
  });
  root.querySelector('[data-example-button]')?.addEventListener('click', () => {
    for (const id of root.dataset.example!.split(',')) selected.add(id);
    save();
    get('#dashboard-series-heading').focus();
  });

  copy.addEventListener('click', async () => {
    const url = selectionUrl(location.href).href;
    let copied = false;
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
    } catch { /* The link stays available for manual copying. */ }
    if (url !== selectionUrl(location.href).href) return;
    shareFeedback.hidden = false;
    shareFeedback.querySelector<HTMLElement>('[role="status"]')!.textContent = copied ? messages.copied : messages.copy_manually;
    shareField.hidden = copied;
    if (!copied) {
      shareInput.value = url;
      shareInput.focus();
      shareInput.select();
    }
  });

  render();
  root.hidden = false;
}

const dashboard = document.querySelector<HTMLElement>('.dashboard');
if (dashboard) mountDashboard(dashboard);
