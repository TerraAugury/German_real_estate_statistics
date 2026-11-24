import { existsSync, readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

function dashboard(search = '', beforeParse?: (window: JSDOM['window']) => void, lang = 'en') {
  const path = lang === 'de' ? '/de/mein-dashboard' : '/en/my-dashboard';
  const dom = new JSDOM(readFileSync(`dist${path}/index.html`, 'utf8'), {
    url: `https://example.test${path}${search}`, runScripts: 'outside-only', beforeParse,
  });
  for (const script of dom.window.document.querySelectorAll<HTMLScriptElement>('script')) {
    if (script.type && script.type !== 'module') continue;
    dom.window.eval(script.src ? readFileSync(`dist${new URL(script.src).pathname}`, 'utf8') : script.textContent!);
  }
  return dom.window;
}

const button = (document: Document, name: string) => Array.from(document.querySelectorAll('button')).find((candidate) => candidate.textContent?.trim() === name)!;
const titles = (document: Document) => Array.from(document.querySelectorAll('[aria-labelledby="dashboard-series-heading"] h3'), (heading) => heading.textContent);
const rent = 'Rent index (new lettings), office, Germany (annual)';
const cpi = 'Consumer price index (CPI), Germany';

describe.skipIf(!existsSync('dist'))('My Dashboard', () => {
  it.each([['en', 'my-dashboard', 'My Dashboard'], ['de', 'mein-dashboard', 'Mein Dashboard']])(
    'opens the dashboard from the %s navigation', (lang, slug, title) => {
      const home = new JSDOM(readFileSync(`dist/${lang}/index.html`, 'utf8')).window.document;
      expect(home.querySelector(`nav a[href="/${lang}/${slug}"]`)?.textContent ?? '').toContain(title);
      const dashboard = new JSDOM(readFileSync(`dist/${lang}/${slug}/index.html`, 'utf8')).window.document;
      expect(dashboard.querySelector('h1')?.textContent).toContain(title);
    },
  );

  it.each([['en', 'How to build your dashboard'], ['de', 'So erstellen Sie Ihr Dashboard']])(
    'opens the %s dashboard guide above the catalogue on request', (lang, title) => {
      const { document } = dashboard('', undefined, lang);
      const summary = Array.from(document.querySelectorAll<HTMLElement>('main summary')).find((item) => item.textContent?.includes(title));
      const guide = summary?.closest('details');
      expect(guide?.open).toBe(false);
      expect(guide?.nextElementSibling?.querySelector('[data-picker-toggle]')).not.toBeNull();
      summary!.click();
      expect(guide?.open).toBe(true);
      expect(guide?.querySelectorAll('ol li')).toHaveLength(4);
      summary!.click();
      expect(guide?.open).toBe(false);
    },
  );

  it('starts empty and adds the exact rent and inflation series with a published Link and Insight', () => {
    const { document } = dashboard();
    expect(titles(document)).toEqual([]);
    button(document, 'Try an example').click();
    expect(titles(document)).toEqual([rent, cpi]);
    const inflation = document.querySelectorAll('.dashboard-series-row')[1];
    expect(inflation.querySelector('.latest')?.textContent).toMatch(/index, 2020=100 [A-Za-z]+ \d{4}/);
    expect(inflation.querySelector('.cite')?.textContent).toContain('Destatis');
    expect(inflation.querySelector('svg path[d]')?.getAttribute('d')).toMatch(/M.+L/);
    const link = document.querySelector('main a[href$="#link-rent-index-de-office-a-de-cpi"]');
    expect(link?.getAttribute('href')).toBe('/en/kpis/rent-index?segment=office&geo=germany&freq=annual#link-rent-index-de-office-a-de-cpi');
    expect(link?.textContent).toMatch(/Rank correlation .+, Same year, \d+ paired periods/);
    expect(link?.parentElement?.textContent).toContain('shared inflation');
    expect(document.querySelector('main a[href="/en/insights#b"]')?.textContent).toBe('Real growth of office rents');
  });

  it.each([['en', 'My Dashboard'], ['de', 'Mein Dashboard']])(
    'offers a return to the %s dashboard only on arrival from it', (lang, title) => {
      const origin = dashboard('?series=rent-index-de-office-a,cpi', undefined, lang);
      for (const selector of ['[data-link-results] a', '[data-insights-list] a']) {
        const destination = new URL(origin.document.querySelector<HTMLAnchorElement>(selector)!.href);
        const html = readFileSync(`dist${destination.pathname}/index.html`, 'utf8');
        for (const referrer of ['', `https://example.test/${lang}/`, origin.location.href.replace('example.test', 'other.test'), origin.location.href]) {
          const { window } = new JSDOM(html, { url: destination.href, referrer: referrer || undefined, runScripts: 'outside-only' });
          for (const script of window.document.querySelectorAll('script:not([type]):not([src])')) {
            window.eval(script.textContent!);
          }
          const back = window.document.querySelector<HTMLAnchorElement>('main [data-dashboard-return]:not([hidden])');
          if (referrer === origin.location.href) {
            expect(back?.textContent).toContain(title);
            expect(back?.href).toBe(origin.location.href);
            const target = window.document.getElementById(destination.hash.slice(1));
            expect(target?.querySelector('.back')?.firstElementChild).toBe(back);
          } else {
            expect(back).toBeNull();
          }
          window.close();
        }
      }
      origin.close();
    },
  );

  it.each([
    ['en', 'Try an example', 'Links', 'Insights'],
    ['de', 'Beispiel ausprobieren', 'Verknüpfungen', 'Einblicke'],
  ])('groups each series measurement and links to its dashboard sections in %s', (lang, example, links, insights) => {
    const { document } = dashboard('', undefined, lang);
    const jumps = document.querySelector<HTMLElement>('[data-dashboard-selection] nav')!;
    expect(jumps.closest('[hidden]')).not.toBeNull();
    button(document, example).click();
    expect(jumps.closest('[hidden]')).toBeNull();
    for (const [id, label] of [['dashboard-links-heading', links], ['dashboard-insights-heading', insights]]) {
      const heading = document.getElementById(id)!;
      expect(jumps.querySelector(`a[href="#${id}"]`)?.textContent).toBe(label);
      expect(heading.closest('[hidden]')).toBeNull();
      expect(heading.getAttribute('tabindex')).toBe('-1');
    }
    const measures = Array.from(document.querySelectorAll('.dashboard-series-row .dashboard-measure'));
    expect(measures).toHaveLength(2);
    for (const group of measures) {
      for (const part of ['.num', '.unit', '.when', '.delta', 'svg[role="img"]']) expect(group.querySelector(part)).not.toBeNull();
      expect(group.closest('li')?.querySelector('.dashboard-series-source .cite a')).not.toBeNull();
      expect(group.closest('li')?.querySelector('.dashboard-series-source details.lineage summary')).not.toBeNull();
    }
  });

  it('keeps the data quality Note with the series it describes', () => {
    const { document } = dashboard('?series=price-index-de-office-q,cpi');
    const [price, inflation] = document.querySelectorAll('.dashboard-series-row');
    expect(Array.from(price.querySelectorAll('.dashboard-series-source .note'), (note) => note.textContent))
      .toContainEqual(expect.stringContaining('Short history'));
    expect(inflation.querySelector('.dashboard-series-source')?.textContent).not.toContain('Short history');
  });

  it('finds exact series by title, prevents duplicates and lets the reader remove a series', () => {
    const window = dashboard();
    const { document } = window;
    expect(button(document, 'Add series').getAttribute('aria-expanded')).toBe('true');
    const input = document.querySelector<HTMLInputElement>('input[type="search"]')!;
    input.value = 'Consumer price index';
    input.dispatchEvent(new window.Event('input'));
    const result = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-picker-group]:not([hidden]) li:not([hidden]) button'));
    expect(result).toHaveLength(1);
    expect(result[0].textContent).toContain(cpi);
    result[0].click();
    result[0].click();
    expect(result[0].getAttribute('aria-disabled')).toBe('true');
    expect(titles(document)).toEqual([cpi]);
    expect(document.querySelector('[data-link-guidance]')?.textContent).toBe('Add a real estate KPI to see Links.');
    document.querySelector<HTMLButtonElement>(`button[aria-label="Remove ${cpi}"]`)!.click();
    expect(titles(document)).toEqual([]);
    expect(document.activeElement?.textContent).toBe('Add series');
  });

  it('finds a series by publisher and title words in any order', () => {
    const window = dashboard();
    const { document } = window;
    const input = document.querySelector<HTMLInputElement>('input[type="search"]')!;
    input.value = 'Destatis index consumer';
    input.dispatchEvent(new window.Event('input'));
    const visible = Array.from(document.querySelectorAll('[data-picker-group]:not([hidden]) li:not([hidden]) [data-add]'));
    expect(visible.map((option) => option.getAttribute('data-add'))).toEqual(['cpi']);
  });

  it('filters the open catalogue by category while keeping the search', () => {
    const window = dashboard();
    const { document } = window;
    const input = document.querySelector<HTMLInputElement>('input[type="search"]')!;
    input.value = 'consumer price index';
    input.dispatchEvent(new window.Event('input'));
    document.querySelector<HTMLButtonElement>('[data-picker-filter="kpis"]')?.click();
    expect(document.querySelector('[data-add="cpi"]')?.closest('[hidden]')).not.toBeNull();
    document.querySelector<HTMLButtonElement>('[data-picker-filter="indicators"]')?.click();
    expect(document.querySelector('[data-add="cpi"]')?.closest('[hidden]')).toBeNull();
    expect(input.value).toBe('consumer price index');
  });

  it('browses construction by geography and adds the exact regional series', () => {
    const window = dashboard();
    const { document } = window;
    button(document, 'Real estate KPIs').click();
    const kpis = document.querySelector('[data-picker-group="kpis"]')!;
    expect(kpis.querySelectorAll('li:not([hidden])')).toHaveLength(0);
    button(document, 'Construction (permits, completions)').click();
    const geography = document.querySelector<HTMLSelectElement>('[data-picker-geo]')!;
    expect(geography.value).toBe('germany');
    geography.value = 'de-be';
    geography.dispatchEvent(new window.Event('change'));
    const visible = Array.from(kpis.querySelectorAll<HTMLButtonElement>('li:not([hidden]) [data-add]'));
    expect(visible).toHaveLength(6);
    expect(visible.every((option) => option.textContent?.includes('Berlin'))).toBe(true);
    visible.find((option) => option.dataset.add === 'construction-completions-office@11')!.click();
    expect(titles(document)).toEqual(['Building completions: office and administrative buildings, Berlin']);
    button(document, 'Office vacancy rate').click();
    expect(Array.from(geography.options, (option) => option.value)).toEqual(['7-cities', '120-towns', '127-towns', '']);
  });

  it('finds a regional series through search without choosing a topic or geography', () => {
    const window = dashboard();
    const { document } = window;
    const input = document.querySelector<HTMLInputElement>('input[type="search"]')!;
    input.value = 'Berlin office completions';
    input.dispatchEvent(new window.Event('input'));
    const visible = Array.from(document.querySelectorAll('[data-picker-group]:not([hidden]) li:not([hidden]) [data-add]'));
    expect(visible.map((option) => option.getAttribute('data-add'))).toEqual(['construction-completions-office@11']);
  });

  it('searches Construction within Berlin and broadens the same query across geographies', () => {
    const window = dashboard();
    const { document } = window;
    button(document, 'Real estate KPIs').click();
    button(document, 'Construction (permits, completions)').click();
    const geography = document.querySelector<HTMLSelectElement>('[data-picker-geo]')!;
    geography.value = 'de-be';
    geography.dispatchEvent(new window.Event('change'));
    const search = document.querySelector<HTMLInputElement>('[type="search"]')!;
    search.value = 'permits';
    search.dispatchEvent(new window.Event('input'));
    const visible = () => Array.from(document.querySelectorAll<HTMLButtonElement>('[data-picker-group="kpis"] li:not([hidden]) [data-add]'));
    expect(geography.closest('[hidden]')).toBeNull();
    expect(geography.selectedOptions[0].textContent).toBe('Berlin');
    expect(visible()).toHaveLength(3);
    expect(visible().every((option) => option.textContent?.includes('Berlin'))).toBe(true);
    visible().find((option) => option.dataset.add === 'construction-permits-office@11')!.click();

    geography.value = '';
    geography.dispatchEvent(new window.Event('change'));
    expect(geography.selectedOptions[0].textContent).toMatch(/Search all geographies/);
    expect(search.value).toBe('permits');
    visible().find((option) => option.dataset.add === 'construction-permits-office@09')!.click();
    expect(titles(document).join(' / ')).toMatch(/Building permits: office and administrative buildings, Berlin.*Building permits: office and administrative buildings, Bavaria/);
  });

  it('returns to a global KPI search by clearing the active topic without retyping', () => {
    const window = dashboard();
    const { document } = window;
    button(document, 'Real estate KPIs').click();
    const construction = button(document, 'Construction (permits, completions)');
    construction.click();
    const search = document.querySelector<HTMLInputElement>('input[type="search"]')!;
    const rentOption = document.querySelector('[data-add="rent-index-de-office-a"]')!;
    search.value = 'Rent index office annual';
    search.dispatchEvent(new window.Event('input'));
    expect(rentOption.closest('[hidden]')).not.toBeNull();
    construction.focus();
    construction.click();
    expect(construction.getAttribute('aria-pressed')).toBe('false');
    expect(rentOption.closest('[hidden]')).toBeNull();
    expect(search.value).toBe('Rent index office annual');
    expect(document.activeElement).toBe(search);
  });

  it('focuses search on request and returns focus when the catalogue closes', () => {
    const window = dashboard('?series=cpi');
    const { document } = window;
    const trigger = button(document, 'Add series');
    const input = document.querySelector<HTMLInputElement>('input[type="search"]')!;
    expect(trigger?.getAttribute('aria-expanded')).toBe('false');
    trigger.click();
    expect(document.activeElement).toBe(input);
    input.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
  });

  it('offers related economic indicators after adding a real estate KPI and allows browsing all', () => {
    const { document } = dashboard();
    const unrelated = document.querySelector('[data-add="oecd-confidence-retail"]')!;
    const related = document.querySelector('[data-add="cpi"]')!;
    expect(unrelated.closest('[hidden]')).toBeNull();
    document.querySelector<HTMLButtonElement>('[data-add="rent-index-de-office-a"]')!.click();
    expect(unrelated.closest('[hidden]')).not.toBeNull();
    expect(related.closest('[hidden]')).toBeNull();
    expect(related.querySelector('[data-related-link]')?.hasAttribute('hidden')).toBe(false);
    expect(related.querySelector('[data-related-insight]')?.hasAttribute('hidden')).toBe(false);
    button(document, 'All economic indicators').click();
    expect(unrelated.closest('[hidden]')).toBeNull();
  });

  it.each([
    ['en', 'Rent index (new lettings), office, Germany (annual)'],
    ['de', 'Mietindex'],
  ])('hands off a searched KPI to its related indicators in %s', (lang, query) => {
    const window = dashboard('', undefined, lang);
    const { document } = window;
    const input = document.querySelector<HTMLInputElement>('input[type="search"]')!;
    input.value = query;
    input.dispatchEvent(new window.Event('input'));
    const kpi = document.querySelector<HTMLButtonElement>('[data-add="rent-index-de-office-a"]')!;
    expect(kpi.closest('[hidden]')).toBeNull();
    kpi.focus();
    kpi.click();
    const action = document.querySelector<HTMLButtonElement>('[data-related-handoff]')!;
    expect(action.hidden).toBe(false);
    expect(document.activeElement).toBe(action);
    const text = action.textContent;
    action.click();
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('');
    expect(document.querySelector('[data-picker-filter="indicators"]')?.getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('[data-add="cpi"]')?.closest('[hidden]')).toBeNull();
    const suggestions = document.querySelectorAll('[data-picker-group="indicators"] li:not([hidden]) [aria-disabled="false"]');
    expect(text).toContain(`(${suggestions.length})`);
    expect(titles(document)).toHaveLength(1);
  });

  it('offers no handoff for a KPI with no related indicators and keeps all indicators available', () => {
    const { document } = dashboard('?series=construction-completions-office@11');
    button(document, 'Add series').click();
    expect(document.querySelector('[data-related-handoff]')?.hasAttribute('hidden')).toBe(true);
    button(document, 'Economic indicators').click();
    button(document, 'All economic indicators').click();
    expect(document.querySelector('[data-add="cpi"]')?.closest('[hidden]')).toBeNull();
  });

  it('only marks an Insight complete when adding the candidate fills its last missing series', () => {
    const { document } = dashboard('?series=rent-index-de-office-a');
    const badge = document.querySelector<HTMLElement>('[data-add="gdp-real"] [data-related-insight]');
    expect(badge?.hidden).toBe(true);
    document.querySelector<HTMLButtonElement>('[data-add="cpi"]')!.click();
    expect(badge?.hidden).toBe(false);
  });

  it.each([
    ['en', 'Real growth of office rents', 'Spread of real office rent growth over real GDP growth'],
    ['de', 'Reales Wachstum der Büromieten', 'Abstand des realen Büromietwachstums zum Wachstum des realen BIP'],
  ])('names every Insight CPI would complete in %s', (lang, realRents, rentsAndGdp) => {
    const { document } = dashboard('?series=rent-index-de-office-a', undefined, lang);
    const reason = document.querySelector<HTMLElement>('[data-add="cpi"] [data-related-insight]')!;
    expect(reason.textContent).toContain(realRents);
    expect(reason.textContent).not.toContain(rentsAndGdp);
    document.querySelector<HTMLButtonElement>('[data-add="gdp-real"]')!.click();
    expect(reason.textContent).toContain(realRents);
    expect(reason.textContent).toContain(rentsAndGdp);
    document.querySelector<HTMLButtonElement>('[data-remove="rent-index-de-office-a"]')!.click();
    expect(reason.hidden).toBe(true);
  });

  it('names the exact selected series with published Links to CPI', () => {
    const { document } = dashboard('?series=rent-index-de-office-a,price-index-de-office-a,construction-completions-office@11');
    const reason = document.querySelector<HTMLElement>('[data-add="cpi"] [data-related-link]')!;
    expect(reason.textContent).toContain(rent);
    expect(reason.textContent).toContain('Commercial property price index, office, Germany (annual)');
    expect(reason.textContent).not.toContain('Berlin');
  });

  it('filters economic indicators by published Link or the ability to complete an Insight', () => {
    const { document } = dashboard('?series=rent-index-de-office-a');
    button(document, 'Add series').click();
    button(document, 'Economic indicators').click();
    const cpiRow = document.querySelector<HTMLButtonElement>('[data-add="cpi"]')!;
    const gdpRow = document.querySelector('[data-add="gdp-real"]')!;

    button(document, 'Link available').click();
    expect(gdpRow.closest('[hidden]')).toBeNull();
    const insightFilter = button(document, 'Completes an Insight');
    insightFilter.click();
    expect(gdpRow.closest('[hidden]')).not.toBeNull();
    expect(cpiRow.closest('[hidden]')).toBeNull();

    cpiRow.focus();
    cpiRow.click();
    expect(gdpRow.closest('[hidden]')).toBeNull();
    expect(cpiRow.closest('[hidden]')).not.toBeNull();
    expect(document.activeElement).toBe(insightFilter);
  });

  it('keeps the compact indicator scope and selected count in sync', () => {
    const window = dashboard('?series=rent-index-de-office-a');
    const { document } = window;
    button(document, 'Add series').click();
    button(document, 'Economic indicators').click();
    const scope = document.querySelector<HTMLSelectElement>('[data-related-select]')!;
    const count = document.querySelector('[data-picker-count]')!;
    const visible = (id: string) => !document.querySelector(`[data-add="${id}"]`)?.closest('[hidden]');
    const choose = (mode: string) => {
      scope.value = mode;
      scope.dispatchEvent(new window.Event('change'));
    };
    expect(Array.from(scope.options, (option) => option.textContent)).toEqual([
      'Related to your selection', 'Link available', 'Completes an Insight', 'All economic indicators',
    ]);
    expect(scope.value).toBe('related');
    expect(count.textContent).toBe('Selected: 1');
    choose('link');
    expect(visible('gdp-real')).toBe(true);
    choose('insight');
    expect(visible('gdp-real')).toBe(false);
    expect(visible('cpi')).toBe(true);
    choose('all');
    expect(visible('oecd-confidence-retail')).toBe(true);
    button(document, 'Related to your selection').click();
    expect(scope.value).toBe('related');
    document.querySelector<HTMLButtonElement>('[data-add="cpi"]')!.click();
    expect(count.textContent).toBe('Selected: 2');
    document.querySelector<HTMLButtonElement>('[data-remove="cpi"]')!.click();
    expect(count.textContent).toBe('Selected: 1');
  });

  it('matches exact Insight inputs and keeps unpublished Link pairs visible', () => {
    const { document } = dashboard('?series=rent-index-de-office-a,price-index-de-office-a,gdp-real,construction-completions-office@09,construction-completions-office@11');
    expect(titles(document).slice(-2).join(' ')).toMatch(/Bavaria.*Berlin/);
    expect(document.querySelector('main a[href="/en/insights#g"]')?.textContent).toBe('Ratio of office prices to office rents');
    expect(document.querySelector('main a[href="/en/insights#i"]')).toBeNull();
    const gaps = Array.from(document.querySelectorAll('main td')).filter((cell) => cell.textContent?.includes('No published Link for this pair.'));
    expect(gaps.map((cell) => cell.closest('tr')?.querySelector('th')?.textContent).join(' ')).toMatch(/Bavaria.*Berlin/);
    const inflation = document.querySelector<HTMLButtonElement>('button[data-add="cpi"]')!;
    inflation.click();
    expect(document.querySelector('main a[href="/en/insights#i"]')?.textContent).toBe('Spread of real office rent growth over real GDP growth');
  });

  it.each(['en', 'de'])('identifies the source of otherwise identical construction series in %s', (lang) => {
    const { document } = dashboard('?series=construction-permits-office,construction-bbk-permits-office,cpi', undefined, lang);
    const options = Array.from(document.querySelectorAll('button[data-add$="permits-office"]')).map((option) => option.textContent);
    expect(options.join(' ')).toMatch(/Destatis.*Bundesbank/);
    expect(titles(document).slice(0, 2).join(' ')).toMatch(/Destatis.*Bundesbank/);
    expect(document.querySelector('[data-link-results]')?.textContent).toMatch(/Destatis.*Bundesbank/s);
    const remove = Array.from(document.querySelectorAll('[data-remove]')).map((button) => button.getAttribute('aria-label'));
    expect(remove.slice(0, 2).join(' ')).toMatch(/Destatis.*Bundesbank/);
  });

  it('copies an ordered selection, excluding unrelated URL data, and carries it to the other language', async () => {
    let copied = '';
    const { document } = dashboard('?series=cpi,rent-index-de-office-a,cpi&ref=other#main', (window) => {
      Object.defineProperty(window.navigator, 'clipboard', { value: { writeText: async (text: string) => { copied = text; } } });
    });
    expect(titles(document)).toEqual([cpi, rent]);
    button(document, 'Copy dashboard link').click();
    await Promise.resolve();
    expect(copied).toBe('https://example.test/en/my-dashboard?series=cpi%2Crent-index-de-office-a');
    expect(titles(dashboard(new URL(copied).search).document)).toEqual([cpi, rent]);
    const switchUrl = new URL(document.querySelector<HTMLAnchorElement>('a[hreflang="de"]')!.href);
    expect(switchUrl.pathname).toBe('/de/mein-dashboard');
    const german = dashboard(switchUrl.search, undefined, 'de').document;
    expect(titles(german).join(' ')).toMatch(/Verbraucherpreisindex.*Mietindex/);
  });

  it('opens a shared selection without replacing the saved one until a reader edits', () => {
    const fresh = dashboard();
    button(fresh.document, 'Try an example').click();
    const saved = fresh.localStorage.getItem('my-dashboard')!;
    const restore = (window: JSDOM['window']) => window.localStorage.setItem('my-dashboard', saved);
    expect(titles(dashboard('', restore).document)).toEqual([rent, cpi]);
    const shared = dashboard('?series=cpi,retired-series', restore);
    expect(titles(shared.document)).toEqual([cpi]);
    expect(shared.document.querySelector('[data-dashboard-warning]')?.textContent).toContain('Some series could not be restored');
    expect(shared.localStorage.getItem('my-dashboard')).toBe(saved);
    shared.document.querySelector<HTMLButtonElement>(`button[aria-label="Remove ${cpi}"]`)!.click();
    expect(shared.localStorage.getItem('my-dashboard')).toBe('[]');
    expect(shared.location.search).toBe('?series=');
  });

  it('preserves a selection when browser storage and clipboard access are unavailable', async () => {
    const { document } = dashboard('?series=cpi', (window) => {
      Object.defineProperty(window, 'localStorage', { get() { throw new window.DOMException('Blocked', 'SecurityError'); } });
    });
    document.querySelector<HTMLButtonElement>('button[data-add="rent-index-de-office-a"]')!.click();
    expect(titles(document)).toEqual([cpi, rent]);
    expect(document.querySelector('[data-dashboard-warning]')?.textContent).toContain('browser could not save');
    button(document, 'Copy dashboard link').click();
    await Promise.resolve();
    const field = document.querySelector<HTMLInputElement>('input[type="url"]')!;
    expect(field.parentElement?.hidden).toBe(false);
    expect(field.value).toContain('?series=cpi%2Crent-index-de-office-a');
    expect(document.activeElement).toBe(field);
  });
});
