import type { DashboardLink } from './dashboard';

const storageKey = 'my-dashboard';
const seriesParam = 'series';

function mountDashboard(root: HTMLElement) {
  const get = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const messages: Record<string, string> = JSON.parse(root.dataset.messages!);
  const catalogue = new Map(Array.from(root.querySelectorAll<HTMLTemplateElement>('template[data-series]'), (template) => [template.dataset.series!, template]));
  const links = new Map<string, Record<string, DashboardLink>>();
  for (const [id, template] of catalogue) {
    if (template.dataset.links) links.set(id, JSON.parse(template.dataset.links));
  }
  const picker = get('#dashboard-catalogue');
  const pickerToggle = get<HTMLButtonElement>('[data-picker-toggle]');
  const search = get<HTMLInputElement>('#dashboard-search');
  const results = get('[data-picker-results]');
  const searchStatus = get('[data-search-status]');
  const clearSearch = get<HTMLButtonElement>('[data-clear-search]');
  const categoryFilters = Array.from(picker.querySelectorAll<HTMLButtonElement>('[data-picker-filter]'));
  const relatedFilters = Array.from(picker.querySelectorAll<HTMLButtonElement>('[data-related-filter]'));
  const relatedSelect = get<HTMLSelectElement>('[data-related-select]');
  const relatedControls = get('[data-picker-related]');
  const relatedHandoff = get<HTMLButtonElement>('[data-related-handoff]');
  const kpiBrowse = get('[data-kpi-browse]');
  const geographyField = get('[data-kpi-geography]');
  const geography = get<HTMLSelectElement>('[data-picker-geo]');
  const topicFilters = Array.from(picker.querySelectorAll<HTMLButtonElement>('[data-picker-topic]'));
  const topicGeographies = new Map(Array.from(picker.querySelectorAll<HTMLTemplateElement>('template[data-kpi-geos]'),
    (template) => [template.dataset.kpiGeos!, template]));
  let category = 'all';
  let relatedFilter = 'related';
  let topic = '';
  const normalizeSearch = (value: string) => value.toLocaleLowerCase(document.documentElement.lang)
    .normalize('NFD').replace(/\p{M}/gu, '');
  const searchGroups = Array.from(picker.querySelectorAll<HTMLElement>('[data-picker-group]'), (group) => ({
    group,
    kind: group.dataset.pickerGroup!,
    options: Array.from(group.querySelectorAll<HTMLButtonElement>('button[data-add]'), (button) => ({
      id: button.dataset.add!,
      topic: button.dataset.kpiTopic,
      geo: button.dataset.geo,
      button,
      row: button.parentElement!,
      terms: normalizeSearch(Array.from(button.querySelectorAll('[data-search-term]'), (part) => part.textContent).join(' ')),
      add: button.querySelector<HTMLElement>('[data-add-action]')!,
      added: button.querySelector<HTMLElement>('.dashboard-added')!,
      link: button.querySelector<HTMLElement>('[data-related-link]'),
      insight: button.querySelector<HTMLElement>('[data-related-insight]'),
    })),
  }));
  const seriesList = get('[data-series-list]');
  const indicatorHeadings = get<HTMLTableRowElement>('[data-indicator-headings]');
  const linkResults = get<HTMLTableSectionElement>('[data-link-results]');
  const insights = Array.from(root.querySelectorAll<HTMLTemplateElement>('template[data-insight]'), (template) => ({
    template, ids: template.dataset.insight!.split(','), title: template.dataset.title!,
  }));
  const list = new Intl.ListFormat(document.documentElement.lang);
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
    const query = normalizeSearch(search.value.trim()).split(/\s+/).filter(Boolean);
    const showKpiBrowse = category !== 'indicators' && (topic !== '' || query.length === 0) && topicFilters.length > 0;
    kpiBrowse.hidden = !showKpiBrowse;
    const kpis = [...selected].filter((id) => links.has(id));
    const indicatorScope = kpis.length > 0 ? relatedFilter : 'all';
    relatedControls.hidden = kpis.length === 0 || category === 'kpis';
    let count = 0;
    let suggestionCount = 0;
    for (const { group, kind, options } of searchGroups) {
      const showCategory = category === 'all' || category === kind;
      let matches = 0;
      for (const option of options) {
        const { id, link, insight } = option;
        const linkedKpis = link ? kpis.filter((kpi) => links.get(kpi)?.[id]?.href) : [];
        const completedInsights = insight && !selected.has(id) ? insights.filter(({ ids }) =>
          ids.includes(id) && ids.every((input) => input === id || selected.has(input))) : [];
        const hasLink = linkedKpis.length > 0;
        const completesInsight = completedInsights.length > 0;
        if (!selected.has(id) && (hasLink || completesInsight)) suggestionCount++;
        if (link) {
          link.hidden = !hasLink;
          if (hasLink) link.textContent = kpis.length === 1 ? messages.has_link :
            messages.links_to.replace('{titles}', () => list.format(linkedKpis.map(title)));
        }
        if (insight) {
          insight.hidden = !completesInsight;
          if (completesInsight) insight.textContent = messages.insights_completed.replace('{titles}', () =>
            list.format(completedInsights.map((entry) => entry.title)));
        }
        const matchesScope = kind === 'kpis' || indicatorScope === 'all' ||
          (indicatorScope !== 'insight' && hasLink) || (indicatorScope !== 'link' && completesInsight);
        const matchesGeography = kind !== 'kpis' || !showKpiBrowse ||
          (option.topic === topic && (geography.value === '' || option.geo === geography.value));
        const matchesFilters = showCategory && matchesScope && matchesGeography && query.every((word) => option.terms.includes(word));
        if (matchesFilters) matches++;
        option.row.hidden = !matchesFilters;
      }
      group.hidden = matches === 0 && !(kind === 'kpis' && showKpiBrowse);
      count += matches;
    }
    const status = showKpiBrowse && !topic ? '' : count > 0 ? messages.result_count.replace('{count}', String(count)) :
      indicatorScope !== 'all' && category === 'indicators' && !query.length ? messages.no_related : messages.no_results;
    if (searchStatus.textContent !== status) searchStatus.textContent = status;
    relatedHandoff.hidden = kpis.length === 0 || suggestionCount === 0 ||
      (category === 'indicators' && indicatorScope === 'related' && query.length === 0);
    relatedHandoff.textContent = messages.related_handoff.replace('{count}', String(suggestionCount));
    clearSearch.hidden = count > 0 || !query.length;
    results.hidden = count === 0 && clearSearch.hidden && !showKpiBrowse;
  }

  function setRelatedFilter(filter: string) {
    relatedFilter = filter;
    relatedSelect.value = filter;
    for (const choice of relatedFilters) choice.setAttribute('aria-pressed', String(choice.dataset.relatedFilter === filter));
  }

  function setCategory(next: string) {
    category = next;
    for (const choice of categoryFilters) choice.setAttribute('aria-pressed', String(choice.dataset.pickerFilter === next));
  }

  function setPicker(open: boolean, moveFocus = true) {
    picker.hidden = !open;
    pickerToggle.setAttribute('aria-expanded', String(open));
    if (moveFocus) (open ? search : pickerToggle).focus();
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
      for (const indicator of indicators) {
        const cell = row.insertCell();
        cell.setAttribute('role', 'cell');
        const pairName = document.createElement('strong');
        pairName.className = 'dashboard-pair-name';
        pairName.setAttribute('aria-hidden', 'true');
        pairName.textContent = title(indicator);
        cell.append(pairName);
        const link = links.get(id)?.[indicator];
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
        const added = selected.has(option.id);
        option.button.setAttribute('aria-disabled', String(added));
        option.add.hidden = added;
        option.added.hidden = !added;
      }
    }
    const kpis = ids.filter((id) => links.has(id));
    const indicators = ids.filter((id) => !links.has(id));
    if (!kpis.length) setRelatedFilter('related');
    filterPicker();
    renderLinks(kpis, indicators);
    const matching = insights.filter(({ ids }) => ids.every((id) => selected.has(id)));
    get('[data-insights-list]').replaceChildren(...matching.map(({ template }) => template.content.cloneNode(true)));
    get('[data-insights-empty]').hidden = matching.length > 0;
    const warning = get('[data-dashboard-warning]');
    warning.textContent = [unrestored && messages.unrestored, storageFailed && messages.storage].filter(Boolean).join(' ');
    warning.hidden = !warning.textContent;
    if (announce) get('[data-dashboard-status]').textContent = messages.count.replace('{count}', String(ids.length));
    get('[data-picker-count]').textContent = messages.selected_count.replace('{count}', String(ids.length));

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

  pickerToggle.addEventListener('click', () => setPicker(picker.hasAttribute('hidden')));
  get('[data-picker-done]').addEventListener('click', () => setPicker(false));
  search.addEventListener('input', filterPicker);
  clearSearch.addEventListener('click', () => {
    search.value = '';
    filterPicker();
    search.focus();
  });
  for (const filter of categoryFilters) filter.addEventListener('click', () => {
    setCategory(filter.dataset.pickerFilter!);
    filterPicker();
  });
  relatedHandoff.addEventListener('click', () => {
    setCategory('indicators');
    setRelatedFilter('related');
    search.value = '';
    filterPicker();
    search.focus();
  });
  for (const filter of topicFilters) filter.addEventListener('click', () => {
    const previousGeo = topic ? geography.value : 'germany';
    const next = filter.dataset.pickerTopic!;
    topic = topic === next ? '' : next;
    geographyField.hidden = !topic;
    if (topic) {
      geography.replaceChildren(topicGeographies.get(topic)!.content.cloneNode(true));
      const choices = Array.from(geography.options, (option) => option.value);
      if (choices.includes(previousGeo)) geography.value = previousGeo;
      else if (choices.includes('germany')) geography.value = 'germany';
    }
    for (const choice of topicFilters) choice.setAttribute('aria-pressed', String(choice.dataset.pickerTopic === topic));
    filterPicker();
    if (!topic && kpiBrowse.hidden) search.focus();
  });
  geography.addEventListener('change', filterPicker);
  for (const filter of relatedFilters) filter.addEventListener('click', () => {
    setRelatedFilter(filter.dataset.relatedFilter!);
    filterPicker();
  });
  relatedSelect.addEventListener('change', () => {
    setRelatedFilter(relatedSelect.value);
    filterPicker();
  });
  picker.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || picker.hidden) return;
    event.preventDefault();
    setPicker(false);
  });
  for (const { options } of searchGroups) {
    for (const { button, id, row } of options) button.addEventListener('click', () => {
      if (selected.has(id)) return;
      const hadFocus = document.activeElement === button;
      const firstKpi = links.has(id) && ![...selected].some((entry) => links.has(entry));
      selected.add(id);
      save();
      if (hadFocus && firstKpi && !relatedHandoff.hidden) relatedHandoff.focus();
      else if (hadFocus && row.hidden) {
        const activeFilter = relatedFilters.find((filter) => filter.dataset.relatedFilter === relatedFilter);
        (relatedSelect.getClientRects().length ? relatedSelect : activeFilter ?? search).focus();
      }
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
    (remaining[Math.min(index, remaining.length - 1)] ?? pickerToggle).focus();
  });
  root.querySelector('[data-example-button]')?.addEventListener('click', () => {
    for (const id of root.dataset.example!.split(',')) selected.add(id);
    save();
    setPicker(false, false);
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
  setPicker(selected.size === 0, false);
  root.hidden = false;
}

const dashboard = document.querySelector<HTMLElement>('.dashboard');
if (dashboard) mountDashboard(dashboard);
