import { fmt, t } from './i18n';
import { insightsPage } from './insights';
import { KPIS, liveViews, viewHref, type Kpi } from './kpis';
import { INDICATORS, indicatorSeries, linkResult, viewLinks } from './links';
import { loadManifest } from './manifest';
import { nominalLinkNote } from './notes';
import { linkCellAt } from './pages';
import { getSeries, type Series } from './series';
import type { Lang } from './routes';

export type DashboardLink = { text: string; href?: string; shade?: string; share?: number; chance?: string; note?: string };
export type DashboardSeries = { series: Series; segment?: string; geo: string; links: Record<string, DashboardLink> };
type DashboardKpiSeries = DashboardSeries & { topic: Kpi['page'] };

const seriesId = (key: string, land?: string) => land ? `${key}@${land}` : key;

export function dashboardPage(lang: Lang) {
  const live = loadManifest(false);
  const publicKeys = new Set(live.map((entry) => entry.key));
  const kpis = new Map<string, DashboardKpiSeries>();
  const indicatorKeys = new Set(INDICATORS.flatMap((name) => KPIS.flatMap((kpi) =>
    kpi.views.map((view) => indicatorSeries(name, view.segment, view.series[0].key)))).filter((key) => publicKeys.has(key)));
  const indicators = new Map(Array.from(indicatorKeys, (key): [string, DashboardSeries] => [key, {
    series: getSeries(key), geo: 'germany', links: {},
  }]));

  for (const kpi of KPIS) {
    for (const view of liveViews(kpi, live)) {
      for (const { key, land, alt } of view.series) {
        const id = seriesId(key, land);
        if (!kpis.has(id)) kpis.set(id, { series: getSeries(key, land), segment: view.segment, geo: view.geo, topic: kpi.page, links: {} });
        if (alt && !kpis.has(alt)) kpis.set(alt, { series: getSeries(alt), segment: view.segment, geo: view.geo, topic: kpi.page, links: {} });
      }
      for (const pair of viewLinks(view, live)) {
        const { series, links } = kpis.get(seriesId(pair.kpi, pair.land))!;
        if (links[pair.indicator]) continue;
        const indicator = indicators.get(pair.indicator)!.series;
        const result = linkResult(series, indicator);
        const years = pair.preset ? 1 : 0;
        const { rho, n, noise, heat } = linkCellAt(result, series.freq, years);
        const note = nominalLinkNote(series, indicator, lang);
        if (rho === null) {
          const key = result.shown ? 'links.cell.not_shown' : result.reason === 'constant' ? 'link.not_shown.constant' : 'link.not_shown';
          links[pair.indicator] = { text: t(lang, key, { n: fmt(lang, n) }), note };
          continue;
        }
        links[pair.indicator] = {
          href: `${viewHref(kpi, view, lang)}#${pair.id}`,
          text: t(lang, 'dashboard.link_result', { rho: fmt(lang, rho, { maximumFractionDigits: 2 }), shift: t(lang, `links.lag.${years}`), n: fmt(lang, n) }),
          shade: noise ? 'chance' : heat?.side, share: heat?.share,
          chance: noise ? t(lang, 'links.cell.noise') : undefined, note,
        };
      }
    }
  }

  const insights = insightsPage().flatMap(({ entry, result }) => {
    const ids = entry.series.map((input) => input.key);
    return result.shown && ids.every((id) => kpis.has(id) || indicators.has(id)) ? [{ entry, result, ids }] : [];
  });
  return { kpis, indicators, insights };
}
