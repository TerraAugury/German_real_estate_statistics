# My Dashboard

**Status:** done

## Problem Statement

Readers following German commercial real estate can look up individual Real estate KPIs, browse the Links overview and read curated Insights. To follow a particular set of series, they have to reconstruct the same view across several pages. The Links overview also uses representative Real estate KPI views, so its rows can differ from the exact Segment, geography or frequency a reader follows.

## Solution

Add **My Dashboard** to the English and German site navigation beside **Links** and **Insights**. Readers choose the public Real estate KPIs and Economic indicators they want to follow. The dashboard shows the latest observations and trends, the published Links between the selected series and the curated Insights that use them. One selection is saved in the browser and can be shared by URL.

The first visit starts with **Add series** and **Try an example**. **Office rents and inflation** adds the annual office rent index for Germany and the German consumer price index. It shows the individual series, their published Link when available and the **Real growth of office rents** Insight when shown.

## User Stories

1. As a returning reader, I want My Dashboard in the main navigation, so that I can reach my selection from any page.
2. As a first-time reader, I want an empty dashboard with a clear Add series action, so that I can start with my own research question.
3. As a first-time reader, I want an office rents and inflation example, so that I can see how a series, a Link and an Insight fit together.
4. As a property analyst, I want to browse Real estate KPIs and Economic indicators in separate groups, so that I can find both sides of my comparison.
5. As a reader who knows the series I want, I want to search by its displayed name, so that I can add it quickly.
6. As a property analyst, I want the picker to identify Segment, geography and frequency where applicable, so that I can distinguish similar series.
7. As a reader, I want to see which series I have already added, so that I avoid duplicate rows.
8. As a returning reader, I want to remove a series, so that I can keep the dashboard relevant as my research changes.
9. As a market watcher, I want each series to show its latest value, unit and observation period, so that I can tell exactly what the number describes.
10. As a market watcher, I want a small trend chart for each series, so that I can scan how it has moved over time.
11. As a researcher, I want a Citation line and applicable Notes, so that I can verify provenance and see scope or data quality limitations.
12. As a property analyst, I want a Links table scoped to my selected series, so that I can scan the published co-movement for my research question.
13. As a property analyst, I want each available Link to show the rank correlation, timing shift and number of periods compared, so that I can interpret the coefficient in context.
14. As a researcher, I want each available result to open the full Link for the exact pair, so that I can inspect its overlay, compared period and lag profile.
15. As a researcher, I want a clear reason when a pair has no published Link or too few paired observations, so that I can understand the gap.
16. As a reader with only one kind of series selected, I want guidance on what to add to see Links, so that I can complete my selection.
17. As a reader following office prices and office rents, I want the matching price-to-rent Insight, so that I can see context even when I selected only Real estate KPIs.
18. As a reader following real office rent growth and GDP, I want the Insight to match only when my selection includes the exact series it uses, including inflation, so that I can see where its reading comes from.
19. As a reader, I want to know when no curated Insight matches my selection, so that I can tell whether there is more to read.
20. As a returning reader, I want my selection restored in the same browser, so that I can check for new data without setting up the dashboard again.
21. As an analyst, I want to copy a dashboard link, so that I can send the same selection to a colleague or reopen it on another device.
22. As the recipient of a dashboard link, I want to open the sender's selection even if I have a saved dashboard, so that we can discuss the same series.
23. As the recipient of an older dashboard link, I want to keep the series that are still available and see a message about those that could not be restored, so that I can still use the dashboard.
24. As a reader switching languages, I want to keep the same selection and see localized names, numbers and dates, so that I can continue the same analysis in either language.
25. As a reader on a phone, I want the selected series and their Links to read comfortably in one column, so that I can review them without horizontal scrolling.
26. As a keyboard or screen reader user, I want to search, add, remove and open results with clear labels and status feedback, so that I can work independently.

## Implementation Decisions

- **One page.** Use the existing localized static site and add one dashboard entry beside Links and Insights. Keep the selection, Links and Insights on the same page, in that order. Present the picker on demand. The example is opt-in from the empty state.
- **Exact series.** Build the catalogue from public series the existing site can display. Use stable, language-independent identifiers that distinguish regional variants even when they share a series key. Use official titles and show Segment, geography, including City class where relevant, and frequency as needed. Use one row per series in selection order. Adding or removing a series immediately updates the dashboard.
- **Series rows.** Use existing latest-value formatting, sparklines, Citation lines and Notes. Show each series' own latest period and unit. Keep the source with the figure. If the selected series has no current observation, give its state in words and preserve the row when the series is still public.
- **Published Links.** Use the exact series on each axis. Reuse the existing public Link result and its existing preset for the pair. Show the rank correlation of changes, timing shift and number of paired periods. Carry over the existing interpretation cues for chance ranges and nominal series where applicable. Open the canonical Link detail for that pair. A different lead series, geographic variant or frequency cannot stand in for the selected one. Distinguish a pair outside published Link coverage from a published pair with too little overlapping data. With just one series group selected, explain which other group is needed.
- **Curated Insights.** Show public Insights with a published reading when all of their exact input series are selected, including any reference, deflator or additional Real estate KPI. Extra series on the dashboard are fine. Keep editorial order and point to the original Insight section using its published title and reading. Use the existing verdict wording if a verdict is shown. Explain when no curated Insight matches.
- **Browser state and sharing.** Save one selection in the browser. A shared URL carries ordered series identifiers and opens that selection, using the current site data. Opening a URL by itself leaves the recipient's saved selection intact. An explicit edit saves the resulting selection. Preserve the active selection on language switch. Deduplicate identifiers, validate them against the current public catalogue and tell the reader if any requested series could not be restored. Keep valid entries, including when storage is unavailable, and give actionable feedback if copying fails.
- **Visual hierarchy.** Use left-aligned series names and readings and aligned numeric columns. Use IBM Plex Sans for text and IBM Plex Sans Condensed for values. Use the existing light palette of cool gray `#F3F5F6`, white `#FFFFFF`, ink `#17202A`, rules `#D3D9DF` and blue `#1F4E79`, with the corresponding dark tokens. The live Links table is the visual focus when a reader adds a series. Use labeled pair rows on narrow screens. Preserve visible focus, readable contrast and status feedback in words. Keep both language versions in the existing German review workflow.

## Testing Decisions

- Use the **public dashboard page** as the primary testing seam. Assert what readers see and can do through the localized built routes. The existing built Links page and Insights index tests are prior art for checking rendered results, anchor destinations and matching text against public data. Reuse existing Link and Insight calculation tests for the underlying math.
- Start with a fresh browser, try the example, and build a separate selection through the picker. Cover exact variants, duplicate prevention, removing a series, single-group guidance, value and source presentation, exact Link destinations, insufficient overlap, uncovered pairs, and Insights with two Real estate KPIs or a required third input. Check that a partial match gives the expected empty state.
- Reload the page, then open a copied URL in a fresh browser and in a browser with a different saved selection. Verify URL precedence, the saved selection on subsequent direct navigation, language switching, and graceful recovery when a saved or shared series is no longer public. Check the production catalogue for Provisional series and verify that an old URL cannot restore them.
- Use a browser check for keyboard operation, status feedback, storage and clipboard behavior, and responsive rendering of the bilingual page in both color schemes. Keep assertions focused on the outcome for the reader.

## Out of Scope

- Multiple saved dashboards, accounts, cross-device sync, collaborative editing, scheduled reports, exports and custom chart layouts.
- Expanding Link coverage, exposing unpublished series, adding Link calculation controls, or changing existing presets, transformations and minimum observation rules.
- Generating new Insights for arbitrary combinations, forecasts or causal interpretations.

## Further Notes

- The example uses the annual office rent index for **Germany**, the exact series in the curated rent Insight. Its monthly CPI series retains its published frequency and period in the dashboard. The Link uses the site's existing alignment and comparison rules.
- A copied URL is a selection, rather than a dated snapshot. Series values, Notes and available comparisons may change as the site refreshes.
