# Final implementation design: rental explorer web app (React SPA on Supabase)

> **Amendments (decided after this design was written; they take precedence over the body)**
>
> 1. **Interface language is English.** All UI copy lives in `src/i18n/en.ts` (not `es.ts`). The
>    Spanish labels in the wireframes, filter tables and design brief below show layout and meaning
>    only; write them in English. Numbers, prices and dates keep Chilean formatting (`es-CL`):
>    `$1.866.000`, `UF 45,00`, `70 m²`, `04-12-2026`.
> 2. **The tools come before milestone 0**: Node.js 26 LTS and this document.
> 3. **Optional data cleanup (ask the user first):** 201 listings are marked delisted only because
>    the search bounding box was narrowed (commit `dd84827`), not because they left the portal.
>    They can be deleted, with their pictures, so that "delisted" keeps a single meaning.
> 4. **Hosting is confirmed:** Vercel Hobby, repository under a personal GitHub account.
> 5. **The Python files moved (2026-12-04).** Wherever the body names a Python file or command:
>    - `database.py`, `scraper.py`, `listing_details.py`, `exchange_rates.py` are now modules of
>      the package in `src/portal_inmobiliario/` (`from portal_inmobiliario.database import ...`).
>    - `fetch_data.py`, `migrate.py`, `verify_db.py`, `export_user_state.py` are now in `scripts/`
>      and run as `python scripts/migrate.py`. `python exchange_rates.py` is now
>      `python -m portal_inmobiliario.exchange_rates`.
>    - `pip install -r requirements.txt` also installs the package in editable mode.
> 6. **Added after the design:** zoning blocks. Table `geo_locations` (loaded from `data/geo/` by
>    `scripts/import_geo_data.py`), column `property_data.location_id` (set by `locations.py` in
>    the daily run) and migration 006. No view or web feature reads them yet. Also,
>    `check_rates_fresh` covers the dollar as well as the UF.
> 7. **The scheduled run is paused (2026-12-04).** Portal Inmobiliario answers GitHub-hosted
>    runners with a verification page instead of listings, so the pipeline is run by hand from
>    a home connection until it moves to a self-hosted runner. For the web app this means the
>    data is as fresh as the last manual run: the sync time in the header and the stale-data
>    banner are what tell the user. A stale exchange rate no longer produces a GitHub failure
>    email; it only fails the manual run.
>    **Scheduled again on 2026-12-05**, on GitHub's own runners: the requests to the portal go
>    out with a browser's fingerprint (curl_cffi), through a proxy whose address is the secret
>    `PORTAL_PROXY_URL`, and every URL gets several attempts
>    (`src/portal_inmobiliario/portal_client.py`). A failed run sends GitHub's email again.
> 8. **Milestone 4 as built (2026-12-04).** Where the scaffold differs from sections 4.1 and 6; every
>    point was checked against the installed versions:
>    - Left out to keep the workspace lean: `.nvmrc` (CI reads `engines.node` from
>      `web/package.json`) and `web/README.md` (the root README has the web commands). `.env.mock`,
>      `vercel.json` and `scripts/make-fixtures.ts` arrive with the milestone that needs them, and a
>      package from the pin table is installed in the milestone that first uses it.
>    - shadcn CLI 4.24.0: style `radix-nova` (`--base radix --preset nova`). It installs the `cn`
>      package instead of `clsx` and `tailwind-merge`; components and app code import `cn` from
>      `cn`, so there is no `lib/utils.ts`. Init also installed `class-variance-authority` 0.7.1,
>      `radix-ui` 1.8.1, `lucide-react` 1.87.0 and `tw-animate-css` 1.4.0: keep them even while
>      nothing imports them, because `shadcn add` does not reinstall them. Its own stylesheet was
>      inlined with `shadcn eject` into `src/shadcn.css`, so the `shadcn` package is not a dependency. No font
>      package; the `.dark` block was removed and `@custom-variant dark` kept. The root
>      `tsconfig.json` declares `paths` as well, because the CLI reads only that file.
>    - Type packages: `@types/react-dom` 19.3.0 added; `@types/node` 26.6.11, `@types/react` 19.3.3.
>    - Biome 2.6: `preset: "recommended"`, ignores in folder form (`!dist`), `vcs.root: ".."`, the
>      boundaries written as `patterns`, warnings fail (`--error-on-warnings`), and the mock boundary
>      allows `api/index.ts` and `api/mockApi.ts`.
>    - `scripts/check-bundle.mjs` matches `sb_secret_` only when key characters follow it, because
>      supabase-js itself contains the bare prefix.
>    - `lib/format.ts`: Intl draws the digits only; the minus sign, the space before `%`, the compact
>      `M` and the month names are written by hand, because Intl's es-CL output differs from the
>      table in 4.15. `formatCompactPrice` takes `'clp' | 'uf'`, the display currencies.
>    - Playwright: the `phone` project is `devices['Pixel 7']` (412×839); `tsconfig.node.json`
>      includes `DOM`; `index.html` declares an empty icon so no favicon request fails. The smoke
>      spec also fails on a failed request, because `vite preview` answers a missing file with
>      `index.html` and status 200; `preview` uses `--strictPort`.
>    - `<html lang="en">` (section 4.15 said `es-CL`): the copy is English; `LOCALE = 'es-CL'`
>      applies only to numbers and dates in `lib/format.ts`.
> 9. **Milestone 5 as built (2026-12-04).** Where the walking skeleton differs from 4.2, 4.4, 4.13
>    and 7, after an independent review:
>    - Paging is keyset, not offsets: `fetchActiveListingsPage(afterId, limit)` sends
>      `.gt('id', afterId).order('id').limit(limit)`, and pages are read one after another. With
>      offsets, a sync commit between two requests (delistings plus new listings in one
>      transaction) can push unchanged rows past the page already read, and the count check does
>      not notice when the numbers balance. The count check with one retry stays as a backstop.
>    - The `Api` interface holds only the methods milestone 5 uses; later milestones add theirs.
>      `ApiError` declares its `code` field explicitly (`erasableSyntaxOnly` forbids parameter
>      properties).
>    - Sign-out uses `scope: 'local'`, so a phone stays signed in when the computer signs out.
>      supabase-js removes the local session before calling the server, so `queryClient.clear()`
>      runs in `AuthProvider` whenever a signed-in session ends or changes user, not in the
>      sign-out handler.
>    - `lib/env.ts` validates the two variables at startup (an https origin, a key starting
>      `sb_publishable_`, an explicit error for a secret key); a bad `web/.env.local` shows a
>      startup message instead of a blank page.
>    - `data/coverUrls.ts` signs one cover per query for now; the batched cache with
>      `localStorage` is milestone 8. No `queryKeys.ts` yet.
>    - `vercel.json` adds `"buildCommand": "npm run build && npm run check:bundle"`, so a leaked
>      secret fails the deployment, and `check-bundle.mjs` also rejects any JWT.
>    - Vercel deploys production from `main` (Root Directory `web`); `web-app` is merged into
>      `main` after each milestone. Production: https://portal-inmobiliario-five.vercel.app/
> 10. **Milestone 6 as built (2026-12-04).** Where mock mode and the URL skeleton differ from 4.2,
>     4.5, 4.6 and 6, after an independent review:
>     - Mock mode is chosen by the Vite mode (`import.meta.env.MODE === 'mock'`), not by
>       `VITE_USE_MOCKS`, so there is no `.env.mock`.
>     - No `scripts/make-fixtures.ts`, no fixture JSON and no `public/mock/` pictures. The seeded
>       generator `src/mocks/generate.ts` builds the 1,200 synthetic listings in the browser, and
>       mock covers are inline SVG data URLs. `generate.test.ts` checks the rows against the real
>       schemas and the required cases (all of them among the 1,180 active rows).
>     - `check-bundle.mjs` fails a normal build that contains the mock data (its fixed UF value),
>       the demo account or `__test`; `api/index.ts` may import `./mockApi` dynamically but
>       nothing under `mocks/`.
>     - `__test.whenIdle()` resolves once the listings have loaded and nothing is pending, so it
>       is called after signing in. The map helpers arrive with the map.
>     - Closing the panel goes back over the history entry that opening pushed (one Back or one
>       Close always returns to the list; no duplicate entry), and replaces it only when the panel
>       was opened by a deep link. A blank `?id=` or `?loc=` counts as absent.
> 11. **Owner decisions on 2026-12-04 that change sections 4.5 to 4.8 and 6:**
>     - **Pages of 100.** Every active listing is still loaded at once (two requests, about
>       210 kB), and filters, the map and the statistics use the whole filtered set. The list and
>       the table show at most 100 listings per page (`LIST_PAGE_SIZE`), with Previous and Next;
>       the page is the URL key `p` (default 1, history push) and returns to 1 when a filter or
>       the sort changes. Selecting a listing that is on another page opens its detail and moves
>       the list to that page. Row virtualization is dropped: `@tanstack/react-virtual` is not
>       installed, and `useGridKeyboard` works on the rows of the page.
>     - **Clustered map.** Zoomed out, nearby locations merge into circles that show how many
>       listings they hold; zooming in or clicking a cluster splits it down to single buildings.
>       Counts follow the filters. This replaces "one circle per location at every zoom" in 4.6;
>       the layer and feature-state details are settled in milestone 7.
>     - **Filter by an area drawn on the map.** New filter: the owner draws a shape on the map and
>       only listings inside it pass. It joins the filters milestone (10), with its own URL key.
>       Any drawing package outside the pin table needs the owner's approval first.
> 12. **Milestone 7 as built (2026-12-04).** Where the map base differs from 4.6 and 6, after an
>     independent review:
>     - The `locations` source is clustered (`clusterMaxZoom` 14, so every location is its own
>       marker from zoom 15; `clusterProperties.listings` sums the `count` of the members). Layers,
>       bottom to top: `loc-hit`, `loc-circles`, `loc-count`, `loc-price`, `clusters`,
>       `cluster-count`. Clicking a cluster eases to `getClusterExpansionZoom`; clicking a location
>       selects its listing (`id`) or, with several, the location (`loc`).
>     - Clicks query the map at click time (`map.queryRenderedFeatures(event.point)`), because
>       react-map-gl hands the click the features of the last mouse move, and pick the location
>       nearest to the click, because the hit circles of close buildings overlap.
>     - The fallback style is used only when the style document itself does not arrive (tracked
>       with `onStyleData`); a failed tile or sprite is only logged. A map that cannot be created
>       (no WebGL2) or whose code cannot be downloaded (`app/ErrorBoundary.tsx`) shows a message
>       in the map area and the rest of the app keeps working.
>     - Hover and selection highlight (milestone 8) cannot rely on feature-state alone: a hovered
>       or selected location may be inside a cluster.
>     - `__test` has `map`, `whenIdle()` (also waits for the map's own `idle` event, so labels
>       are placed) and `featureCount()`. `features/map/mapInstance.ts` holds the live map for
>       code outside React.
>     - E2E: every spec imports `test` from `tests/e2e/helpers.ts`, which serves the base map
>       from `tests/e2e/assets/` (a blank style and the 0-255 glyph ranges of Noto Sans Regular
>       and Bold). The design's `data` spec is `map.spec.ts`. Mock data: 1,180 active listings at
>       1,132 locations.
>     - Interim layout until the side panel (milestone 8): the map on top, the selection and the
>       paged table below.
> 13. **Owner requests on 2026-12-04, built right after milestone 7:**
>     - **Prices in pesos.** Every price is shown in CLP (`price_clp` of `listings_v`, converted
>       with the day's UF or dollar). A listing published in UF or dollars keeps its published
>       price next to it in small type; without a rate only the published price shows. The rule is
>       `domain/price.ts` (`displayPrice`), rendered by `components/PriceText.tsx`. The CLP | UF
>       switch of sections 4.5 and 5 (`cur` key) is not built unless the owner asks for it.
>     - **Search area outline.** Each pipeline run saves the rectangle it searched in
>       `search_runs` (defined in `database.py`, written by `scripts/fetch_data.py` in the same
>       transaction as the listings; read access for `authenticated` in migration 007). The app
>       reads the latest row (`api.fetchSearchArea`, `data/searchArea.ts`) and the map draws it
>       as a dashed line under the markers (source `search-area`, layer `search-area-outline`),
>       with a caption. The first view frames the area and every listing. No row yet, or a
>       failed read, means no outline.
> 14. **Milestone 8 as built (2026-12-04).** Where hover and selection differ from 4.5, 4.6, 4.9,
>     4.14, 4.17 and 5:
>     - **Layout.** From 768 px the map fills the left and a 420 px side panel the right, inside
>       one screen (the panel scrolls, the page does not). The panel shows the results, 100 cards
>       per page; a selected building (`GroupPanel`) or listing (`DetailPanel`) covers them, and
>       the list stays mounted underneath, so it keeps its scroll position. Below 768 px the panel
>       sits under the map and the page scrolls, until the phone layout (milestone 11). The
>       interim table of milestones 5 to 7 is gone; the table view is milestone 12.
>     - **Highlight.** The hovered and the selected location are drawn from their own unclustered
>       source `highlight` (layers `loc-active`, `loc-active-count`) as filled markers above the
>       clusters, by `features/map/Highlight.tsx`, the only map component that re-renders on
>       hover. There is no feature-state and no `useMapHighlight`. It adds its source only once
>       the markers' layers exist (layers are drawn in the order they were added, and this
>       component redraws on its own). Selecting pans, and never zooms, only when the marker is
>       outside the view or within 40 px of its edge. The rule "zoom to 14 when a group opens"
>       is dropped: the highlight shows at any zoom.
>     - **Hover.** `state/uiStore.ts` holds `hover` and `activeRowId`. The map sets the hover in
>       `onMouseMove` (only on a device that hovers) and clears it in `onMouseOut` and
>       `onMoveStart`. Rows set it through `app/useRowHover.ts`, only when the pointer really
>       moved; keyboard focus on a row counts as hover. A row clears only its own hover
>       (`clearRowHoverOf`): the "pointer left" of a row that scrolled away arrives late, after
>       the keyboard may have moved on. A row that is removed or hidden under the pointer
>       clears its own hover too.
>     - **Popup.** `HoverPopup` is remounted per marker (`key`), so MapLibre picks its side with
>       the final content. From a row it is a one-line label, and only when the marker is on
>       screen. The pointer goes through it to the map (`pointer-events: none` on MapLibre's
>       content box, which turns them back on by itself).
>     - **Keyboard.** Rows are native buttons with a roving tabindex (`app/listKeyboard.ts`), not
>       `role="grid"` with `aria-activedescendant`: without virtualization, focus can sit on the
>       row itself. Esc closes the panel (from a listing opened in a building, it goes back to
>       the building).
>     - **Focus.** `SidePanel` places the focus again whenever what it shows changes kind
>       (results, building, listing), because the control that had it is gone: on the panel
>       when it opens, on the listing's row when going back to its building or to the results,
>       and, when that listing is on another page of the results, on the row the keyboard
>       started from. Previous, Next and the pager are `aria-disabled`, not `disabled`, so the
>       button pressed on the last item keeps the focus. `index.css` gives every control a
>       `:focus-visible` outline; a component that draws its own ring adds `outline-none`. A
>       skip link past the map is left for milestone 17.
>     - **Selection and pages.** Closing the panel returns to the list as it was. The list page
>       does not follow Previous and Next of the detail panel; this replaces "moves the list to
>       that page" in amendment 11.
>     - **Detail panel (basic).** Cover, title, id, link to the portal, price in pesos with the
>       published price and the rate used, badges New and Furnished, facts, a link to the other
>       listings of the building, coordinates and a Google Maps link (links that leave the app
>       carry an icon and "(opens in a new tab)" for screen readers). A listing without a
>       picture shows a crossed-out picture icon, not the grey box of "loading". The copy
>       button, the price drop badge, the history, notes and favourites arrive with their
>       milestones.
>     - **Cover URLs.** `data/coverUrls.tsx`: `CoverUrlsProvider` signs every cover after the
>       listings load (the Api sends 500 paths per request), keeps the URLs in memory and in
>       `localStorage` under `pi:cover-urls:v1:<mode>:<user id>`, reuses those with more than 12
>       hours left, and signs a path again, once, when its picture fails to load (a path the
>       server no longer signs loses its entry). The saved URLs show at once and stay if signing
>       the new ones fails; the query is tried again when the window gets the focus back. The
>       saved URLs are removed whenever the app is signed out, and an answer that arrives after
>       the sign-out is not saved. On real data: 1,996 covers in 4 requests of
>       about 300 ms each, and a reload signs nothing. Sending the 4 requests together was tried
>       and took just as long.
>     - **Test hook.** `screenPoint`, `hoverLocation` and `clickLocation` exist; synthetic mouse
>       events on the canvas do drive MapLibre, which settles item 11 of Appendix B. The specs
>       are `map-hover` (desktop only: a finger does not hover) and `selection`.
>     - **Scroll.** A building's list and a listing's details are new elements per building and
>       per listing (`key`), so each starts at its top.
>     - **For milestones 13 and 15.** A row is one `<button>`, and a button cannot hold other
>       buttons: the favourite, discard and compare buttons of wireframe 5.1 need the card to
>       become a container with the row button and those buttons side by side.
>     - `zustand` 5.1.0 is installed.
> 15. **Milestone 9 as built (2026-12-04).** The design direction, where it settles or changes
>     5.1, 5.3 and the brief in 5.7:
>     - **Direction.** The app continues the map sheet: paper surfaces, blue-black ink for the
>       data, cool hairlines for structure, and one colour, copper, for the listing that is
>       pointed at or open. The same copper is on its marker, on the left edge of its row, on the
>       keyboard focus and on the dot next to whatever names that point (the app's name, a
>       building's title, a listing's coordinates). No other colour is used until data needs it
>       (the price scale, the favourite, a price drop).
>     - **Tokens.** `src/index.css` holds the palette in hex under `:root` (`--paper`, `--wash`,
>       `--wash-deep`, `--hairline`, `--rule`, `--ink`, `--ink-soft`, `--ink-faint`, `--copper`,
>       `--slate`, `--brick`) and maps the shadcn names to it. Two Tailwind colours are added:
>       `highlight` (copper) and `foreground-soft` (the middle ink). Text is one of three inks;
>       the faintest keeps 4.5:1 on the hover wash. Radius is 6 px (`--radius: 0.375rem`).
>     - **Depth.** Hairlines only. The one shadow, `shadow-overlay`, is for what floats over the
>       map: the popup, the caption and the zoom buttons (`features/map/map.css`).
>     - **Type.** The interface font of the device (Segoe UI Variable first), no font package: it
>       is drawn for 12 and 13 px, and a private tool has no brand to carry. `text-xs` is 12 px
>       (the minimum), `text-sm` 13 px (dense text), `text-md` 15 px (the price in a row, a
>       panel's title); the price in the detail panel is 24 px. Ids and coordinates are monospace.
>     - **Map.** A listing is a slate dot with a paper edge. A cluster is a paper disc with an
>       ink ring and ink figures, lighter than the dots because it is a sum, not a listing. The
>       hovered marker is copper; the selected one is copper with an ink ring. MapLibre cannot
>       read CSS variables, so `MAP_COLORS` in `layers.ts` repeats four colours of the palette
>       and `layers.test.ts` fails when the two files disagree (Vitest runs with `css: true` so
>       a test can read the stylesheet).
>     - **Row.** Three lines next to an 80×60 cover: the price with its published price, and the
>       price per m² at the right edge, so both can be compared down the list; the facts and
>       the age; the portal's title and the badges. The hovered row has the hover wash and a
>       3 px copper edge. This replaces the card of wireframe 5.1.
>     - **Detail panel.** The facts are a ruled sheet, one fact per line, label on the left and
>       value at the right edge (wireframe 5.3 had two columns).
>     - **Header.** One 44 px line: mark and name, the day's rates, the account. Below 768 px
>       the rates go to a second line; the email shows from 1024 px.
>     - **Components.** `Button` and `Badge` come from the shadcn registry
>       (`components/ui/`), adapted: `aria-disabled` behaves like `disabled` for the pointer and
>       dims the button's contents (not the element, whose focus outline must stay at full
>       strength), transitions name their properties, and a badge is a small tag, not a pill.
>       `components/MarkerDot.tsx` is the selected marker as an element.
>     - **Focus.** One indicator everywhere: the 2 px copper outline of `index.css`. `Button`
>       no longer draws a ring of its own; the map's zoom buttons get the same outline from
>       `map.css` (MapLibre's stylesheet hides it otherwise); a row draws it inset.
>     - **Accessibility, from the review of this milestone.** The side panel is a labelled
>       region (`<section aria-label="Listings">`), not the `complementary` landmark of 4.17: it
>       is the main content and sits inside `<main>`. The count of results is its `<h2>`. Map
>       labels are 12 px, the minimum of the type scale. The login fields are 16 px on touch
>       screens (a phone zooms into a smaller field). The login button uses `aria-disabled`
>       while it submits. Links in the map's attribution are underlined. The rates line keeps
>       its place while the rates load.
>     - **Left for their milestones:** 44 px touch targets and the phone layout (11), the
>       filter bar (10), the table row (12), the legend (14), the compare dialog (15), and the
>       full pass over loading, empty and error states (17).
> 16. **Milestone 10 as built (2026-12-05).** Where the filters differ from 4.5, 4.8, 5.1 and
>     5.6:
>     - **URL keys.** `q`, `pmin`, `pmax`, `beds` (`2,3`), `baths`, `amin`, `amax`, `ppmin`,
>       `ppmax`, `furn` (`yes` or `no`), `age`, `outl`, `zone`, and `sort`
>       (`<column>.<asc|desc>`; the default, `listed_date.desc`, is left out). A value that
>       cannot be read is dropped; a bound is digits only. `drop`, `dropmin`, `mine` and `cur`
>       arrive with their milestones.
>     - **Order.** Newest first by default, also by price, price per m² and area. Listings
>       without the value, and listings without a known date, go last in both directions; ties
>       are settled by id (`domain/sort.ts`). The order is a list in the results header.
>     - **Pesos only.** The CLP|UF switch is not built, so the price and the price per m² filter
>       on `price_clp` and `price_clp_per_m2`. Slider steps: 50.000 CLP, 5 m², 500 CLP/m².
>     - **Ranges.** A range is a button that opens a popover with the histogram (24 CSS bars over
>       the listings every other filter keeps, counted when it opens), a two-thumb slider from
>       the 1st to the 99th percentile of the active listings that are not outliers (rounded
>       outward to the step) and a field for each end. A thumb at an end of the track means no
>       bound on that side. A drag moves only the thumbs; the filter changes on release, and on
>       each key press. A typed bound is committed on blur or Enter, may lie beyond the track,
>       and the two are swapped when the minimum is above the maximum.
>     - **History.** A filter or a new order replaces the history entry and returns `p` to 1.
>       It also forgets the entry that opening the panel pushed: closing the panel afterwards
>       must not go back to the address with the old filters. The search text reaches the
>       address after a 300 ms pause; the app itself sees every keystroke at once.
>     - **What the filters reach.** The map (markers and cluster counts), the list, a building's
>       list and the popup hold only the listings that match. An open listing that stops
>       matching stays open with the notice "This listing does not match the current filters"
>       and without its "k of N"; a building says how many of its listings do not match. The
>       first view of the map frames every active listing, and a filter never moves the map.
>     - **Count and outliers.** The count is the `<h2>` of the results ("312 of 1.180 active
>       listings"); the bar repeats it in a visually hidden `aria-live` line. In place of a
>       switch, the results header says "3 outliers hidden · Show" (or "shown · Hide"), counting
>       the outliers the other filters keep; a screen reader hears the buttons as "Show
>       outliers" and "Hide outliers". A shown outlier carries the badge "Outlier", and its
>       detail panel says which rule it breaks.
>     - **Chips.** One per control that is set, in the order of the bar, on a second line that
>       exists only while a filter is set. Removing a chip moves the focus to the chip next to
>       it, or to the search field. "Clear filters" keeps `v`, `sort` and the open listing. An
>       empty result offers the same button, and the focus then goes to the first row.
>     - **Zone (amendment 11).** The drawn shape is called a zone, because "area" already means
>       m². Key `zone`: `lat,lon~lat,lon~…` with 5 decimals and 3 to 40 corners; a listing is
>       inside by the even-odd rule (`domain/zone.ts`). No drawing package: "Draw zone", over
>       the map, starts a draft kept in `uiStore`. A click adds a corner; a click on the first
>       corner, a double click or "Finish" closes the shape; Esc or "Cancel" leaves it; "Use
>       the visible map" takes the current view, which is also the way with the keyboard alone.
>       While drawing, the cursor is a crosshair and markers neither hover nor open. The zone is
>       a solid ink line with a faint ink fill under the markers (`ZoneLayer`, added before the
>       hit layer); the searched area stays dashed. "Redraw zone" and "Clear zone" take the
>       button's place while a zone is set.
>     - **Components.** `popover`, `slider`, `input`, `select`, `toggle` and `toggle-group` come
>       from the shadcn registry and are adapted like `Button`: no ring of their own, the one
>       shadow for what floats, a pressed toggle filled with ink, and slider thumbs that take a
>       name and a spoken value each (`thumbLabels`, `thumbTexts`). No package was added.
>     - **Narrow screens.** The bar and the chips are single lines that scroll sideways until
>       the phone layout (11) gives the filters a sheet of their own.
>     - **Specs.** `filters` covers every control, the chips, the order, the outliers, the
>       zone and a copied address opened in a second tab (the base map of the specs is now
>       served per browser context, and the mock session belongs to one tab). The older specs
>       follow the new default order: the rows of MOCK000061 and MOCK000004 are on pages 3 and
>       5.
>     - **From the review of this milestone.** The thumbs of a slider follow the filter again
>       as soon as it changes (for a key press Radix reports the release before the move). When
>       the panel closes over an empty result, the focus goes to the count. Text typed less
>       than half a second before a listing is opened is not in the address yet, so closing
>       that listing replaces the entry and does not go back. Only a new selection pans the
>       map: a filter that takes the selected marker away and brings it back does not. A list
>       whose filters changed while a listing covered it starts at its top when it shows again.
>       Esc closes an open filter before it ends a drawing. The note of the "Listed" filter is
>       also the description of its button, because a screen reader hears only the choices of
>       an open list. The button of a range that is set is named with its bounds ("Price: up
>       to $2.000.000"). A pointer that goes from one row straight to the next hovers the next
>       one. `index.css` ends with one rule, outside every layer, that removes animations and
>       transitions for `prefers-reduced-motion`. Not done: the outlier reasons in `en.ts`
>       repeat the limits of `domain/quality.ts` by hand.
> 17. **Milestone 11 as built (2026-12-05).** Where the phone layout differs from 5.5:
>     - **No `PhoneShell`.** The same components serve both layouts. Styles switch with
>       Tailwind's `max-md:`; behaviour switches with `useIsPhone()` (`lib/useIsPhone.ts`, a
>       media query for "below 768 px"). The header keeps the title, the rates and "Sign out";
>       there is no menu. Under it, `PhoneBar` holds the [Map | List] choice and the "Filters"
>       button.
>     - **One view at a time.** `v=map` (the default) shows the map and `v=table` the list; each
>       change is a step of the history. The hidden map keeps its size (`invisible`, not
>       `hidden`), so it is ready when it shows again, and its section is `isolate`, because
>       MapLibre's controls set a `z-index` of their own. The page itself never scrolls
>       (`h-dvh`); the list, a listing, a building and the filters scroll inside.
>     - **Map.** No zoom buttons (two fingers do it). Under the map, a bar with the count and
>       "See the list". A tap on a marker does not open it: it marks it (`tapped` in `uiStore`,
>       drawn by `Highlight` like a hovered one) and shows `PhoneMapCard` over the bottom of the
>       map, with the cover, the price and the facts of a listing, or "18 listings at this
>       location" and their price range for a building. The map moves up when the card would
>       cover the marker. A tap on the card opens the listing or the building's list; its × or
>       a tap on the map away from any marker hides it. A zone is drawn with taps ("Finish"
>       closes it), and the instructions say "Tap" there.
>     - **Listing and building over the whole screen.** Not a shadcn `Sheet`: the same
>       `SidePanel` section, fixed over the screen, with `inert` on the header, the bar and the
>       map behind it. So the address, Back, the focus rules and "k of N" work as on a wide
>       screen. Close goes back to the row, or to the card on the map.
>     - **List.** The heading (count, pager, outliers, order) scrolls away with the rows, and a
>       second pager closes the list. The pager says "1 of 12".
>     - **Filters.** A full-screen sheet (`FilterSheet`; shadcn's `sheet`, cut down to what is
>       used) with every filter of the bar laid out for a finger: the three ranges with their
>       bars and sliders in sight, bedrooms, and bathrooms, furnishing and "Listed" as rows of
>       choices with "Any" first. The outliers switch and "Clear zone" are there too. The
>       filters act at once, as on a wide screen: there are no chips, the button "Filters (3)"
>       counts what is set, and the sheet ends with "Clear filters" and "Show 543 listings",
>       which closes it. The bars follow the other filters while the sheet is open. Esc closes
>       it, and so does Android's Back where the browser has `CloseWatcher` (Chromium);
>       elsewhere Back leaves the page the sheet was opened on. The emulated phone of the specs
>       has no Back button, so this is not tested.
>     - **Touch targets.** Below 768 px every control is at least 44 px high and wide. The sizes
>       are `max-md:` classes inside `components/ui` (button, toggle, select, input, slider),
>       not at each call; the exceptions are the `xs` buttons, plain links and plain inputs,
>       which take `max-md:min-h-11` where they are used, and MapLibre's credit button, left
>       at its 24 px. A slider keeps a 44 px band that reaches up over its bars, and in it
>       only the thumbs take a touch, each in a square of 46 px.
>     - **Wide screens.** The filter bar and the chips wrap to more lines instead of scrolling
>       sideways (this replaces "Narrow screens" of amendment 16).
>     - **Specs.** The `phone` project (390×844, touch) runs `phone.spec.ts` and `smoke`; the
>       `desktop` project runs everything else. `phone` covers the two views, the card, the
>       listing and the building over the whole screen, the list with its two pagers, the
>       sheet, a zone drawn with taps, a link to a listing, and the size of every control.
>     - **From the review of this milestone.** A finger that lands on the track of a slider
>       scrolls the sheet; before, it moved the nearest thumb there and applied the filter
>       (below 768 px the slider lets touches through and only its thumbs take them). The
>       header is `inert` only once the listings are on screen, so "Sign out" works while
>       they load, or when they fail to, under an address with `id` or `loc`. A card whose
>       marker the filters take away is gone for good, as is one left behind by a wider
>       screen or by the end of the session. The phone's map is never told what is selected:
>       it is hidden or covered then, and stays where it was left. Closing a panel over a
>       map with no card puts the focus on "See the list"; closing one after Previous or
>       Next scrolls the list to the row of the listing last shown. A tap within 22 px of a
>       marker's centre counts as a tap on it (the nearest one), so a marker is a 44 px
>       target. The sheet says the new count to a screen reader when a filter changes it.
>       The second pager is named "Pages, at the end of the list" and leaves the
>       announcement of the page to the first. The `phone` project now really runs at
>       390×844 (it ran at the Pixel 7's 412×839), and the specs cover what the review found
>       untested: the zone's first corner on a real marker, the slider under a finger
>       (touches sent through the browser's debugging protocol, since Playwright only
>       taps), a stale card, the screen growing past 768 px and back. A second pass found
>       four more things, also fixed. A finger that landed on a thumb and went up or down
>       still changed the filter: a thumb now moves only once the finger goes sideways, and
>       up or down scrolls the sheet from a thumb as well (if the browser takes over a drag
>       for a scroll, the thumbs go back to the filter). The thumb's square was 42 px, not 44
>       (its `::after` is measured inside the border); it is 46 px, and the spec measures the
>       square itself. "See the list" and the card's × went away with the focus on them: the
>       first now hands it to the first row of the list, the second to "See the list". The
>       count's live region was only in the open sheet; it is in `PhoneBar`, so a zone or the
>       outliers switch is announced with the sheet closed, as on a wide screen. Not done, on
>       purpose:
>       zoom buttons on the phone's map (zooming out needs two fingers, or a double tap
>       held and dragged); they belong with the accessibility pass of milestone 17 if the
>       owner wants them. Not tested: the header while the listings load or fail, which the
>       mock cannot produce.
> 18. **Owner decisions on 2026-12-06, and what was built for them.** They change amendments 15,
>     16 and 17 where they say otherwise.
>     - **More colour (replaces "one colour" of amendment 15).** The owner found the look too
>       plain and chose, from three options shown side by side, the one with a colour for the
>       app itself. That colour is petrol (`--petrol` `#0f4c5c`, 9.5:1 on paper): the header is
>       a petrol band with paper text (supporting text `--petrol-mist`, and the keyboard focus
>       drawn in paper there, since copper does not show on it); `--primary` is petrol, so the
>       main button, the chosen option of a toggle, and the range and the thumbs of a slider
>       follow; a filter that is set has a petrol edge and text on a petrol tint
>       (`--petrol-wash`), on its button and on its chip; links are petrol; on the map a
>       marker nobody points at is petrol, and so are the ring and the count of a cluster;
>       the bars of a histogram are petrol tints (`--chart-1` to `--chart-5`). Two tags have a
>       tint of their own: New is mint (`Badge variant="fresh"`), Furnished is sky
>       (`variant="furnished"`); the tag of an outlier stays an outline. Copper keeps its one
>       meaning: the listing pointed at or open, and the keyboard focus. Prices and facts
>       stay ink. The map still draws every marker in one colour; colouring them by price per
>       m² is milestone 14.
>     - **"Listed" is a range: days on market (replaces the `age` list of amendment 16 and
>       of section 4.8).** URL keys `dmin` and `dmax`, both ends included, read from
>       `days_on_market`. A listing without a known date never matches once a bound is set
>       ("from 0 days" too) and is left out of the bars and of the slider; the note that
>       counts those listings is a line under the fields, and describes the popover. The
>       track runs from 0 to 90 days whatever the listings (`ends` in `RANGES`), not from the
>       1st to the 99th percentile: half of the listings are under a month old and a few are
>       years old, so measured ends left less than a pixel per day; a longer time is typed
>       in the fields, and the last bar counts everything from there on. The chip is a
>       sentence ("3 to 30 days on market", "Up to 7 days on market", "30 days or more on
>       market"); the button of the bar is named label first ("Days on market: 3 days to 30
>       days"). An old address with `age` opens without that filter. On a phone it is the
>       fourth range of the sheet.
>     - **Two thumbs close together.** A bar of a histogram is painted as chosen when the
>       range reaches into its slice at all. When the discs of two thumbs overlap they look
>       like one knob, and a thumb dragged over the other swaps places with it, so there the
>       move decides: a thumb at its own end of the track leaves the move to the other one,
>       and with both free a move to the right takes the upper thumb and one to the left the
>       lower one. Thumbs that do not overlap go by the nearest centre (their squares for a
>       pointer are wider than the discs and overlap sooner). The wait for a sideways move
>       applies only where the slider lets the browser scroll (below 768 px).
>     - **Zoom buttons on the phone's map: left out**, by the owner's decision (it was open
>       in amendment 17).
>     - **Covers.** `signCoverUrls` asks for its chunks of 500 at the same time. On a first
>       visit the five requests ran one after another and took three seconds.
>     - **Building fees ("gastos comunes").** The owner wants the rent shown with the
>       building fees. They are not in the search results; each listing's page states them
>       (79 of 80 pages read), always in pesos. `property_data.common_expenses_clp` holds the
>       figure as stated, junk included, NULL when the page states none or was not read; it
>       is written by `listing_details.py` on every visit whose page states one (before the
>       pictures, so a picture that fails does not cost it), and is outside the content hash
>       and the history. Migration 008 adds the column and gives `listings_v` three columns
>       at the end: `common_expenses_clp` (the stored fee when it is between 2% and 50% of
>       `price_clp`, else NULL: the pages read had fees of $100 and of $4.000.000), `total_clp`
>       (`price_clp` plus that fee, or the rent alone) and `total_clp_per_m2`. The daily run
>       visits only the listings that lack pictures, so the fees of the listings already
>       stored are read once by hand:
>       `python -m portal_inmobiliario.listing_details --common-expenses` (one page per active
>       listing without a fee, a second apart; it can be stopped and started again). The
>       migration goes in before the pipeline code that writes the column runs. In the web
>       app, once the view has the columns: the price shown is the total with the rent and
>       the fee next to it, the price filter, the order, the price per m² and the map's
>       labels use the total, and a listing whose page states no fee shows the rent and says
>       so.
>     - **From the second review pass** (milestone 11 and the proxy client). Two phone specs
>       went back in the history before the address was written (`toHaveURL` first, always).
>       When the phone's list shows again the focus goes to a row in sight: the one in the
>       Tab order if it is, else the first whole row, else the first that shows at all; the
>       list is not scrolled. In an error text of the portal client the proxy's host is
>       replaced by where it stands in curl's message ("over proxy HOST", "resolve proxy:
>       HOST"), since curl writes the host in its own spelling, and the pieces of an address
>       that `urlsplit` refuses are cut by hand. A search area about a metre wide that still
>       has more than 2,000 results stops the run with an error; before, it was halved for
>       ever. A listing the portal no longer has is `PortalGone`, a kind of `PortalError`.
> 19. **The building fees in the web app, and the schedule (2026-12-06).** Migration 008 is
>     applied, and the fees of the listings already stored were read that day with the by-hand
>     command of amendment 18.
>     - **The price is the total.** `ListingRowSchema` ends with `common_expenses_clp`,
>       `total_clp` and `total_clp_per_m2`. Wherever the app shows, filters, orders or labels
>       a price it reads `total_clp`: rows, popups, the phone's card, the detail panel, the
>       label under a marker, the price range of a building, the order inside a building, the
>       Price filter (`pmin`, `pmax`) and the Price per m² filter (`ppmin`, `ppmax`, on
>       `total_clp_per_m2`). The order keys are now `total_clp.asc`, `total_clp.desc`,
>       `total_clp_per_m2.asc` and `total_clp_per_m2.desc`, in place of the `price_clp` ones
>       this document names; an old address with one of those opens in the default order.
>       What stays on the rent: the outlier rules (`quality.ts`, in UF; the fee has its own
>       check in the view), the price history, and the UF median per m² kept for milestone 14.
>     - **What is written next to a price** (`PriceText`): with a fee, the rent as published
>       and the fee, `UF 45,00 + $166.000` or `$1.700.000 + $166.000`; without one, `rent only`
>       (after the published UF or dollar rent, if any); nothing when there is no rate and the
>       price is the published rent itself. The app cannot tell a page that states no fee
>       from one that states junk, so it says only that the price is the rent. The detail
>       panel says it in full under the price: "Rent $1.866.000 + common expenses $166.000",
>       or "No common expenses added: the price is the rent alone." (it said "stated" until
>       milestone 13.3), then the "Published at" line as before. The Price and the Price per
>       m² filters carry a note saying what they
>       measure.
>     - **The row keeps three lines** (81 px, which the specs check): the price with its
>       parts and nothing else; the facts with the price per m² at the right edge, still one
>       column down the list; the title, with the listed text and the tags at its right. The
>       listed text lost its first word for that ("Today", "12 days ago"). With three tags on
>       a narrow screen the title has no room and the listed text is cut too; the row never
>       grows wider than the list. The popup of one listing and the phone's card put the
>       parts on a line of their own; the label over a marker for a hovered row is the price
>       alone.
>     - **Mock data.** Nine listings in ten have a fee, a multiple of $1.000 between 8% and
>       25% of the rent, drawn from a random stream of its own so that no earlier field of any
>       listing moved. The total is the rounded rent plus the fee, to the peso, as the view's
>       exact arithmetic gives it.
>     - **Known gap, for milestone 17:** in the phone's filter sheet the notes of the ranges
>       (these two and the one of the days) are plain text after their fields; nothing ties
>       them to the fields for a screen reader, as the popover's description does on a
>       computer.
>     - **Schedule.** The first scheduled "Daily sync", set for 11:00 UTC, never started;
>       GitHub starts scheduled runs late on the hour and can drop them. It is now due at
>       11:23 UTC (08:23 in Chile's summer time). If a run is missed again, the next step is
>       a second time of day that does nothing when the day's run already wrote.
> 20. **Milestone 12 as built (2026-12-06): the table view.** Where it settles or changes 4.7
>     and 5.2:
>     - **The switch.** [Map | Table] in the header band, from 768 px only (the phone keeps its
>       own, between the map and the list). It writes `v` and adds a history entry.
>     - **Layout.** From 768 px the shell under the filters is one grid of two columns, the
>       right one 420 px. Map view: the map, and the panel next to it. Table view: the table
>       over the whole left column; at the right the map in a row 320 px high and under it
>       the panel, which holds only what is open (a listing, a building) or the hint "Select
>       a listing to see it here." Its region is named "Selection" then. The analysis of
>       milestone 14 goes in that place.
>     - **One map.** The map is the same element in both views; only its grid cell changes,
>       and MapLibre takes the new size by itself. `features/map/DockCamera.tsx` sets the
>       camera once that `resize` has come. Turning small, it remembers where the big map was
>       and frames every matching listing (`fitBounds`, 24 px around, no closer than zoom 15,
>       no animation); it frames them again 200 ms after the matching listings change, and
>       never on hover, selection, page or order. With no match it stays. Turning big, it
>       goes back to where it was; a page that opened in the table view gets the first view
>       of the big map. The small map has no controls to draw a zone and no caption (a zone
>       that is set still filters and is still drawn), its popup is the text alone (no
>       picture, no list of a building), its credits start folded behind their button, and
>       opening a listing pans it only when the marker is within 12 px of an edge.
>     - **The table** (`features/table/`, `@tanstack/react-table` 9.3.1). The same sorted
>       array and the same page of 100 as the list, no virtualization (amendment 11), rows of
>       36 px under a header that stays. Columns: Price (the total with its parts, as in a
>       row of the list), Price per m², Beds, Baths, Area, Furnished, Listed (the list's
>       short text) and Title with the New and Outlier tags. The title is left out below
>       1280 px; narrower than about 1070 px the table scrolls sideways inside its box, never
>       the page. The price change column waits for milestone 16 and the favourite's for 13.
>     - **Order.** The headers of Price, Price per m², Area and Listed are buttons. A click
>       on a column that is not the order takes its first key in `SORT_KEYS` (cheapest,
>       largest, newest first); a click on the column of the order turns it round
>       (`sortAfterClick` in `domain/sort.ts`). Only that header has `aria-sort`, and an
>       arrow. The order is the URL's `sort`, shared with the list.
>     - **Rows.** A row is a `tr` that can take the focus, with `data-row` in a `data-rows`
>       box like the rows of the list, so the same arrow keys and the same single Tab stop
>       apply; Enter and Space open it. This replaces the `role="grid"` with
>       `aria-activedescendant` of 4.17, as amendment 14 did for the list. The open row has
>       `aria-selected` and the copper edge; the one under the pointer, the wash, and its
>       marker the price label.
>     - **Following.** A listing opened from the small map, from an address or with Previous
>       and Next may be on another page: the table goes there (`followToPage`, a replace)
>       and brings its row into view. The pages still turn while a listing is open. Closing
>       goes back over the entry that opening pushed, so it also returns to the page from
>       before. When the panel closes, the focus returns to the row, or to the count when
>       the row is on another page.
>     - **Shared with the list.** `features/list/resultsParts.tsx` holds the count, the range
>       of rows, the outliers line, the empty message and the rule that a new page starts at
>       its top; `listPage` (`state/urlState.ts`) cuts the page for both.
>     - **Checked.** `table.spec.ts` (7 tests): the switch and the camera, the order and
>       `aria-sort`, the keyboard, hover and selection on the small map, following a listing
>       to its page, the small map following the filters, and the widths.
> 21. **Milestone 13 as built (2026-12-06): favourites, discard and notes.** Where it settles
>     or changes 4.8, 4.10 and 5.1:
>     - **Where it lives.** `data/userState.ts` holds the marks (read once and kept; read
>       again when the window gets the focus back, unless a write is on its way) and the one
>       mutation of 4.10 with its pure helpers. A later reading that fails keeps the marks
>       read before, and the screen: only what could not be read at all shows the error
>       message. `domain/marks.ts` has the views, the ids to keep and the CSV. What is on
>       screen is in `features/marks/` (not `features/userstate/`): `MarksProvider`,
>       `MarkButtons` with `MarkSigns`, `NoteEditor`, `ExportMarksButton`.
>     - **One provider.** `MarksProvider` gives the marks and two functions that stay the
>       same, `setStatus` and `saveNote`, to every row, cell and panel: one reader of the
>       marks, not one per row. It also says what happened (see "Messages"), which the
>       editor of a note has a say in (`noteTakenBack`, see "Notes").
>     - **The views** are one more filter group, `mine`: a URL key, a check inside
>       `applyFilters(rows, filters, marks)`, a chip, and a "My marks" choice in the bar and
>       in the phone's sheet (All but discarded, Favourites, With a note, Discarded,
>       Everything). Their meaning is 4.8's. The count is "of" what the view is about
>       (`viewBase`): for the everyday view every listed listing, the discarded ones too, so
>       it still reads "1.177 of 1.180 active listings"; then "4 favourites", "1.180 of 1.183
>       listings". The everyday view says what it hides, next to the outliers line: "1
>       discarded hidden · Show". That line has its place before there is anything to say
>       (drawn, not shown), and in the heading of the list the two share a line of their
>       own: the first discard of a view moves no row, so the next press at the same place
>       is the next row. The price is a line of the heading that is blank in a view with
>       neither. The ends of the range sliders are measured on the listed listings only.
>     - **Kept after the portal drops them.** The favourites and the listings with a note
>       that are not among the active ones are read by id (`useMarkedListings`, 200 ids per
>       request) and waited for by the first view only, like the searched area; if they
>       cannot be read, the app works without them. Once the screen has shown, what arrives
>       later joins it (the first such favourite, marked on another device; the area read
>       again after it failed): the line "Loading listings…" does not come back, which would
>       build the map, the list and what is open anew. An id stays asked for while the app
>       is open, so a listing that
>       was just unmarked can still be read, and marked again. Such a listing says "Not seen
>       since 04-12-2026" ("04-dic" in a row) where the others say how long they have been
>       listed, and its marker is grey.
>     - **No colour of its own.** A favourite is a filled petrol star: petrol already means
>       "chosen or set". On the map its building has a petrol ring under the dot (layer
>       `loc-favourite`): a shape, so it still reads when milestone 14 colours the dots by
>       price. `MAP_COLORS` gains `rule`, the grey of a location whose listings are all
>       listed no more.
>     - **Buttons and signs.** `MarkButtons` are two buttons with `aria-pressed`, Favourite
>       and Discard; pressing one releases the other. In the panel of a listing they carry
>       their names and stay above the part that scrolls. Next to a row of the list and in
>       the first column of the table they are icons, in sight while the pointer or the
>       keyboard focus is on the row; a pressed one always is. A row of the list is an `li`
>       with the row button and, over the right end of its price line, the two buttons
>       (amendment 14). Tab reaches them only on the row that is in the Tab order. A phone's
>       row has none: `MarkSigns` (star, crossed eye, note) say what the listing is, as they
>       do in the popup of the map and on the card of a tapped marker, and the buttons are
>       in the panel the row opens. A note shows as its sign in every row. The column of the
>       table has no header in sight ("My marks" for a screen reader), and with it the table
>       scrolls sideways inside its box below about 1130 px (1070 in amendment 20; 1170 on a
>       page with a project, whose price has `from` before it, since milestone 13.3). A button
>       that is not in sight cannot be pressed, and its place is the row's. The click of a
>       pointer is a button's only when the pointer went down on that button (`pressedOn` in
>       `MarkButtons.tsx`): a finger on a screen that has a mouse too makes the row `:hover`
>       as it touches it, the button shows, and the browser would send the click to it; that
>       click opens the row. On a touch screen wider than a phone the rows have no hover at
>       all, and a tap there opens the row as well (the span around the two takes no
>       pointer).
>     - **Discard.** The listing leaves the view at once. Once the list shows that, the
>       panel that showed it closes (on the building's list when it was opened from there)
>       and the keyboard focus goes to the row that took its place, in the results or in
>       the building's list; with no row left, to the count. A message offers "Undo" for 5
>       seconds, which gives the listing the status it had.
>     - **Any row that leaves the view.** The same message, "Listing removed from this
>       view.", for every other change of status made on a row that takes its listing out
>       of the view on screen: a star released under Favourites, a discard taken back under
>       Discarded. A favourite the portal no longer lists is then in no view at all, and
>       "Undo" is its way back. Not for a change made in the panel of the listing when the
>       panel stays: the button just pressed is still there. The row the keyboard returns
>       to is handed on to the next one meanwhile, and given back if the listing is in the
>       view again before the keyboard moved (`handedOn` in `SidePanel`); when the row it
>       was handed to leaves in turn (a mark made elsewhere, a "Retry"), the hand-over goes
>       on with the next.
>     - **A mark does not move the reader.** The rows return to their top for another
>       page, order or filters only (`useStartAtTop`), and the small map of the table view
>       is framed again only when the box around the matching listings changes. A mark, a
>       note or the marks read again leave both where they are, and so does a listing the
>       portal dropped that joins later (it brings a new box of the same listings, which
>       `DockCamera` reads from a ref and does not follow).
>     - **At the end of a list.** A box of rows scrolled to its end has less to scroll
>       once a row leaves: every row in sight would come down, and the mouse that pressed
>       would rest on the row above for its next press. The room the row took stays at the
>       end of the box instead (`keepRowsInPlace` in `MarkButtons.tsx`: `padding-bottom` on
>       `[data-rows]`, set as the button is pressed), so the row after it comes up under
>       the pointer as anywhere else in the list, the table or a building's list. It is
>       given back when the mouse next moves over another part of the page. A mouse that
>       leaves the window straight from the rows gives it back only once it returns and
>       does that: leaving the window is not taken as a signal, because it was not checked
>       whether a window that comes over a resting mouse looks the same to the page, and
>       the rows would then move under it. Nor does a page turned with the mouse still on
>       the rows give it back (Back, or the keyboard on "Previous"): the page turned to
>       has that room at its end until the mouse moves off the rows. No room is kept on a
>       page with another one after it (`data-refilled`): it is filled again from that
>       one, its box stays as long, and room kept there would add up, a row for every
>       press, as the list is scrolled into it. Only for a press of the mouse: a finger and
>       the keyboard keep none, also when a mouse rests on the rows meanwhile (accepted: it
>       takes two kinds of input in turn with the mouse not moved).
>     - **Notes.** `NoteEditor`, one per listing (`key`), has no button to save. It saves
>       800 ms after the typing stops, when the field loses the focus, when the listing is
>       left and when the tab is hidden; the line above the field says "Saving…", "Saved" or
>       "Not saved" with "Retry", and "Saved" only when nothing typed since still waits for
>       its own save. A note of spaces alone is no note. At most 4,000 characters, counted
>       on screen from 3,800. A text typed back to the saved note is not written; if a save
>       of it had failed, the message of that failure goes as the text is back
>       (`noteTakenBack`), since its "Retry" would write what was taken back. A save that
>       fails says so only if the editor that made it holds that text still
>       (`stillInField`, asked as it fails): what was typed over it is saved when that
>       typing stops, and what was taken back while the save was on its way is the saved
>       note again. An editor that is gone answers with the text it had: the failure of a
>       save it made on leaving its listing is said as any other, also when the listing
>       was opened again meanwhile and the text taken back there.
>     - **Messages.** `sonner` 2.0.8 (shadcn's `sonner.tsx` without `next-themes`), at the
>       bottom left: over the map or the table, and no wider than that column leaves room
>       for (`--width`, Sonner's 356 px or the window less 468), so clear of the panel at
>       every width. Below 768 px they are above the bar under the map; Sonner's own phone
>       layout, over the width of the screen, ends at 600 px, and from there to 767 the same
>       distance is its `offset`. A message takes the pointer also over an open sheet or
>       list of options, and a tap on it does not close the filters. Over the table it
>       lies on the buttons of the last two rows in sight while it shows, and on "Discard"
>       of the third once two messages are stacked; a press that lands on a message, or
>       between two of them, does nothing (accepted). One message per
>       listing and kind, and each a new one for Sonner (`say`, `unsay` in `MarksProvider`):
>       Sonner takes a message away 200 ms after its button is pressed, and one made under
>       the same id in that time would go with it. They end with the session.
>     - **A write that fails** takes its field back to what the server holds, and says so
>       for 12 seconds with "Retry". The writes of a field that are not answered yet are
>       counted (`startWrite`, `endWrite`): a failure neither undoes a later change that was
>       saved, nor leaves on screen an earlier one that was not. It takes away the "Undo"
>       of its own change only. It is said for the last write made of the field
>       (`lastWrite`): after a newer one it changes nothing on screen and says nothing, and
>       a newer write takes the message of an earlier failure away. "Retry" does again what
>       failed, also when that fails once more: for a status it is the press again, so a
>       discard gets its "Undo". Neither "Retry" nor "Undo" does anything once the field was
>       changed again (the button of a message that is leaving can still be pressed), and
>       what either writes is such a change: a second press of the same button does
>       nothing. A
>       write that starts after the data of the session was cleared (a note is saved as its
>       field goes) shows nothing and makes no marks.
>     - **Export.** "Export my marks" on the header band, from 768 px (below 1024 px its
>       icon alone), saves `rentals-marks-<today>.csv` from what the app already holds:
>       listing id, status, note, title, address and whether it is still listed. UTF-8 with
>       the mark Excel needs, CRLF, and an apostrophe in front of a cell that a spreadsheet
>       would run as a formula. It replaces the header menu of 4.10, not
>       `scripts/export_user_state.py`, which is the backup made from the database. With no
>       marks yet the button is off (`aria-disabled`): fainter, in the paper of the band.
>     - **Mock mode.** The marks live in the tab's `sessionStorage` and start with three
>       favourites the portal no longer lists, one of them with a note.
>       `window.__test.failNextWrite()` makes the next write fail, once,
>       `failNextRead()` the next reading of the marks, with the one more try it gets, and
>       `markElsewhere(patch)` leaves a mark for the next reading to bring, as one made on
>       another device.
>     - **Amendment 20, in a low window.** The small map takes 320 px or half of the
>       column, whichever is less (`min(320px, 50%)`). In a window up to 520 px high (the
>       `low:` variant of `index.css`: a phone on its side) half a column is too little for
>       a listing, and what did not fit made the page scroll: what is open takes the whole
>       column there, over the small map, which is hidden and keeps its size and its camera
>       until that closes. Its credits are hidden by a rule of their own: once unfolded,
>       MapLibre's stylesheet sets their visibility itself, and they would stay over the
>       listing. The small map may go as far away as zoom 8 (the big one stops at
>       10), so that it still holds every matching listing when it is that low. The part of
>       a listing's panel that scrolls is `relative`, so the text a link carries for a
>       screen reader stays inside it.
>     - **Amendment 20, following.** The row of a listing is brought into view once, when
>       the listing opens (after the table went to its page, if it had to). A row that
>       comes onto the page later, because another one was discarded or the pages were
>       turned, leaves the table where the reader has it.
>     - **Checked.** `user-state.spec.ts` (41 tests), three tests in `phone.spec.ts`, nine
>       in `table.spec.ts` and `userState.test.ts`: a favourite that shows before the write
>       answers and is there after a reload; a write that fails, is taken back and saved
>       with "Retry"; a note saved by itself that a later change of status keeps; a note
>       that fails and keeps its text, saved by either "Retry"; discard with "Undo", by
>       pointer and by keyboard; discard from the panel, however it was opened, with the
>       focus on the row that took its place; the favourites that are no longer listed, and
>       "Undo" for one that was unmarked; the file; the buttons of a table row; the list,
>       the table and the small map staying where they are after a mark and after the
>       marks are read again; a reading that fails; "Undo" after an earlier write failed;
>       the messages ending with the session; the export button without marks; the page
>       not scrolling with a listing open, and the low window; on the phone, the signs, the
>       choice of the sheet, "Undo" at the size of a finger, a message above the bar under
>       the map and one answered over the open filters. After a second, independent check
>       of the milestone: "Retry" that fails again, "Retry" of a discard, "Retry" and a
>       newer note, the line of a note while more text waits, a kept listing that arrives
>       later, a finger on a screen with a mouse and on a tablet, the first discard of a
>       view in the list and in the table, the star released and pressed again in its
>       panel, the messages at 768 and at 700 px, the open listing over the small map of a
>       low window, that map holding every listing, and the table staying where it is when
>       a discard brings the open listing onto its page. After a third check, of those
>       fixes: a note typed back after its save failed, "Retry" of a note pressed twice,
>       the keyboard's row when the one it was handed to leaves as well, a discard at the
>       end of the list, of the table and of a building's list (also in a list barely
>       longer than its box, and by a finger), the credits of the small map in a low
>       window, and that map when a dropped favourite joins. After a fourth check, of
>       those: a note taken back while its save is on its way, "Undo" pressed twice, and a
>       discard at the end of a page that is filled again, in the list and in the table.
>       Every one of these fixes was taken out once to see its test fail. A fifth check,
>       of those three fixes alone, found nothing of theirs that fails, and four small
>       things that were so before and stay: the two stated above (the room across a page
>       turned by Back or the keyboard; a note taken back in a listing opened again); a
>       save that changes nothing, which still says the note was not saved when it fails
>       (a letter taken out and the note written again while the first save is on its way
>       and both fail; or the note written twice, as a listing left by a tap does); and
>       the line above a note, which says "Saved" while the "Retry" of a message is on its
>       way.
> 22. **Four kinds of listing, and pictures from the portal (approved by the owner on
>     2026-12-07).** The database and the app go from rent apartments to rent and sale of
>     apartments and houses, with the rectangle and the filters of the daily search. It is
>     delivered as milestones 13.1 to 13.6, before 14. The whole design, with its
>     measurements, its steps and its open decisions, is `docs/listing-kinds-design.md`: for
>     what it covers it wins over this document, the earlier amendments included. In short:
>     - **Database (section 2).** `property_data` gets `operation`, `property_type` and
>       `cover_id`. New tables: `listing_kinds` (the kinds that are loaded) and
>       `property_pages` (a listing's gallery ids and specifications, read from its own
>       page). A new view, `all_listings_v`, is what every bundle from this milestone on
>       reads, asking only for the kinds it shows; `listings_v` stays for the bundles
>       deployed before, cut to rent apartments, until migration 012. Migrations 010 to 013.
>     - **Pictures.** None is stored any more. The browser loads each one from the portal's
>       picture server by its id (`Api.pictureUrl`), without a referrer, and an open listing
>       shows its whole gallery. Signed addresses, `CoverUrlsProvider` and
>       `property_pictures` go; the stored covers were deleted on 2026-12-13, with the
>       owner's yes.
>     - **Pipeline (section 3).** One search and one sync per kind, each in a transaction of
>       its own. The page reader is a command of its own, with a cap per run. The paid proxy
>       is the GitHub job's only: the first load of the new kinds runs from the owner's PC.
>     - **The app.** Rent and sale are two modes with a selector on the header band, never
>       mixed; apartment or house is a filter inside a mode. A sale's price is its price, in
>       pesos (in UF since amendment 26), with no building fees. The app is named `Properties`.
>     - **Sequence (section 8).** Rows 13.1 to 13.6 of its table. Every push and every
>       change of the database is asked for at its step.
> 23. **The filters, after the owner used them (2026-12-14).** Two requests of the owner.
>     - **One weight of letter.** The ranges were buttons (weight 500, and 600 once set) and the
>       lists were selects (400, and 500 once set), so some names looked bold and others did not.
>       Every control of the bar, and every choice of the phone's sheet, now has the regular
>       weight, set or not, and so have the buttons that reset or clear a filter: one that is
>       set is told by its colour alone (petrol edge and wash, or petrol fill for a button that
>       stays pressed). The bar no longer moves when a filter is set by a range. The arrows of the lists have the size of the ranges' ones. In
>       the sheet the name of a filter stays in semibold over its choices.
>     - **New.** A button after Days on market (`fresh=true` in the address, chip "New: last 3
>       days"; in the sheet "Show only the new ones"). It keeps the listings with the tag New,
>       by the same function (`isNew` in `domain/filters.ts`): listed now, with a known date up
>       to three days ago. It is a filter of its own and not a shortcut of the range of days,
>       so it can be set next to it, and what it keeps is always what the tag says. The bar is
>       one line from a window of 1152 px on while no list is set, and from 1221 px whatever is
>       set (a list that is set shows its choice, which is longer than its name).
> 24. **Rent and sale (milestone 13.5, 2026-12-14).** The design is section 5 of
>     `docs/listing-kinds-design.md` (parts marked C); what changes of this document:
>     - **Two modes.** A selector on the header band, `Rent` and `Sale` (`op=sale` in the
>       address, each change an entry of the history). Every mode loads its own listings when
>       it is first on screen, and waits then for the ones kept after the portal dropped them
>       (amendment 21: once per mode, no longer in the first view alone). Meanwhile the map and
>       the panel stay, and the list, the table and the phone's button say `Loading listings
>       for sale… 2.000 of 4.752`; a load that failed, or that waits for a connection, has its
>       text and `Retry` in the place of the rows. A change of mode keeps the view, the
>       order, the zone and the filters that mean the same in both; the two price ranges and
>       Furnishing go, and what was open closes.
>     - **A mode without listings** is empty and says it: `There are no listings for sale yet.`
>     - **A sale** shows its price in pesos with the published UF in small type (the other way
>       round since amendment 26), and nothing of a
>       rent: no fees, no "per month", no Furnishing (column or filter). No price limit makes a
>       sale an outlier yet; its area and its rooms do.
>     - **The marks** are of one listing, so each mode has its own favourites on screen. The
>       export (amendment 21) has those of both, asks the server for what it writes, has two
>       columns more (`operation`, `property_type`) and is `properties-marks-<today>.csv`.
>     - **The band.** The user's address shows from 1280 px: between 768 px and there its room
>       is the selector's.
> 25. **A new look: the filters show the data (2026-12-14).** The owner found that the interface
>     lacked design, was shown three directions on a canvas, and chose the third. It replaces the
>     look of amendments 15 and 18 (petrol, copper, the header band), the filter bar with its
>     popovers and its line of chips (16 and 23), and the clusters of the map (4.6 and 12). What
>     the filters do, the address, the marks and the two modes are as they were.
>     - **Colour is data.** Everything that is not data is ink, paper and greys: what is chosen
>       or set is filled with ink. The only colours are five, from yellow to dark violet, for
>       the price per m²: each holds a fifth of the listings of the mode, of its apartments or
>       of its houses when one type is chosen, and no other filter moves them
>       (`domain/colorScale.ts`). The bars of that filter, the markers, the dot before the
>       price per m² of a row, the popup, the card and the panel have the same colour. A
>       listing without a known price per m², or that the portal dropped, is grey. This brings
>       forward from milestone 14 the colouring of the map with its legend, and nothing else
>       of it.
>     - **The column of the filters** (304 px, at the left) from a window of 1280 px in the map
>       view and of 1600 in the table view; it can be folded, and the choice holds while the tab
>       is open. With less room, and on a phone, the same controls are in a sheet that opens
>       from a button with the number of filters in use: at the left of the page, which stays
>       in sight, or over the whole screen of a phone. Each range shows how the listings that
>       the other filters keep are spread over its values, with its slider on that chart; its
>       name unfolds the two fields and its note. Each choice says how many listings it leaves
>       (the current ones among its own choices do not count), and lets go when it is pressed
>       again, so there is no "Any". The chips went: a range that is set says its bounds next to
>       its name with a cross, and one link clears them all. The type and the furnishing are
>       buttons too; the view of the marks stays a list.
>     - **The map without clusters.** Every location is a marker at every zoom, so where the
>       dear homes are shows from the first view. From far away they are small, and larger when
>       few are left (`markerSize`); a building's count shows from zoom 13.5 and the prices
>       from 15. The base map is the same one (OpenFreeMap's positron) with its colours changed
>       to the greys of the app as it arrives (`baseStyle.ts`). A favourite has an ink ring. The
>       legend shows only where the bars that explain the colours do not.
>     - **The header** is one line of 56 px: the name and the choice of the mode (over the
>       column when it is there), how many listings there are in words (`116 houses for rent of
>       1.180 active listings`; the total only when the filters hide some), the two rates, the
>       two views, and `Account`, which holds the user's address, the export of the marks and
>       the way out, and the rates where the header has no room.
>     - **Type.** The price of a row is 16 px in bold and the count 20 px; the font is still the
>       device's. The canvas used Archivo, which would be a new package: the owner decides
>       (they kept the device's, amendment 26).
> 26. **The sales in UF, and the new look reviewed (2026-12-15).** The owner used the new look,
>     confirmed the map without clusters, and found that homes are sold in UF here: the sales in
>     pesos of amendments 22 and 24 were the odd ones.
>     - **A sale is in UF** wherever a price is: the rows, the markers, the table, the popup, the
>       card, the panel, the two price filters and the order. `UF 11.165 $462.984.079`: the
>       pesos of the day are the small type. The price per m² has one decimal (`UF 62,5/m²`).
>       One published in pesos or dollars shows whole UF, with the published price in small
>       type. The filters step by 250 UF, and by 1 UF per m². A rent stays in pesos with its UF
>       in small type (amendment 19). The figures are `price_uf` and `price_uf_per_m2`, which
>       `all_listings_v` already gives: the database does not change. A price in an address
>       saved before, `op=sale&pmin=200000000`, is now read as UF and finds nothing.
>     - **Thousands of markers, still no groups.** The sales are some 15,000 listings at 11,249
>       places since the apartments were loaded. Drawn on the map with groups, each group took the
>       mean of its colours, nearly always the middle one, and the map stopped saying where homes
>       are dear: the owner kept the map without groups. Above 3,000 places the markers are
>       smaller, and from far away without their paper edge and 80% opaque, up to zoom 14, where
>       they are as the others. A grid of hexagons in the median colour read the parts of the
>       city best from far away; it is left for milestone 14, as an analysis, and not the map.
>       With 15,000 sales the built app answers a filter in 50 to 270 ms on the owner's PC.
>     - **No colour, two reasons.** A marker or a dot without a known price per m² is a grey
>       disc; one that the portal dropped is an empty grey ring. They looked the same.
>     - **The legend** is also over the table when the column of the filters is not on screen and
>       the table has the room.
>     - **The column** also has, only while they are set, the two filters that are set elsewhere
>       (the unusual listings and the zone), so each one that counts in "Clear N filters" can be
>       seen and taken away there. When the window gets too narrow for the column, the focus it
>       held goes to the button that opens the sheet.
>     - **Typing in a range.** Esc leaves the text that was being typed and folds the fields; it
>       does not also give up a zone that is being drawn.
>     - **A finger** on a slider scrolls at every width, not only on a phone: a tablet has the
>       column or the sheet too. Only the thumbs move, and only sideways.
>     - **The export** says how it went also when the Account menu closed meanwhile, and the
>       messages keep clear of the sheet's `Show N listings`.
>     - **The font stays the device's.** Archivo, the canvas's, was tried in the app on the same
>       day: it looked much the same, rows grew 1 px (the heat dot sits on the baseline of the
>       second line), the line of a project (`from $1.676.000 $1.430.000 + $246.000`) needed
>       235 px of the 232, and `tracking-tight` read crowded. The owner kept the system font, which
>       is drawn for the small text most of the app is: do not add a font package.
> 27. **Typed bounds in sight, the price in either money, and cold to warm (2026-12-15).** The
>     owner could not find where to type a figure (the fields were folded under the name of the
>     range), asked for the price in CLP or UF in the filters, and for other colours.
>     - **The two fields of a range are always there**, under its slider: `From` and `To`, each in
>       a box with its name, and the note under them. While a thumb moves, they show where it is.
>       The name of a range is no button. Esc in a field leaves out what is being typed; with
>       nothing being typed it closes the open listing or ends the drawing of a zone, as Esc does
>       anywhere else. The cross that takes the bounds away hands the keyboard to the slider.
>     - **The price filter in CLP or in UF.** A choice next to the name of the price range sets it
>       in the other money of the mode at the UF of today: UF for a rent (the rent plus the
>       building fees), pesos for a sale. The address keeps what was typed and the money (`cur`);
>       the filter reads it back in the mode's own money. Changing the money takes the bounds
>       along, rounded to whole UF or to ten thousand pesos. The choice stays when the filters are
>       cleared and goes with the mode. The price per m² stays in the mode's money, and the list,
>       the map and the order show the prices as before.
>     - **Cold to warm.** The yellow-to-violet colours made little sense to the owner, and the
>       black bars of the ranges looked heavy. Shown three palettes on the filters, the map and the
>       list (cold to warm, green to red, one teal), they chose the first: the price per m² goes
>       from blue, the cheapest fifth, to red, the dearest (`#2b6cb0`, `#6fa7d8`, `#e9c46a`,
>       `#ec8b4c`, `#cc3a2b`), which reads without a legend and which no common colour blindness
>       confuses (green to red would). The count on a marker is paper on the two ends and ink on
>       the three in the middle. The bars of the other ranges are a steel grey-blue (`--steel`,
>       `#7b8ba3`); what a range leaves out stays ash, and what is chosen stays ink.
> 28. **Milestone 14, the analysis (2026-12-16).** What changes of section 4.12:
>     - **Where.** Next to the big map the column has two tabs, List and Analysis (`?tab=analysis`,
>       a step of the history). In the table view the analysis is under the small map while
>       nothing is open, in the place of the hint "Select a listing to see it here." The list
>       keeps its page and its place behind it. The phone has none yet (milestone 17).
>     - **What.** It is about the listings the filters keep. Price, price per m² and area each
>       say the median in large type, with bars (the heat colours for the price per m²) and
>       under them a line with the half of the listings around the median. Then the days on
>       market, the share that asks less than it once did, and the furnished share of the rents.
>     - **By bedrooms.** A table of medians, of the price per m² or of the price. A rent is cut by
>       furnishing. The portal does not say it of a sale, which is cut by type instead, or has
>       one column when a type is chosen. The filters of bedrooms and furnishing do not shorten
>       the table, which is there to compare; a median of fewer than 15 listings is grey.
>     - **No Recharts.** The bars are CSS, as in the filters, so no package is added and the
>       versions planned for `recharts` and `react-is` wait for the price history, if it needs them.
>       The `color` key is not needed: the colours of the map came with amendment 25.
>     - **No hexagons.** The grid that amendment 26 left for this milestone is not built: nobody
>       has asked for it, and the colours of the markers stay.
>     - **No price limits for the sales.** Some 22 of the 15,542 have an impossible price per m²,
>       from an area typed wrong on the portal (under 20 or above 500 UF/m²). Offered a limit, the
>       owner said it is not needed. A median does not notice them.
>     - Checked on the 17,866 real listings: the medians, the quartiles, the days and the price
>       cuts are those of `percentile_cont` in SQL, for four sets of filters.
> 29. **Milestone 15, the comparison (2026-12-16).** What changes of section 4.11:
>     - **The picks are the tab's, not the address's.** They are kept in the tab's session storage
>       (`state/compareStore.ts`), one selection for the rents and one for the sales. In the
>       address, as planned, Back would undo a pick made inside an open listing, since opening
>       it is a step of the history. `cmp` holds the comparison that is open (`?cmp=ID1,ID2`), a step
>       that Back closes; there is no `cmpo`. A link or a reload that has `cmp` makes those the picks.
>     - **Where a listing is picked.** Over the corner of the cover in a row of the list, third
>       among the buttons of a row of the table, and with its name in the panel of a listing. A
>       picked one shows its letter there, always. The letters go by the order of picking, and
>       close up when one is taken out.
>     - **The bar** at the foot of the page is there while something is picked, and says what is
>       missing while it is one alone.
>     - **The specifications too.** The pages of the listings were not read when 4.11 was written.
>       Those that tell the listings apart have a row each; those that are the same in all of them
>       go in one line, "The same in all": a page states some forty, and most say "Sí".
>     - **The total area** comes from the page: of 17,210 listings with their page read, the card
>       has it for some 100. So does the panel of a listing now, where an apartment's was a dash.
>     - **The letters on the map** are a disc at the corner of the marker, so the colour of its
>       price per m² stays in sight. They also show for a listing the filters leave out.
>     - **The best of a row** says `Lowest` or `Largest`, in the same places as planned. None is
>       marked when they are all the same, or when only one has the figure.
>     - What the user made of a listing (favourite, discarded, note) is read there, not changed.
>     - The phone has none yet (milestone 17), whatever `cmp` says.
> 30. **Milestone 16, the price history (2026-12-16).** What changes of sections 4.8 and 4.9. No
>     change of the database: `price_history_v` was there since migration 003.
>     - **In the panel** of a listing whose price changed there is a section "Price history": a
>       line of how it moved, up to the day the listing was last seen, and under it each price
>       with its date and its change, newest first, as published. For a rent it is the rent
>       alone, without the common expenses, and it says so. A listing that never changed has one
>       line among its facts instead: `Price change: None since 04-12-2026`.
>     - **No Recharts.** Nearly every listing that changed did it once, which is a line with one
>       step: an SVG path of a few characters (`domain/priceHistory.ts`, the planned
>       `priceSeries.ts`). Its bottom is 20% under the highest price, or the lowest price when
>       that is lower, so a cut of 1% does not look like a fall to nothing. No package is added.
>     - **One rule for a price cut**, for its tag, its filter and the analysis: at least 1% under
>       the highest price the listing was seen at. The tag says it in whole percents, rounded
>       down (`↓ 5 %`), so one that says 5 is among those of the filter of 5% or more. It goes
>       where the tags of the house and the project go.
>     - **The filter** is one key, `cut`, with the values 1, 5 and 10, instead of `drop` and
>       `dropmin`: three buttons with their counts, like the bedrooms. A change of mode keeps it.
>     - **A project has none of it**, not even in the comparison: its price is the lowest of its
>       homes, so a change is not one home's.
>     - Checked on the real rows: for the 288 listings with a change, the steps are as many as
>       `price_change_count` says and the last one moves what `price_change_pct` says. The cuts
>       of 1, 5 and 10% are 128, 76 and 20 of the rents, and 76, 18 and 3 of the sales.
> 31. **Milestone 17, polish (2026-12-16).** What changes of sections 4.16, 4.17 and 5.5:
>     - **The phone has the analysis as a third view** (`Map | List | Analysis`), not as a sheet
>       from the menu. In the address it is `tab=analysis` whatever `v` says, so a link to the
>       analysis made on a computer opens it on a phone too.
>     - **The phone has the comparison**, over the whole screen: the listings side by side in
>       columns of at least 160 px that scroll sideways, and the name of each row on a line of
>       its own over its figures, because a column of names would leave room for one listing.
>       "Show on the map" closes it and goes to the map. The bar of the picked listings is under
>       the one of the map, 56 px high, with covers of 44 px.
>     - **One line says that something is wrong with all the results** (`StateNotice`), and on a
>       normal day there is none: no connection, or homes last seen on the portal more than 36
>       hours ago. It is measured on the listings of the mode, apartments and houses apart (one
>       search can fail while the others go on), not on `last_sync_at`, which is the newest of
>       all; that one is in the account's menu. "Load them again" is for a tab left open for days.
>     - **A rate that is not of today says its day** next to its value (`UF of 04-dic`), instead
>       of a banner after three days: the dollar has no value on weekends, which is nothing to
>       warn about.
>     - **A skip link** ("Skip to the listings") is the first thing the Tab key reaches. It goes to
>       what is open, to the row the keyboard was on, or to the count.
>     - The titles of the listings are marked as Spanish, so a screen reader says them well in
>       a page that is in English, and the note of a range is read with its two fields.
>     - **axe finds nothing wrong in any view**, on a computer or on a phone, with all its rules and
>       not only the serious ones (`a11y.spec.ts`). Two things came from it: a choice of the filters
>       is named by what is seen on it (`5+ bedrooms 9 listings`, not `5 or more bedrooms, …`), so
>       that it can be pressed by voice, and the name of the app and the mode are inside the search
>       region of the filters, since nothing on the page may be outside of one.
>     - Down to 320 px wide nothing is cut and the page does not scroll sideways (`narrow:`).
>     - The phone's map has no zoom buttons: two fingers do it. They are the owner's to ask for.
> 32. **The listings load in three parts at once (2026-12-16).** What changes of amendment 9:
>     - With the 15,589 real sales one chain of 16 pages took 14 to 19 s (from Europe, a round trip
>       of 0.2 s). Now each load asks for three parts at once, by the last digit of the id
>       (`ID_PARTS`), and each part is a chain of pages as before, with its own count and its own
>       second try: 5 to 7 s.
>     - **More parts are worse, not better.** The database needs 40 to 80 ms for a page, but the
>       server is small and shared: with four parts the requests begin to wait, and with ten the
>       load took 37 s, because a request failed and everything began again. Measured on the real
>       data with the app itself; the mock cannot show it.
>     - The figures next to "Loading listings…" are the sums of the three, and come once each part
>       has said how many it has.

Repo root: `C:/Users/c-wie/Python Projects/portal-inmobiliario/` (paths below are relative to it unless absolute). Nothing was created or changed while writing this; every database statement I ran was a read-only SELECT.

What changed after review, in short:
- **Security:** function default privileges are revoked globally, the storage policy allows signing only, anonymous sessions are blocked by restrictive policies, and the dashboard lockdown comes before any grant.
- **Data correctness:** an undated listing seen on the first scrape day now has an unknown age (no "Nuevo", no age filter match); the publication date is written once; price drops are measured against the historical maximum.
- **UX:** hover never moves the camera; popups pick their own anchor; the phone layout has no draggable sheet; favourites and notes survive delisting.
- **Scope:** the fake Supabase protocol server is replaced by a small API interface with an in-memory mock; E2E runs locally, not in CI; the listed extras move to a v1.1 backlog.
- **Sequence:** a walking skeleton on real data, deployed to Vercel, comes right after the scaffold; extras are ordered favourites, analysis, comparator, price history.

## 0. Verified facts that change the plan

Checked today with read-only queries through `database.get_engine()`, by reading the four pipeline files, and against upstream sources (Supabase storage and auth, PostgREST, TanStack Query docs, shadcn registry, npm, Playwright README).

1. **Current data differs from the brief.**
   - 2,197 rows in `property_data`: 1,995 active and 202 delisted. All delistings happened between 02:15 and 03:10 on the first day (reruns).
   - Every row has `inserted_at = 2026-12-04 01:59:39`.
   - 2,197 history rows, one version each.
   - 1,404 distinct active coordinates; largest groups are 18 (2 groups), 12 (2), 11 (2).
   - No nulls in price, currency, lat, lon, title or url; no `bedrooms = 0`.
2. **Publication dates will be nearly complete.** Of 1,195 listings already visited (they have a cover), 1,189 have `published_date_approx` (99.5%). 990 active listings are still waiting for the backfill. Dated active listings today: 200 within 3 days, 523 within 30, 109 older than 90.
3. **Default privileges still auto-expose new objects.**
   - `pg_default_acl` for `postgres` in `public` grants tables, sequences and functions to `anon`, `authenticated` and `service_role`.
   - There is no global entry for `postgres`, so every new function also gets EXECUTE for PUBLIC. A per-schema revoke cannot remove that.
   - `public.rls_auto_enable()` shows `=X/postgres` (PUBLIC execute) in its ACL.
4. **RLS is switched on automatically.** Event trigger `ensure_rls` enables RLS on `CREATE TABLE`, `CREATE TABLE AS` and `SELECT INTO` in `public`.
5. **The pipeline cannot be locked out.** `postgres` has `rolbypassrls = true`, owns the three tables, and `relforcerowsecurity` is false.
6. **Role simulation works.** `postgres` can `set local role anon` or `authenticated` inside a transaction. `postgres` can read `auth.users`, which is empty.
7. **Storage.**
   - `storage.objects` has no policies; bucket `property-pictures` is private and holds 1,150 objects.
   - `storage.allow_any_operation(text[])` exists and strips a `storage.` prefix on both sides.
   - Upstream operation names are `storage.object.sign` and `storage.object.sign_many`.
   - The batch signing route accepts at most 1,000 paths per request (`MAX_OBJECTS_PER_REQUEST = 1000`).
8. **Auth settings are readable.** The auth server exposes `GET /auth/v1/settings`, which returns `disable_signup` and `external.anonymous_users`. This gives a side-effect-free check that sign-ups are closed.
9. **PostgREST partial upsert.** `ON CONFLICT ... DO UPDATE SET` lists only the columns present in the payload, so sending `{user_id, property_id, note}` leaves `status` untouched.
10. **TanStack Query 5 mutation scopes.** Mutations with the same `scope.id` run one after another.
11. **View cost and size.** The revised `listings_v` body, run as a plain SELECT with stand-in rates, returns all 2,197 rows in well under 0.5 s including network. The client column subset for 1,995 active rows is 1.6 MB of JSON before compression.
12. **Furnished premium.** Median UF/m² by bedrooms, furnished against unfurnished: 1D 0.600 / 0.491, 2D 0.540 / 0.420, 3D 0.489 / 0.371, 4D 0.438 / 0.351. Any price-per-m² comparison must segment by furnished.
13. **Database basics.** Postgres 17.12, server time zone UTC, `authenticated` has `statement_timeout=8s`, `anon` 3s, `authenticator` has `lock_timeout=8s`.
14. **mindicador.cl shape.** `GET /api/uf` and `/api/dolar` return `{serie:[{fecha:"2026-12-04T03:00:00.000Z", valor:41467.45}, ...]}` for about the last 30 values. The dollar has weekend gaps, so lookups are "latest on or before".
15. **MapLibre 6.20 + Vite.**
    ```ts
    import { setWorkerUrl } from 'maplibre-gl';
    import 'maplibre-gl/dist/maplibre-gl.css';
    import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
    setWorkerUrl(workerUrl);
    ```
    - Named or namespace imports only; WebGL2 required; no `map.transform`.
    - `GeoJSONSource.setData` takes one argument; `GeoJSONSource.getData()` returns the full data.
    - `querySourceFeatures` is tile-based and can return duplicates, so it is never used for counts.
    - A circle layer with `circle-opacity: 0` stays queryable.
16. **react-map-gl 8.1.3.**
    - Supports MapLibre 6 through `mapLib={maplibregl}` (namespace import).
    - `<Source>` calls `setData` when the prop changes, so the data object is memoized.
    - `<Popup>` picks its anchor dynamically when `anchor` is unset.
    - `mouseleave` is not fired when the pointer leaves the canvas while over a feature.
17. **TanStack Table 9.3.1.** `useTable`, required `features` (`tableFeatures({...})`), `createColumnHelper<typeof features, T>()`, `<table.FlexRender>`; row, cell and column methods cannot be destructured.
18. **TypeScript 7.0.2.** No compiler API and no `tsserver.js`; `baseUrl` is an error; `types` defaults to `[]`. The fallback pin is `typescript@~6.0.3`.
19. **Tooling facts from the reviews, re-checked where cheap.**
    - shadcn `chart` declares `recharts@3.8.0`; shadcn `sonner` declares `next-themes`; shadcn `sheet` needs only `radix-ui`.
    - `vaul` latest is 1.1.2 from 2024-12-14 and is unmaintained.
    - Playwright coordinate tools (`browser_mouse_move_xy`, `browser_mouse_click_xy`) need `--caps=vision`.
    - Vitest's default include also matches `*.spec.ts`.
    - Git has `core.autocrlf=true` and the repo has no `.gitattributes`.
20. **Hosting.** Vercel `ignoreCommand` exits 0 to skip and 1 to build, and runs in the Root Directory. GitHub Actions current majors are checkout v7, setup-node v7 and upload-artifact v7.

## 1. Architecture overview

| Decision | Choice | Rationale |
|---|---|---|
| App shape | Static Vite 8 + React 19 SPA in `web/`, no server code | Supabase is the backend; static hosting is free. |
| Language and checks | TypeScript `~7.0.2`, Biome 2.6 (no ESLint) | Nothing in the chain needs the TS compiler API. `npm run typecheck` is the source of truth, not the editor. |
| Data access | supabase-js with the publishable key; `authenticated` role only; reads through three `security_invoker` views | Grants plus RLS are the security boundary. |
| API seam | `src/api/types.ts` defines an `Api` interface; `supabaseApi.ts` is the real one, `mockApi.ts` is in-memory | Mock mode needs no fake HTTP protocol. The mock is loaded by dynamic import only in mode `mock`. |
| Derived fields | SQL views compute CLP/UF price, price per m², listing age, price change and drop from peak | One source of truth. Every conversion uses today's rates, so the badge, filter and chart always agree. |
| Fetch strategy | Load all active rows once (parallel pages of 1,000 ordered by `id`, count checked), then filter, sort and aggregate in memory | About 2,000 rows; no per-filter round trips. |
| Boundary validation | Zod 4 schemas are the TypeScript contract | No Supabase CLI. Row fields keep SQL names. |
| Server cache | TanStack Query 5 | Caching, lazy queries, serial optimistic mutations. |
| URL state | nuqs 2.10 | Shareable, survives reload, Back closes panels. |
| Ephemeral state | Zustand 5 with `subscribeWithSelector` (hover, active row) | Hover re-renders only the affected rows; the map is updated imperatively. |
| Map | MapLibre GL JS 6.20 through `react-map-gl/maplibre` 8.1.3, OpenFreeMap Positron, one GeoJSON source | GPU circles, feature-state, no key. |
| Co-located listings | One feature per distinct coordinate with a count label; no clustering | Clustering never separates identical points. |
| Camera rule | Hover never moves the map; only selection may pan | Required by the UX review; the docked map fits the visible set instead. |
| Table | TanStack Table 9 (`rowSortingFeature` only, `manualSorting`) + TanStack Virtual 3 | The same sorted array feeds the list, the table and previous/next. |
| UI kit | shadcn/ui (Radix) + Tailwind 4 + lucide-react; Recharts 3 through shadcn `chart`; shadcn `sheet` on phone | No `vaul`, no `next-themes`. |
| Auth | Supabase email + password, one hand-made user, sign-ups off; no router | Lowest effort. |
| Pictures | Private bucket; all cover paths signed once per week in chunks of 500, kept in one cached map | No batching library; stable URLs keep the browser cache useful. |
| Exchange rates | The pipeline stores daily UF and USD from mindicador.cl in `exchange_rates` | The browser has no third-party runtime dependency. |
| Migrations | Numbered SQL files in `sql/migrations/`, applied by `migrate.py`, tracked in `schema_migrations` | Reuses `get_engine`; no new dependencies. |
| Tests | Vitest for pure functions; Playwright E2E against mock mode, run locally | CI runs lint, types, unit tests and build only. |
| Theme | Light only | Positron is light. |

Deferred to v1.1 (specified but not built in v1):
- the delisted-listings layer and the "Buscar en esta zona" button;
- `price` and `age` colour modes;
- the 7-day and 30-day drop windows;
- the analysis scatter plot and the per-listing market position;
- comparator sparklines;
- the column visibility menu;
- single-key shortcuts;
- a `details_checked_at` column in the pipeline.

## 2. Database changes

### 2.1 How migrations are applied and tracked

- Files: `sql/migrations/NNN_name.sql`. Never edit an applied file; changes go in a new file.
- Ownership rule: tables written by Python are defined only in `database.py` (`exchange_rates`, `schema_migrations`). Web-only objects (user state, views, grants, policies) exist only in SQL.
- New `migrate.py` at the repo root:
  - `python migrate.py --status` is read-only: it lists applied and pending files and warns when an applied file's checksum changed. If `schema_migrations` does not exist, everything is pending.
  - `python migrate.py --dry-run` prints the pending file names.
  - `python migrate.py` does the following:
    1. Calls `create_missing_tables(engine)`.
    2. Runs each pending file in name order, one `engine.begin()` transaction per file.
    3. In each transaction: `set local lock_timeout = '500ms'` (below the server's 1 s `deadlock_timeout`, so the migration and not the pipeline gives up), then the file text through the driver cursor (`conn.connection.cursor().execute(sql)`, no parameters, so `%` is never interpolated), then an insert of `(version, filename, checksum, applied_at)`.
  - Files are read with `Path.read_text(encoding='utf-8')`. The checksum is sha256 over `text.replace('\r\n', '\n').encode('utf-8')`.
- New `verify_db.py`: runs the checks in 2.7 and prints PASS, FAIL or SKIP per check; exits 1 on any FAIL.
- New `export_user_state.py`: writes `user_listing_state` to `backups/user_listing_state_YYYYMMDD.csv` (the folder is gitignored). It never replaces an existing backup: a second export on the same day gets `_HHMMSS` in its name.
- New `sql/README.md`: rollback order and statements (2.8).
- Rules: ask before `python migrate.py` and before `python verify_db.py --write-checks`. Do not run `migrate.py` while a pipeline run is in progress (the "Daily sync" workflow, or a local `fetch_data.py` / `listing_details.py`); check the Actions tab and for recent writes first.

### 2.2 `sql/migrations/001_default_privileges.sql`

```sql
-- Future objects created by postgres are no longer exposed to the browser roles by default.

-- 1. Functions: Postgres grants EXECUTE to PUBLIC on every new function unless the GLOBAL default
--    says otherwise. A per-schema default can only add privileges, so this must be global.
alter default privileges for role postgres revoke execute on functions from public;

-- 2. The per-schema defaults this project was created with.
alter default privileges for role postgres in schema public revoke all on tables    from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;

-- 3. Helper installed under the old defaults (event-trigger function, not callable through the API).
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;

-- Rollback:
--   alter default privileges for role postgres grant execute on functions to public;
--   alter default privileges for role postgres in schema public grant all on tables    to anon, authenticated;
--   alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated;
--   alter default privileges for role postgres in schema public grant all on functions to anon, authenticated;
```

### 2.3 `sql/migrations/002_user_listing_state.sql`

```sql
-- Per-user state of a listing: favorite / discarded (mutually exclusive) and a free-text note.
create table if not exists public.user_listing_state (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  property_id text not null references public.property_data (id) on delete cascade,
  status      text,  -- 'favorite' | 'discarded' | NULL (row kept only for its note)
  note        text,
  created_at  timestamp without time zone not null default (now() at time zone 'America/Santiago'),
  updated_at  timestamp without time zone not null default (now() at time zone 'America/Santiago'),
  primary key (user_id, property_id),
  constraint user_listing_state_status_check check (status in ('favorite', 'discarded')),
  constraint user_listing_state_note_check check (note is null or char_length(note) <= 4000)
);

alter table public.user_listing_state enable row level security;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := (now() at time zone 'America/Santiago');
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public, anon, authenticated;

drop trigger if exists user_listing_state_set_updated_at on public.user_listing_state;
create trigger user_listing_state_set_updated_at
before update on public.user_listing_state
for each row execute function public.set_updated_at();

-- Rollback (loses favorites and notes; run export_user_state.py first):
--   drop table if exists public.user_listing_state;
--   drop function if exists public.set_updated_at();
```

### 2.4 `sql/migrations/003_views.sql`

The `listings_v` body below ran today as a plain SELECT with a stand-in rates CTE. The `create view` statements have not been run.

```sql
-- One row of context: Chile time, the latest known rates on or before today, when tracking
-- started (first scrape) and when the last scrape ran.
create or replace view public.current_rates_v
with (security_invoker = true) as
select
  t.now_cl,
  t.now_cl::date as today_cl,
  uf.rate_date   as uf_date,
  uf.clp_value   as uf_clp,
  usd.rate_date  as usd_date,
  usd.clp_value  as usd_clp,
  (select min(p.inserted_at)::date from public.property_data p) as tracking_start_date,
  (select max(p.last_seen_at)       from public.property_data p) as last_sync_at
from (select (now() at time zone 'America/Santiago') as now_cl) t
left join lateral (
  select e.rate_date, e.clp_value from public.exchange_rates e
  where e.currency = 'CLF' and e.rate_date <= t.now_cl::date
  order by e.rate_date desc limit 1
) uf on true
left join lateral (
  select e.rate_date, e.clp_value from public.exchange_rates e
  where e.currency = 'USD' and e.rate_date <= t.now_cl::date
  order by e.rate_date desc limit 1
) usd on true;

-- One row per listing with everything the list, map and table need.
-- Every conversion uses the current rates, so UF or dollar movement never counts as a price change.
create or replace view public.listings_v
with (security_invoker = true) as
with h as (
  select hh.property_id, hh.version, hh.price, hh.currency,
         lag(hh.price)    over w as prev_price,
         lag(hh.currency) over w as prev_currency,
         row_number()     over w as rn,
         (case hh.currency
            when 'CLP' then hh.price
            when 'CLF' then hh.price * r.uf_clp
            when 'USD' then hh.price * r.usd_clp end)::numeric as price_clp_now
  from public.property_history hh
  cross join public.current_rates_v r
  window w as (partition by hh.property_id order by hh.version)
),
history_stats as (
  select property_id,
         count(*)::int as version_count,
         (count(*) filter (where rn > 1 and (price is distinct from prev_price
                                             or currency is distinct from prev_currency)))::int
           as price_change_count,
         max(price_clp_now) as max_price_clp
  from h
  group by property_id
),
last_change as (
  select distinct on (property_id)
         property_id, version as price_changed_at, prev_price, prev_currency
  from h
  where rn > 1
    and (price is distinct from prev_price or currency is distinct from prev_currency)
  order by property_id, version desc
)
select
  p.id, p.title, p.url, p.lat, p.lon,
  p.price, p.currency,
  round(n.price_clp) as price_clp,
  case when p.currency = 'CLF' then round(p.price::numeric, 2)
       else round(n.price_clp / r.uf_clp, 2) end as price_uf,
  p.bedrooms, p.bathrooms, p.useful_area_m2, p.total_area_m2,
  n.area_m2,
  round(n.price_clp / n.area_m2) as price_clp_per_m2,
  round(n.price_clp / r.uf_clp / n.area_m2, 3) as price_uf_per_m2,
  p.furnished,
  p.inserted_at as first_seen_at, p.updated_at, p.last_seen_at, p.delisted_at,
  (p.delisted_at is null) as is_active,
  p.published_date_approx,
  n.listed_date,
  n.listed_date_source,
  (n.end_date - n.listed_date)        as days_on_market,      -- NULL when the date is unknown
  (n.end_date - p.inserted_at::date)  as min_days_on_market,  -- lower bound: days we have seen it
  pic.storage_path as cover_path,
  lc.price_changed_at, lc.prev_price, lc.prev_currency,
  round(n.prev_price_clp) as prev_price_clp,
  case when n.prev_price_clp > 0
       then round((n.price_clp - n.prev_price_clp) / n.prev_price_clp * 100, 1) end
    as price_change_pct,
  round(n.max_price_clp) as max_price_clp,
  case when n.max_price_clp > 0
       then round((n.price_clp - n.max_price_clp) / n.max_price_clp * 100, 1) end
    as drop_from_peak_pct,
  coalesce(hs.price_change_count, 0) as price_change_count,
  coalesce(hs.version_count, 0) as version_count
from public.property_data p
cross join public.current_rates_v r
left join last_change   lc on lc.property_id = p.id
left join history_stats hs on hs.property_id = p.id
left join public.property_pictures pic on pic.property_id = p.id and pic.position = 0
cross join lateral (
  select
    (case p.currency
       when 'CLP' then p.price
       when 'CLF' then p.price * r.uf_clp
       when 'USD' then p.price * r.usd_clp end)::numeric as price_clp,
    (case lc.prev_currency
       when 'CLP' then lc.prev_price
       when 'CLF' then lc.prev_price * r.uf_clp
       when 'USD' then lc.prev_price * r.usd_clp end)::numeric as prev_price_clp,
    coalesce(nullif(p.useful_area_m2, 0), nullif(p.total_area_m2, 0))::numeric as area_m2,
    coalesce(p.delisted_at::date, r.today_cl) as end_date,
    -- A listing first seen on the day tracking started has no known listing date.
    case when p.published_date_approx is not null then p.published_date_approx
         when p.inserted_at::date > r.tracking_start_date then p.inserted_at::date
    end as listed_date,
    case when p.published_date_approx is not null then 'published'
         when p.inserted_at::date > r.tracking_start_date then 'first_seen'
         else 'unknown' end as listed_date_source
) m
cross join lateral (
  select m.price_clp, m.prev_price_clp, m.area_m2, m.end_date, m.listed_date, m.listed_date_source,
         greatest(hs.max_price_clp, m.price_clp) as max_price_clp
) n;

-- Price series of one listing (query with property_id = eq.<id>), converted with the current rates.
create or replace view public.price_history_v
with (security_invoker = true) as
select
  h.property_id, h.version, h.price, h.currency,
  round(n.price_clp) as price_clp,
  case when h.currency = 'CLF' then round(h.price::numeric, 2)
       else round(n.price_clp / r.uf_clp, 2) end as price_uf
from public.property_history h
cross join public.current_rates_v r
cross join lateral (
  select (case h.currency
            when 'CLP' then h.price
            when 'CLF' then h.price * r.uf_clp
            when 'USD' then h.price * r.usd_clp end)::numeric as price_clp
) n;

-- Rollback: drop view if exists public.price_history_v, public.listings_v, public.current_rates_v;
-- Later column changes: new migration with drop view + create view + the grants from 004 again.
```

Semantics the app relies on:
- **Listing date.** `listed_date_source` is `published` (portal date), `first_seen` (first seen after the first scrape day) or `unknown` (seen since tracking started, no portal date). For `unknown`, `listed_date` and `days_on_market` are NULL and `min_days_on_market` is the lower bound.
- **Last price change.** `price_change_pct` (negative means a drop) and `price_changed_at`.
- **Drop from peak.** `drop_from_peak_pct` is the current price against the highest price ever seen, at current rates. It is 0 when there is no drop and never positive.
- **Area.** `area_m2` is the useful area, falling back to the total area.
- **JSON output.** Numerics arrive as numbers, timestamps as naive strings (`"2026-12-04T01:59:39.275844"`), dates as `"YYYY-MM-DD"`.

### 2.5 `sql/migrations/004_grants_and_policies.sql`

```sql
-- 1. RLS on every table (explicit, although the ensure_rls event trigger already does it).
alter table public.exchange_rates     enable row level security;
alter table public.schema_migrations  enable row level security;
alter table public.user_listing_state enable row level security;

-- 2. Reset: the browser roles hold nothing (also removes TRUNCATE and MAINTAIN, which RLS does not cover).
revoke all on table
  public.property_data, public.property_history, public.property_pictures,
  public.exchange_rates, public.schema_migrations, public.user_listing_state,
  public.current_rates_v, public.listings_v, public.price_history_v
from public, anon, authenticated;

-- 3. Signed-in users: read-only on data, insert and update on their own state rows.
grant select on table
  public.property_data, public.property_history, public.property_pictures, public.exchange_rates,
  public.current_rates_v, public.listings_v, public.price_history_v
to authenticated;
grant select, insert, update on table public.user_listing_state to authenticated;

-- 4. Read policies (the pipeline connects as postgres: table owner with BYPASSRLS, unaffected).
drop policy if exists "authenticated read" on public.property_data;
create policy "authenticated read" on public.property_data
  for select to authenticated using (true);

drop policy if exists "authenticated read" on public.property_history;
create policy "authenticated read" on public.property_history
  for select to authenticated using (true);

drop policy if exists "authenticated read" on public.property_pictures;
create policy "authenticated read" on public.property_pictures
  for select to authenticated using (true);

drop policy if exists "authenticated read" on public.exchange_rates;
create policy "authenticated read" on public.exchange_rates
  for select to authenticated using (true);

-- 5. Own-row policies for the per-user table.
drop policy if exists "own rows select" on public.user_listing_state;
create policy "own rows select" on public.user_listing_state
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "own rows insert" on public.user_listing_state;
create policy "own rows insert" on public.user_listing_state
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "own rows update" on public.user_listing_state;
create policy "own rows update" on public.user_listing_state
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- 6. Defence in depth: an anonymous sign-in is also "authenticated"; it must see nothing.
drop policy if exists "no anonymous sessions" on public.property_data;
create policy "no anonymous sessions" on public.property_data
  as restrictive for all to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true);

drop policy if exists "no anonymous sessions" on public.property_history;
create policy "no anonymous sessions" on public.property_history
  as restrictive for all to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true);

drop policy if exists "no anonymous sessions" on public.property_pictures;
create policy "no anonymous sessions" on public.property_pictures
  as restrictive for all to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true);

drop policy if exists "no anonymous sessions" on public.exchange_rates;
create policy "no anonymous sessions" on public.exchange_rates
  as restrictive for all to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true);

drop policy if exists "no anonymous sessions" on public.user_listing_state;
create policy "no anonymous sessions" on public.user_listing_state
  as restrictive for all to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true);

notify pgrst, 'reload schema';

-- Rollback: drop the twelve policies and
--   revoke all on table <the nine objects> from authenticated;   (back to "RLS on, nothing readable")
```

`service_role` grants are left untouched. `FORCE ROW LEVEL SECURITY` is never used. The app never deletes state rows, so DELETE is not granted.

### 2.6 `sql/migrations/005_storage_policy.sql`

```sql
-- Lets a signed-in, non-anonymous user create signed URLs for the private bucket, and nothing else
-- (no listing, no direct authenticated download).
drop policy if exists "authenticated can sign property pictures" on storage.objects;
create policy "authenticated can sign property pictures"
on storage.objects for select to authenticated
using (
  bucket_id = 'property-pictures'
  and storage.allow_any_operation(array['storage.object.sign', 'storage.object.sign_many'])
  and ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true)
);

-- Rollback: drop policy if exists "authenticated can sign property pictures" on storage.objects;
```

Fallback, only if signing returns an error in milestone 5: a new file `006_storage_policy_broad.sql` that recreates the policy without the `storage.allow_any_operation(...)` line.

### 2.7 Verification checks (`verify_db.py`)

V1 to V6 run inside `set transaction read only`. V7 uses HTTP GET only. V8 runs only with `--write-checks`.

```sql
-- V1 objects: exactly these exist in public, owned by postgres.
--    Tables (relrowsecurity t, relforcerowsecurity f): property_data, property_history,
--    property_pictures, exchange_rates, schema_migrations, user_listing_state.
--    Views (reloptions contains security_invoker=true): current_rates_v, listings_v, price_history_v.
--    Any other relation in public is a FAIL.
select c.relname, c.relkind, c.relowner::regrole, c.relrowsecurity, c.relforcerowsecurity, c.reloptions
from pg_class c
where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v','m','p','f') order by 1;

-- V2 privilege matrix over EVERY relation in public.
--    Expected true: authenticated SELECT on property_data, property_history, property_pictures,
--    exchange_rates and the 3 views; authenticated SELECT, INSERT, UPDATE on user_listing_state.
--    Everything else false, including every anon privilege, TRUNCATE and MAINTAIN.
select c.relname, r.rolname, p.priv, has_table_privilege(r.rolname, c.oid, p.priv) as granted
from pg_class c
cross join (values ('anon'), ('authenticated')) as r(rolname)
cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) as p(priv)
where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v','m','p','f');

-- V3 policies: exactly 4 "authenticated read" (SELECT, permissive), 3 "own rows ..." on
--    user_listing_state, 5 "no anonymous sessions" (ALL, restrictive), and 1 policy on storage.objects
--    whose qual contains 'property-pictures' and 'allow_any_operation'. All roles = {authenticated}.
select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies where schemaname in ('public','storage') order by 1,2,3;

-- V4a global function default: an entry exists and PUBLIC is not in it.
select exists (select 1 from pg_default_acl d
               where d.defaclrole = 'postgres'::regrole and d.defaclnamespace = 0
                 and d.defaclobjtype = 'f') as has_global_entry,                      -- t
       exists (select 1 from pg_default_acl d, aclexplode(d.defaclacl) a
               where d.defaclrole = 'postgres'::regrole and d.defaclnamespace = 0
                 and d.defaclobjtype = 'f' and a.grantee = 0) as public_can_execute;  -- f
-- V4b per-schema defaults: expect 0 rows.
select d.defaclobjtype, a.grantee::regrole
from pg_default_acl d join pg_namespace n on n.oid = d.defaclnamespace, aclexplode(d.defaclacl) a
where n.nspname = 'public' and d.defaclrole = 'postgres'::regrole
  and a.grantee in ('anon'::regrole, 'authenticated'::regrole);
-- V4c functions in public: expect 0 rows.
select p.oid::regprocedure
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.prorettype not in ('trigger'::regtype, 'event_trigger'::regtype)
  and (has_function_privilege('anon', p.oid, 'EXECUTE')
       or has_function_privilege('authenticated', p.oid, 'EXECUTE'));

-- V5 data sanity
select (select count(*) from public.property_data)                       as base_rows,
       (select count(*) from public.listings_v)                          as view_rows,    -- equal
       (select count(*) from public.listings_v where price_clp is null)  as missing_clp,  -- 0
       (select count(*) from public.listings_v
         where (listed_date_source = 'unknown') <> (days_on_market is null)
            or days_on_market < 0)                                       as bad_age_rows, -- 0
       (select count(*) from public.price_history_v)
         = (select count(*) from public.property_history)                as history_ok;   -- t
select listed_date_source, count(*) from public.listings_v where is_active group by 1;    -- printed
select * from public.current_rates_v;
-- one row; uf_clp and usd_clp not null; today_cl - uf_date <= 3 (FAIL above 7);
-- today_cl - usd_date <= 5; tracking_start_date not null.

-- V6 role simulation, each block in its own read-only transaction that is rolled back.
begin; set transaction read only; set local role anon;
  select count(*) from public.listings_v;                 -- expect ERROR: permission denied
rollback;
begin; set transaction read only; set local role authenticated;
  select set_config('request.jwt.claims',
    '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  select count(*) from public.listings_v;                 -- expect = base_rows
  select count(*) from public.price_history_v;            -- expect = history rows
  select count(*) from public.user_listing_state;         -- expect 0 (other users invisible)
rollback;
begin; set transaction read only; set local role authenticated;
  select set_config('request.jwt.claims',
    '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":true}', true);
  select count(*) from public.listings_v;                 -- expect 0 (restrictive policy)
rollback;
```

V7, API checks (HTTP GET only):
- Inputs: the URL from `SUPABASE_URL`; the publishable key from `SUPABASE_PUBLISHABLE_KEY` or from `VITE_SUPABASE_PUBLISHABLE_KEY` in `web/.env.local` (read with `dotenv_values`). SKIP when the key is missing. Never print the key.
- `GET {url}/auth/v1/settings` with header `apikey`: expect `disable_signup == true` and `external.anonymous_users == false`.
- `GET {url}/rest/v1/listings_v?select=id&limit=1` with only the publishable key: expect HTTP 401 or 403 and body code `42501`. The same for `property_data`.

V8, write checks (`--write-checks`, DML in one transaction that is always rolled back; needs the real user to exist, otherwise SKIP):
1. As `postgres`, read `A` = the single `auth.users.id` and two existing `property_data.id` values; `B` = a random uuid.
2. `set local role authenticated`, claims `sub = A`. `insert into public.user_listing_state (property_id, status) values (<id1>, 'favorite')` inserts 1 row. `update ... set note = 'x' where property_id = <id1>` updates 1 row and the status is still `favorite`.
3. Switch claims to `sub = B`. `select count(*)` returns 0. `update ... set note = 'hack'` affects 0 rows. Inside a savepoint, `insert ... (user_id, property_id) values (A, <id2>)` fails with `42501`.
4. Inside a savepoint, `delete from public.user_listing_state` fails with permission denied.
5. `rollback`.

The end-to-end check for signing is in the browser at milestone 5: `createSignedUrls` returns URLs, the image request returns HTTP 200, and `storage.from('property-pictures').list()` returns an empty list or an error.

### 2.8 Rollback order (`sql/README.md`)

Roll back in the order 005, 004, 003, 002, 001, using the statements in each file's footer. After each one, run `delete from public.schema_migrations where version = 'NNN';`.

Dropping `exchange_rates` needs three steps in this order:
1. Roll back 003 (the views depend on the table).
2. Remove the table from `database.py` and the calls from `fetch_data.py`.
3. `drop table public.exchange_rates;`

## 3. Pipeline changes (Python)

| File | Change |
|---|---|
| `.gitattributes` (new) | `* text=auto eol=lf`, `*.webp binary`, `*.png binary`, `*.pbf binary`. Then `git add --renormalize .` once (ask the user; it touches every file). |
| `.gitignore` | Add `.env.local`, `.env.*.local`, `backups/`, `.vercel/`. The `web/` ignores live in `web/.gitignore`. |
| `database.py` | Add imports and the two tables shown below. `create_missing_tables` is unchanged. `DATA_COLUMNS` and `property_history` are derived from `properties` only, so they are unaffected. |
| `exchange_rates.py` (new, same style as `listing_details.py`) | Functions below. |
| `fetch_data.py` | Add `logger = logging.getLogger(__name__)`. After the `with engine.begin(): sync_properties(...)` block, call `sync_exchange_rates(engine)` inside `try / except Exception: logger.exception(...)`. Then `download_listing_details(engine)`. The last line of `main()` is `check_rates_fresh(engine)`. |
| `listing_details.py` (date fix, required) | In `_save_listing_details`, write the date only once: `update(properties).where(properties.c.id == property_id, properties.c.published_date_approx.is_(None)).values(published_date_approx=page.published_date)`. Without it, a listing with no pictures is revisited daily and its date drifts forward one day per run. |
| `listing_details.py` (recommended, needs approval) | In `SupabaseStorage.upload`, add the header `'cache-control': 'max-age=31536000'`. It affects new uploads only; about 990 covers are still to be uploaded. |
| `migrate.py`, `verify_db.py`, `export_user_state.py`, `sql/README.md` (new) | As in section 2. |
| `requirements.txt`, `daily-sync.yml` | No change. |

`database.py` additions (add `CheckConstraint` and `Numeric` to the `sqlalchemy` import):

```python
exchange_rates = Table(
    'exchange_rates', metadata,
    Column('currency', Text, primary_key=True),    # same codes as property_data.currency: 'CLF' or 'USD'
    Column('rate_date', Date, primary_key=True),
    Column('clp_value', Numeric(14, 4), nullable=False),  # CLP value of one unit
    Column('source', Text, nullable=False),
    Column('fetched_at', DateTime, nullable=False),
    CheckConstraint("currency in ('CLF', 'USD')", name='exchange_rates_currency_check'),
    CheckConstraint('clp_value > 0', name='exchange_rates_value_check'),
)

schema_migrations = Table(
    'schema_migrations', metadata,
    Column('version', Text, primary_key=True),
    Column('filename', Text, nullable=False),
    Column('checksum', Text, nullable=False),
    Column('applied_at', DateTime, nullable=False),
)
```

`exchange_rates.py` contents:
- Constants: `API_URL = 'https://mindicador.cl/api'`, `INDICATORS = {'CLF': 'uf', 'USD': 'dolar'}`, `SOURCE = 'mindicador.cl'`, `MAX_ATTEMPTS = 3`, `REQUEST_TIMEOUT = 15`, `STALE_AFTER_DAYS = 7`.
- `parse_series(payload: dict) -> list[tuple[date, Decimal]]`: the date is `fecha[:10]` (Chilean midnight expressed in UTC is 03:00Z or 04:00Z, so the first 10 characters are the Chilean date); the value is `Decimal(str(valor))`.
- `fetch_series(session: requests.Session, indicator: str) -> dict`: `GET {API_URL}/{indicator}`; up to 3 attempts with 2 s and 4 s pauses; `raise_for_status`.
- `sync_exchange_rates(engine: Engine) -> int`, for each currency:
  1. Fetch the recent series (about 30 values).
  2. Upsert with `insert(exchange_rates).on_conflict_do_update(index_elements=['currency', 'rate_date'], set_={...})` inside `engine.begin()`.
  3. Log `'%s: %d rates stored, newest %s'`.
  4. Each currency is fetched, parsed and stored as one isolated unit: any exception is logged with `logger.exception` and the next currency still runs.
- `check_rates_fresh(engine: Engine, today: date | None = None, max_age_days: int = STALE_AFTER_DAYS) -> None`: raises `RuntimeError` when, for any currency in `INDICATORS` (CLF and USD), the newest date is older than 7 days or no value is stored.
- An `if __name__ == '__main__':` block with the same `logging.basicConfig`, so `python exchange_rates.py` does the first load.

No historical backfill is needed, because every view converts with the current rate. A gap of a few days heals on the next successful run.

Failure handling:
- The scrape is committed before rates are touched, and the caller catches every exception, so a rates failure can never block or roll back the scrape.
- The views keep working with the last known rate (UF moves about 0.01% per day).
- After 7 days without a UF or dollar value, `check_rates_fresh` fails the workflow run once the scrape and details are saved, so GitHub sends its failure email.
- The web app shows a banner when `uf_date` is more than 3 days behind `today_cl`.

## 4. Frontend design

### 4.1 Folder layout (`C:/Users/c-wie/Python Projects/portal-inmobiliario/web/`)

```
web/
  index.html  package.json  package-lock.json  .nvmrc (26)  .gitignore  README.md
  vite.config.ts            react() + tailwindcss(), alias "@" -> src, vitest "test" block
  tsconfig.json  tsconfig.app.json  tsconfig.node.json     ("paths": {"@/*": ["./src/*"]}, no baseUrl)
  biome.json  components.json  playwright.config.ts  vercel.json
  .env.example  .env.mock (committed, no secrets)  .env.local (gitignored)
  scripts/   make-fixtures.ts (self-contained)   check-bundle.mjs
  public/mock/cover-{1..4}.webp               placeholder covers used only by mockApi
  src/
    main.tsx  App.tsx  index.css (Tailwind 4 @theme tokens)
    i18n/es.ts                                 every UI string
    lib/      env.ts  supabase.ts  format.ts  dates.ts  stats.ts  text.ts  geo.ts  storage.ts  utils.ts
    api/      types.ts  index.ts  paging.ts  supabaseApi.ts  mockApi.ts
    data/     schema.ts  queryKeys.ts  queryClient.ts  listings.ts  rates.ts
              priceHistory.ts  userState.ts  coverUrls.ts
    domain/   quality.ts  filters.ts  sort.ts  locations.ts  colorScale.ts
              marketStats.ts  compare.ts  priceSeries.ts
    state/    urlState.ts  uiStore.ts
    auth/     AuthProvider.tsx  LoginPage.tsx
    app/      AppShell.tsx  Header.tsx  ListingsProvider.tsx  ErrorBoundary.tsx
              useMediaQuery.ts  useRowHover.ts  useGridKeyboard.ts  testHook.ts
    features/
      map/       ListingsMap.tsx  mapSetup.ts  map.css  layers.ts  useMapHighlight.ts
                 HoverPopup.tsx  MapLegend.tsx
      list/      ResultsList.tsx  ListingCard.tsx
      table/     ListingsTable.tsx  columns.tsx  TableRow.tsx
      filters/   FilterBar.tsx  RangeFilter.tsx  ChipGroup.tsx  ActiveFilterChips.tsx
                 MobileFilterSheet.tsx
      detail/    SidePanel.tsx  DetailPanel.tsx  GroupPanel.tsx  PriceHistory.tsx  NoteEditor.tsx
      userstate/ StatusButtons.tsx
      compare/   CompareTray.tsx  CompareDialog.tsx
      analysis/  AnalysisPanel.tsx  StatCards.tsx  Histogram.tsx  SegmentTable.tsx
      phone/     PhoneShell.tsx  PhoneMapCard.tsx
    components/  CoverImage.tsx  PriceText.tsx  Badges.tsx  EmptyState.tsx  ErrorState.tsx  ui/ (shadcn)
    mocks/fixtures/*.json                      generated, synthetic
  tests/e2e/   *.spec.ts  helpers.ts  assets/blank-style.json  assets/fonts/<fontstack>/0-255.pbf
```

Unit tests sit next to their module as `*.test.ts`.

Import boundaries (Biome `noRestrictedImports`):
- `@supabase/supabase-js` only in `lib/supabase.ts`.
- `lib/supabase` only in `api/supabaseApi.ts`.
- `api/mockApi` and `mocks/` only through the dynamic import in `api/index.ts`.
- `maplibre-gl` only inside `features/map/` and `app/testHook.ts`.
- `nuqs` only in `state/urlState.ts` and `main.tsx`.
- No default import of `maplibre-gl`.

### 4.2 API seam (`src/api/`)

```ts
// api/types.ts
export type Session = { userId: string; email: string };
export type Page = { rows: unknown[]; count: number | null };
export type UserStatePatch =
  | { property_id: string; status: 'favorite' | 'discarded' | null }
  | { property_id: string; note: string | null };
export type ApiErrorCode = 'invalid_credentials' | 'rate_limited' | 'network' | 'forbidden' | 'unknown';
export class ApiError extends Error { constructor(public code: ApiErrorCode, message: string) { super(message); } }

export interface Api {
  getSession(): Promise<Session | null>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  onAuthChange(callback: (session: Session | null) => void): () => void;
  fetchRates(): Promise<unknown>;
  fetchActiveListingsPage(from: number, to: number): Promise<Page>;
  fetchListingsByIds(ids: string[]): Promise<unknown[]>;
  fetchPriceHistory(propertyId: string): Promise<unknown[]>;
  fetchUserStatePage(from: number, to: number): Promise<Page>;
  upsertUserState(patch: UserStatePatch): Promise<void>;
  signCoverUrls(paths: string[], expiresInSeconds: number): Promise<Array<{ path: string; url: string | null }>>;
}
```

- `api/index.ts` exports `loadApi(): Promise<Api>`. It dynamically imports `./mockApi` when `import.meta.env.VITE_USE_MOCKS === '1'`, otherwise `./supabaseApi`. `main.tsx` awaits it and provides it through `ApiContext` (`useApi()`).
- `api/paging.ts` exports `fetchAllPages(fetchPage, pageSize = 1000)`:
  1. Fetch the first page with its count, then the remaining pages with `Promise.all`.
  2. Concatenate and de-duplicate by key.
  3. If the row total differs from `count`, refetch everything once, then throw.
  4. Any page error rejects the whole load.
- `supabaseApi.ts` calls:

| Method | Call |
|---|---|
| `fetchActiveListingsPage` | `from('listings_v').select(LISTING_COLUMNS, { count: 'exact' }).is('delisted_at', null).order('id').range(from, to)` |
| `fetchListingsByIds` | `from('listings_v').select(LISTING_COLUMNS).in('id', ids)`, in chunks of 200 |
| `fetchRates` | `from('current_rates_v').select('*').single()` |
| `fetchPriceHistory` | `from('price_history_v').select('version,price,currency,price_clp,price_uf').eq('property_id', id).order('version')` |
| `fetchUserStatePage` | `from('user_listing_state').select('property_id,status,note,updated_at', { count: 'exact' }).order('property_id').range(from, to)` |
| `upsertUserState` | `from('user_listing_state').upsert({ user_id, property_id, ...changedField }, { onConflict: 'user_id,property_id' })` (only the changed field is sent) |
| `signCoverUrls` | `storage.from('property-pictures').createSignedUrls(paths, expiresInSeconds)`, at most 500 paths per call |

- PostgREST code `42501` maps to `ApiError('forbidden')`. Sign-in errors map to `invalid_credentials`, `rate_limited` or `network`.
- `mockApi.ts`:
  - Loads `mocks/fixtures/*.json` and accepts one fixed credential pair (`demo@example.com` / `demo`).
  - Keeps the session flag and user state in `sessionStorage`.
  - Returns `/mock/cover-N.webp` for covers.
  - Has a switch `window.__test.failNextWrite()` to force one mutation error.
  - Is grown one method per milestone.

### 4.3 TypeScript data contracts (`src/data/schema.ts`)

```ts
export const CurrencySchema = z.enum(['CLF', 'CLP', 'USD']);
export const ListedDateSourceSchema = z.enum(['published', 'first_seen', 'unknown']);

export const ListingRowSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
  url: z.string().nullable(),
  lat: z.number(),
  lon: z.number(),
  price: z.number().nullable(),
  currency: CurrencySchema.nullable(),
  price_clp: z.number().nullable(),
  price_uf: z.number().nullable(),
  bedrooms: z.number().int().nullable(),
  bathrooms: z.number().int().nullable(),
  useful_area_m2: z.number().nullable(),
  total_area_m2: z.number().nullable(),
  area_m2: z.number().nullable(),
  price_clp_per_m2: z.number().nullable(),
  price_uf_per_m2: z.number().nullable(),
  furnished: z.boolean().nullable(),
  first_seen_at: z.string(),
  last_seen_at: z.string().nullable(),
  delisted_at: z.string().nullable(),
  listed_date: z.string().nullable(),
  listed_date_source: ListedDateSourceSchema,
  days_on_market: z.number().int().nullable(),
  min_days_on_market: z.number().int(),
  cover_path: z.string().nullable(),
  price_changed_at: z.string().nullable(),
  prev_price: z.number().nullable(),
  prev_currency: CurrencySchema.nullable(),
  price_change_pct: z.number().nullable(),
  drop_from_peak_pct: z.number().nullable(),
  price_change_count: z.number().int(),
});
export type ListingRow = z.infer<typeof ListingRowSchema>;
export const LISTING_COLUMNS = Object.keys(ListingRowSchema.shape).join(',');

export type QualityFlag =
  | 'bedrooms' | 'bathrooms' | 'area_high' | 'area_low' | 'price_high' | 'ppm2_low' | 'ppm2_high';
export type Listing = ListingRow & { loc_key: string; quality_flags: QualityFlag[] };

export const RatesSchema = z.object({
  now_cl: z.string(), today_cl: z.string(),
  uf_date: z.string().nullable(), uf_clp: z.number().nullable(),
  usd_date: z.string().nullable(), usd_clp: z.number().nullable(),
  tracking_start_date: z.string().nullable(), last_sync_at: z.string().nullable(),
});
export const PricePointSchema = z.object({
  version: z.string(), price: z.number().nullable(), currency: CurrencySchema.nullable(),
  price_clp: z.number().nullable(), price_uf: z.number().nullable(),
});
export const UserListingStateSchema = z.object({
  property_id: z.string(), status: z.enum(['favorite', 'discarded']).nullable(),
  note: z.string().nullable(), updated_at: z.string(),
});

export type LocationGroup = { key: string; lat: number; lon: number; ids: string[] };
```

Contract rules:
- Row fields keep SQL names; nothing is renamed at the boundary.
- `data/*` functions receive `unknown` from the API and parse row by row with `safeParse`. Invalid rows are dropped and counted, and the count shows in the footer.

### 4.4 Data loading

| Query key | Source | Options | Milestone |
|---|---|---|---|
| `['rates']` | `api.fetchRates` | `staleTime` 30 min, refetch on focus | 5 |
| `['listings', 'active']` | `fetchAllPages(api.fetchActiveListingsPage)` | `staleTime` 30 min, `gcTime` 24 h, no refetch on focus | 5 |
| `['cover-urls', userId, pathsKey]` | see 4.14 | `staleTime` Infinity | 5 (one cover), 8 (all) |
| `['user-state', userId]` | `fetchAllPages(api.fetchUserStatePage)` | `staleTime` Infinity, refetch on focus | 13 |
| `['listings', 'marked', idsKey]` | `api.fetchListingsByIds` for favourites and noted listings that are not in the active set | enabled when the id list is not empty | 13 |
| `['price-history', id]` | `api.fetchPriceHistory` | enabled only while the detail panel shows `id` and `price_change_count >= 1`; `staleTime` 1 h | 16 |

Derived data is computed once in `ListingsProvider` (React context, `useMemo` chain) and shared by every view:

```
active + marked           -> all: Listing[]        (adds loc_key = lat.toFixed(6)+','+lon.toFixed(6), quality_flags)
all + filters + userState -> visible               (domain/filters.applyFilters)
visible + sort            -> sorted                (domain/sort.sortListings: nulls last, ties by price then id)
visible                   -> groups, groupByKey, featureCollection   (domain/locations)
all (active, no flags)    -> colour breaks         (stable while filtering)
visible                   -> stats                 (domain/marketStats)
```

Invariant: the map, the list, the table and the statistics always show the same `visible` set. E2E asserts it through `window.__test.featureCount()`.

### 4.5 State model

URL state (`state/urlState.ts`, one `useQueryStates` with `urlKeys`, `clearOnDefault` on):

| Key | Type | Default | History |
|---|---|---|---|
| `v` | `'map' \| 'table'` | `map` | push |
| `id` | selected listing id | null | push when the panel opens from closed, replace when switching listing |
| `loc` | selected location key (group panel) | null | same rule as `id` |
| `tab` | `'list' \| 'stats'` | `list` | replace |
| `cmp` | array of listing ids (0 to 4) | `[]` | replace |
| `cmpo` | comparator open | false | push |
| `cur` | `'clp' \| 'uf'` display currency | `clp` | replace |
| `color` | `'ppm2' \| 'none'` | `ppm2` | replace |
| `sort` | `'<key>.<asc\|desc>'` | `listed_date.desc` | replace |
| filters | `q, pmin, pmax, beds, baths, amin, amax, ppmin, ppmax, furn, age, drop, dropmin, mine, outl` (see 4.8) | | replace; `q` is debounced with `limitUrlUpdates` |

- The pure helper `historyModeForSelection(prev, next): 'push' | 'replace'` implements the `id`/`loc` rule and is unit-tested.
- Keys are added in the milestone that needs them: `v`, `id`, `loc` in milestone 6; filter keys and `sort` in 10; `mine` in 13; `tab`, `color` in 14; `cmp`, `cmpo` in 15; `drop`, `dropmin` in 16.

Zustand store (`state/uiStore.ts`, nothing persisted):
- `hover: { locKey: string | null; listingId: string | null; source: 'map' | 'list' | 'table' | null }`
- `activeRowId: string | null` (keyboard position)

Hover without re-rendering everything:
- Rows and cards subscribe with a boolean selector: `useUiStore(s => s.hover.listingId === id || (s.hover.listingId === null && s.hover.locKey === locKey))`.
- The map never re-renders on hover. `useMapHighlight` uses `useUiStore.subscribe(s => s.hover.locKey, (next, prev) => ...)` and calls `map.setFeatureState`.
- `HoverPopup` is the only component subscribed to the whole `hover` object.
- `useRowHover(listing, source)` sets hover on `pointermove` only. It ignores an event whose `clientX`/`clientY` equal the last seen position, and any event within 100 ms of a scroll event on the results container. Scrolling under a still pointer therefore never sweeps the hover. `pointerleave` clears it.
- Selection lives in the URL. Rows get `isSelected` as a prop; the map reacts in a `useEffect` on `[id, loc]`.

### 4.6 Map implementation (`features/map/`)

Setup:
- `mapSetup.ts` runs the worker and CSS snippet from section 0, then imports `./map.css`.
- `map.css` holds the popup overrides as unlayered CSS with token variables, scoped with a class so order does not matter: `.listing-popup .maplibregl-popup-content { ... }`, `.listing-popup .maplibregl-popup-tip { ... }`, and `pointer-events: none`. Tailwind utilities cannot override MapLibre's unlayered CSS, so these rules must live here.
- `ListingsMap` is loaded with `React.lazy`, so the login page does not download MapLibre or its CSS.
- `<Map mapLib={maplibregl} mapStyle={styleUrl} initialViewState={{ bounds: DATA_BOUNDS, fitBoundsOptions: { padding: 40 } }} minZoom={10} maxZoom={19} dragRotate={false} touchPitch={false} interactiveLayerIds={['loc-hit']} onMouseMove onMouseLeave onMouseOut onClick onLoad>`, with `import * as maplibregl from 'maplibre-gl'`. In `onLoad`, call `map.touchZoomRotate.disableRotation()`.
- `styleUrl = 'https://tiles.openfreemap.org/styles/positron'`. On a style load error, switch to an inline fallback style (background layer plus the same glyphs URL) so the points still render.
- One map instance. `AppShell` moves it between grid areas (main in map view, dock in table view) with a CSS class and calls `map.resize()`. The main-view camera is saved in a ref when leaving map view and restored when returning.

Source: `<Source id="locations" type="geojson" data={featureCollection} promoteId="key">`.
- One Point feature per distinct coordinate among `visible`.
- Properties:
  - `key`
  - `count`
  - `ppm2` (median `price_uf_per_m2` of members)
  - `label` (short price, "desde ..." for groups)
  - `fav` (any member is a favourite; from milestone 13)
  - `muted` (all members delisted; from milestone 13)
- A property is omitted when it has no value, so `['has', ...]` works.
- Member ids are looked up in `groupByKey`, not stored in properties.

Layers, in order:

| Layer | Type | Purpose and key paint |
|---|---|---|
| `loc-hit` | circle | Invisible hit target: visible radius + 6 px, `circle-opacity: 0`. The only interactive layer. |
| `loc-circles` | circle | The visible markers (paint below). |
| `loc-active` | circle | Same source, drawn above; visible only when feature-state `hover` or `selected` is true. Radius is base + 3; ink-colour stroke, 3 px selected, 2 px hover. Guarantees the highlighted marker is on top. |
| `loc-count` | symbol | `filter: ['>', ['get', 'count'], 1]`, `text-field: ['to-string', ['get', 'count']]`, `text-font: ['Noto Sans Bold']`, `text-allow-overlap: true`, `minzoom: 12.5`. |
| `loc-price` | symbol | `minzoom: 15`, `text-field: ['get', 'label']`, `text-font: ['Noto Sans Regular']`, anchor top with offset, white halo, collision enabled, `text-optional`. |
| `cmp-letters` | symbol | Separate source `compare`; letters A to D at compared listings while `cmp` is not empty (milestone 15). |

`loc-circles` paint:
```ts
'circle-radius': ['interpolate', ['linear'], ['zoom'],
  10, ['case', ['>', ['get', 'count'], 1], 3.5, 2.5],
  13, ['case', ['>', ['get', 'count'], 1], 6, 4.5],
  16, ['case', ['>', ['get', 'count'], 1], 11, 8]],
'circle-color': colorExpression(mode, breaks),
'circle-opacity': ['case', ['has', 'muted'], 0.35, 0.9],
'circle-stroke-color': ['case', ['has', 'fav'], FAV_COLOR, '#ffffff'],
'circle-stroke-width': ['case', ['has', 'fav'], 2, 1],
```
`loc-active` opacity gate:
```ts
['case', ['any', ['boolean', ['feature-state', 'hover'], false],
                 ['boolean', ['feature-state', 'selected'], false]], 1, 0]
```

Colour (`domain/colorScale.ts`):
- Modes in v1: `ppm2` (quintile classes over all active, unflagged listings, in UF so they do not change with the currency toggle) and `none` (one neutral colour). Until milestone 14 the map uses `none`.
- Breaks are de-duplicated and made strictly ascending before building the expression; the class list shrinks to match. MapLibre rejects a `step` expression with equal stops.
- Expression: `['case', ['!', ['has', 'ppm2']], NO_DATA, ['step', ['get', 'ppm2'], c0, b1, c1, ...]]`.
- Starting palette (the design may refine it; sequential, colour-blind-safe, darker means more expensive): `#c7e9b4 #7fcdbb #41b6c4 #2c7fb8 #253494`.
- `MapLegend` shows class ranges in the display currency, a "sin dato" swatch, the favourite stroke, and one hint line while no furnished filter is set: "Los amoblados suelen costar más por m²".

Interaction:
- `onMouseMove`: pick the feature nearest to the pointer among `e.features`. Write to the store only when the key changes (`{ locKey, listingId: null, source: 'map' }`). When `e.features` is empty and the hover source is `map`, clear it.
- `onMouseLeave` and `onMouseOut` both clear the hover when its source is `map`. `onMouseOut` is needed because react-map-gl does not fire `mouseleave` when the pointer leaves the canvas over a marker.
- `onClick`: a location with one listing sets `id`; a location with several sets `loc` and clears `id`. A click on empty map does nothing, so the selection persists.
- `useMapHighlight`:
  - Sets `hover` and `selected` feature-state on the previous and next keys.
  - **Hover never moves the camera,** whatever its source.
  - On selection, pan with `easeTo({ center })` at the current zoom, and only when the marker is outside the padded viewport.
  - When a group panel opens and the zoom is below 14, ease to zoom 14.
  - Durations are 0 under `prefers-reduced-motion`.
- Docked map (table view): `fitBounds(boundsOf(visible), { padding: 24, maxZoom: 15, duration: 0 })` on entering table view and, debounced 200 ms, whenever `visible` changes. Every row's marker is therefore on screen and hovering a row only adds the ring.
- `HoverPopup`: `<Popup closeButton={false} closeOnClick={false} offset={12} maxWidth="280px" className="listing-popup">` with **no `anchor` prop**, so MapLibre keeps it inside the map container.
  - Hover from the map, one listing: price in the display currency, original price, bedrooms, bathrooms, m², price per m², badges, and the cover in a fixed 160×100 box with a skeleton (the `<img>` mounts after 250 ms of hover, so the popup never changes size).
  - Hover from the map, a group: "N propiedades en este punto", price range, first 5 rows, "+N más · clic para ver".
  - Hover from the list or the table: a compact one-line label (price, plus "1 de N" for a group), no thumbnail. The row already shows the data.

Co-located listings (up to 18):
- **Shown** as one larger circle with a count label, coloured by the median of its visible members.
- **Hovered:** the group popup appears and every row of that location is highlighted.
- **Selected:** the side panel shows `GroupPanel` (sorted compact cards). Choosing one opens `DetailPanel` with a "‹ N en esta ubicación" back link and a "k de N" pager. The location keeps its ring throughout.

Test hook (`app/testHook.ts`, installed when `import.meta.env.DEV || import.meta.env.VITE_USE_MOCKS === '1'`):
```ts
window.__test = {
  map,                                         // the MapLibre instance
  whenIdle(): Promise<void>,                   // resolves when loaded and not moving
  featureCount(): Promise<number>,             // (await map.getSource('locations').getData()).features.length
  screenPoint(locKey): { x: number; y: number } | null,  // PAGE coordinates (canvas rect + map.project)
  hoverLocation(locKey): void,                 // synthetic mousemove on the canvas
  clickLocation(locKey): void,                 // synthetic mousedown, mouseup, click
  failNextWrite(): void,                       // mock mode only
};
```

### 4.7 Table view with docked map (`features/table/`)

Desktop grid in `AppShell`:
- Map view: `"filters filters" / "main side"`.
- Table view: `"filters filters" / "table dock" / "table side"`.
- Columns `1fr 420px`; dock row 320 px.

Table setup:
```ts
const features = tableFeatures({ rowSortingFeature });
const columnHelper = createColumnHelper<typeof features, Listing>();
const table = useTable({
  features, columns, data: sorted, getRowId: (row) => row.id,
  manualSorting: true,
  state: { sorting },
  onSortingChange,
});
```
- `sorting` maps to the URL `sort` key.
- Rows are virtualized with `useVirtualizer` (fixed 36 px rows, overscan 10), following the official v9 virtualized-rows example.
- Columns (fixed in v1):
  - status icon;
  - Precio (display currency, original in muted text when different);
  - $/m², Dorm., Baños, m², Amoblado;
  - Publicado ("3 días", "~2 años", "visto hace 5 días", or "sin fecha");
  - Δ precio;
  - Título (truncated);
  - actions (comparar, abrir aviso).
- No thumbnails in rows.

Behaviour:
- Row hover (through `useRowHover`) rings the marker on the docked map and shows the compact label. The map does not move.
- Row click sets `id`. The side column shows `DetailPanel` below the docked map.
- A marker click in the docked map selects the listing and `scrollToIndex` brings its row into view.

### 4.8 Filters (`domain/filters.ts`, `features/filters/`)

Slider drags update local state and commit on release.

| Filter (URL key) | Control | Default | Exact semantics |
|---|---|---|---|
| Texto (`q`) | search input | empty | Case- and accent-insensitive; every whitespace-separated term must appear in `title`, or the text equals the id. |
| Precio (`pmin`, `pmax`) | range slider + inputs + mini histogram | open | Compared with `price_clp` when `cur=clp`, `price_uf` when `cur=uf`; inclusive. Null converted prices are excluded once a bound is set. Switching `cur` converts the bounds with today's UF and rounds them to the slider step (50.000 CLP or 0,5 UF). |
| Dormitorios (`beds`) | chips 1, 2, 3, 4, 5+ (multi) | none | `bedrooms` in the set; 5+ means >= 5. |
| Baños (`baths`) | 1+, 2+, 3+, 4+ (single) | any | `bathrooms >= n`; nulls excluded when set. |
| Superficie (`amin`, `amax`) | range slider | open | On `area_m2`; rows without area are excluded only when a bound is set. |
| Precio/m² (`ppmin`, `ppmax`) | range slider | open | Display currency per m²; nulls excluded when set. |
| Amoblado (`furn`) | any / sí / no | any | `furnished` true or false. |
| Publicado (`age`) | any, 3, 7, 30, 90 días | any | `listed_date_source != 'unknown'` and `days_on_market <= n`. The control shows "N sin fecha" for the listings it excludes. |
| Bajó de precio (`drop`, `dropmin`) | switch + mínimo 1 / 5 / 10 % | off, 1 | `drop_from_peak_pct <= -dropmin`. The control shows its match count. While no listing has `price_change_count > 0`, it is disabled with the hint "Aún no hay cambios de precio registrados". Milestone 16. |
| Mis marcas (`mine`) | default / favoritos / con nota / descartados / todo | default | See below. Milestone 13. |
| Datos atípicos (`outl`) | switch | off | Off excludes listings with any quality flag. |

`mine` semantics:
- `default`: active listings that are not discarded.
- `favoritos`: status favourite, whether active or delisted.
- `con nota`: non-empty note, whether active or delisted.
- `descartados`: discarded and still active.
- `todo`: every active listing plus delisted favourites and noted listings.
- Delisted listings are muted on the map and carry the badge "No visto desde dd-mm". The copy makes no claim about why.

Outlier handling (`domain/quality.ts`):
- A listing is flagged when any of these holds: `bedrooms > 10`, `bathrooms > 10`, `area_m2 > 2000`, `area_m2 < 15`, `price_uf > 1000`, `price_uf_per_m2 < 0.05`, `price_uf_per_m2 > 3`.
- Flagged listings are excluded by default from results, statistics and colour breaks. The count line shows "N atípicos ocultos · ver".
- Slider domains are the p1 to p99 of unflagged active listings; the top stop means "sin tope".
- Mini histograms behind sliders are plain CSS bars over the set filtered by all the other filters.

Bar extras: active-filter chips with remove buttons, "Limpiar filtros" (keeps `cur`, `v`, `color`), a live count "1.234 de 1.995" in an `aria-live="polite"` region.

### 4.9 Detail panel (`features/detail/DetailPanel.tsx`)

Renders immediately from the cached row. Contents, top to bottom:
1. Header: back or close; "k / N" with previous and next in `sorted`; favourite and discard (milestone 13); compare (milestone 15); "Ver aviso" (`target="_blank" rel="noopener noreferrer"`).
2. Cover (`CoverImage`, 16:10) with skeleton and a "Sin foto" placeholder.
3. Title and id (monospace, copy button).
4. Price block: large price in the display currency; "Publicado en UF 45,00 · UF del 04-12-2026: $41.467,45"; price per m².
5. Badges:
   - Amoblado.
   - Nuevo (`listed_date_source != 'unknown'` and `days_on_market <= 3`).
   - "Bajó 5,2 %" (when `drop_from_peak_pct <= -1`).
   - "No visto desde dd-mm".
   - Dato atípico, with its reason.
6. Facts grid:
   - bedrooms, bathrooms, useful and total area;
   - publication ("~01-dic" with its source, or "Sin fecha · visto desde 04-12-2026 (≥ N días)");
   - last seen.
7. "N propiedades en esta ubicación" link when the location has more than one.
8. `PriceHistory` (milestone 16):
   - With `price_change_count >= 1`: a Recharts `Line type="stepAfter"` without animation in the display currency, the last point extended to today, and a change table (date, price, Δ %) below.
   - Otherwise one text line and no chart: "Sin cambios de precio desde 04-12-2026 (seguimiento desde 04-12-2026)".
   - `domain/priceSeries.ts` collapses consecutive versions with the same price and currency.
9. `NoteEditor` (milestone 13).
10. Footer: coordinates and "Ver en Google Maps".

Edge cases:
- The selected id is not in `visible` (filters changed): the panel stays with the notice "No coincide con los filtros actuales", "k / N" is hidden, and the ring is drawn only if the location still exists.
- The selected id is not in `all` (stale link): "Esta propiedad ya no está disponible" with a close button. No extra request.

### 4.10 Favourites, discard and notes (`data/userState.ts`)

- `useUserState()` returns `Map<property_id, UserListingState>`.
- `useSetListingState()` is one mutation with `scope: { id: 'user-state' }`, so all writes run in order.
- Each write sends only the changed field (`status` or `note`). A status toggle and a note autosave therefore never overwrite each other.
- Optimistic flow:
  1. `onMutate` cancels the query, remembers the previous value of that one field and writes the patched map (pure helper `applyUserStatePatch`).
  2. `onError` restores that field only if the cache still holds the optimistic value (`revertUserStatePatch`), and shows a toast with "Reintentar".
  3. There is no refetch on success.
- Favourite and discarded are mutually exclusive; setting one replaces the other.
- Discarding removes the listing from the default view, shows a 5-second "Deshacer" toast, and closes the detail panel if it was showing that listing.
- Notes autosave 800 ms after typing stops and on blur, with a "Guardando… / Guardado / Error" indicator.
- Favourites get the favourite stroke on the map and a star icon in rows and cards.
- The header menu has "Exportar notas (CSV)", built from the cached map.

### 4.11 Comparator (`features/compare/`)

- Add from a row, a card or the detail panel. Maximum 4; a fifth shows a toast.
- `CompareTray` (sticky bottom bar when `cmp` has at least one id): chips with remove, "Comparar (n)" enabled from 2, "Vaciar".
- `CompareDialog` (full-screen dialog, `cmpo=1`): one column per listing, labelled A to D.
- Rows:
  - cover;
  - title and link;
  - price (display and original);
  - price per m²;
  - bedrooms, bathrooms, useful and total area, furnished;
  - days on market ("≥ N" when the date is unknown);
  - price change (last change with date, and drop from peak);
  - Ubicación (straight-line distance to A from `lib/geo.ts` haversine, "1,2 km", plus a Google Maps link);
  - status;
  - note (read-only).
- "Ver en mapa" closes the dialog and runs `fitBounds` on the compared points. The `cmp-letters` layer shows A to D on the map while `cmp` is not empty.
- `domain/compare.ts` marks the best value per row (lowest price and price per m², largest area) with bold text and a "mejor" tag, never colour alone.
- An id that is not in `all` shows "Ya no disponible" with a remove button.

### 4.12 Market analysis (`features/analysis/`, `domain/marketStats.ts`)

- Map colouring by price per m² and the legend (4.6).
- `AnalysisPanel` (side tab "Análisis"; shown in table view when nothing is selected), computed on `visible`:
  - Stat cards:
    - count;
    - median and p25 to p75 of price, price per m² and area;
    - median days on market among dated listings ("n con fecha");
    - share furnished;
    - share with a price drop (hidden while no price change exists).
  - Histograms of price and of price per m² (24 bins over p1 to p99 plus an overflow bin), Recharts bars without animation.
  - `SegmentTable`: rows are bedrooms (1, 2, 3, 4, 5+); column pairs are "Amoblado" and "Sin amoblar", each with n and the median price per m²; plus a total column. A cell with n < 15 is shown in muted text.
- Medians are the headline numbers, because the data is skewed.
- `segmentStats(listings, bedrooms, furnished)` is the shared pure function. The v1.1 per-listing market position will use it with the same bedrooms × furnished segment and the n < 15 fallback to bedrooms only.

### 4.13 Login and session (`auth/`)

- `lib/supabase.ts`: `createClient(env.supabaseUrl, env.publishableKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } })`.
- `AuthProvider` uses `api.getSession()` and `api.onAuthChange()`; the callback only sets state. Status is `loading | signedOut | signedIn`.
- `App.tsx` renders the shell skeleton, `LoginPage` or `AppShell`. There is no router.
- `LoginPage`: `<input type="email" autocomplete="email">`, `<input type="password" autocomplete="current-password">`, submit with `api.signIn`. Errors are mapped to Spanish (wrong credentials, too many attempts, network). No sign-up or reset links.
- Sign-out from the header menu calls `queryClient.clear()` and removes the cover-URL cache.
- A failed token refresh ends signed out. The login page appears and the URL is untouched, so filters return after login.
- `ApiError('forbidden')` shows a developer-oriented error ("Sin permisos: revisar grants y políticas").

### 4.14 Signed picture URLs (`data/coverUrls.ts`)

- After the listings load, collect every non-null `cover_path` in `all`.
- Reuse cached entries that do not expire within 12 hours. Sign the rest with `api.signCoverUrls(paths, 604800)` in chunks of 500 (the server limit is 1,000 per request).
- Keep one map `{ [path]: { url, expiresAt } }` in memory and in `localStorage` under `pi:cover-urls:v1:${import.meta.env.MODE}:${supabaseHost}`. The mode and host in the key keep mock and real data apart.
- `useCoverUrl(path)` is a lookup in that map.
- On an `<img>` error, drop the entry and re-sign that one path once.
- The cache is removed on sign-out, because each URL gives 7-day access to its picture.
- `lib/storage.ts` exports a storage wrapper with an in-memory fallback. It is injected, so no module under `domain/` or `lib/` touches `globalThis.localStorage` during unit tests.
- Images load only where they are shown: the map-hover popup (after 250 ms), cards rendered by the virtualized list (`loading="lazy"`), the detail panel, the group panel and the comparator. Table rows have none.

### 4.15 Formatting and language (`lib/format.ts`, `lib/dates.ts`, `i18n/es.ts`)

- `LOCALE = 'es-CL'`; `<html lang="es-CL">`.
- Formatters are built on `Intl.NumberFormat('es-CL', { useGrouping: 'always', ... })` plus a manual prefix. `style: 'currency'` with `CLF` is never used.

| Function | Output |
|---|---|
| `formatClp(1866000)` | `$1.866.000` |
| `formatUf(45, 'full')` | `UF 45,00` (always 2 decimals; detail and table) |
| `formatUf(45.5, 'compact')` | `UF 45,5` (0 to 1 decimals; cards, chips, map labels) |
| `formatUsd(3000)` | `US$3.000` (0 decimals) |
| `formatCompactPrice(1866000, 'clp')` | `$1,9M` |
| `formatArea(95)` | `95 m²` |
| `formatPct(-5.2)` | `−5,2 %` |
| `formatDate('2026-12-04')` | `04-12-2026` |
| `formatDateShort('2026-12-04')` | `04-dic` |
| `formatDistance(1234)` | `1,2 km` |

- `formatPerM2` and `formatRelativeDays` complete the set.
- Naive timestamps are parsed by hand into wall-clock parts, never with `new Date(string)`. "Now" and "today" always come from `rates.now_cl` and `rates.today_cl`.
- All UI copy lives in `i18n/es.ts` as one typed object, in correct Spanish with accents ("Baños", "Análisis", "Bajó de precio", "atípicos", "ubicación", "Más", "Sí", "días", "Sup. útil"). Another language means another file of the same type and a different `LOCALE`.

### 4.16 Loading, empty and error states

| Situation | Behaviour |
|---|---|
| Session loading | Shell skeleton, no layout shift. |
| Listings loading | Basemap visible with a "Cargando propiedades… 1.000 / 1.995" pill; skeleton rows. |
| Listings error | `ErrorState` in the content area with message, "Reintentar" and collapsible details. |
| No results | `EmptyState` "Ningún resultado con estos filtros" with "Limpiar filtros". |
| Rates missing or `today_cl - uf_date > 3` | Banner; UF and USD listings show only their original price when there is no rate. |
| `now_cl - last_sync_at > 36 h` | Header "Datos de hace N días" in the warning colour. |
| No cover or image error | Neutral placeholder. |
| No price changes yet | Text line instead of the chart; drop filter disabled with its hint; drop stat card hidden. |
| Price history loading / error | Skeleton / inline retry. |
| Mutation error | Field rollback and toast. |
| WebGL2 unavailable or map error | Message in the map area; table view stays fully usable. |
| Basemap unreachable | Fallback style; points still render; one toast. |
| Offline | Banner. |

### 4.17 Accessibility and keyboard

- Everything the map shows is reachable through the list or the table. The map has `aria-label` and a skip link.
- Landmarks: header, filters as a labelled search region, main, complementary side panel
  (amendment 15: the side panel is a labelled region instead).
- Both the card list and the table use the same pattern (`app/useGridKeyboard.ts`):
  - The scroll container has `role="grid"`, `tabindex="0"` and `aria-activedescendant` pointing at the active row id.
  - Rows are `role="row"` with `role="gridcell"` children; the card list is a one-column grid, so buttons inside cards are valid.
  - The container handles Up, Down, Home, End, PageUp, PageDown and Enter.
  - `virtualizer.scrollToIndex(index)` runs before the active row changes, so the referenced row is always in the DOM.
  - Focus never sits on a virtualized row, so it is never lost on scroll.
- Esc closes the top layer (dialog, sheet, then panel). After a panel closes, focus returns to the results container and the originating row is scrolled into view.
- v1 keys are Up, Down, Home, End, PageUp, PageDown, Enter and Esc. Single-key shortcuts are v1.1 and will act only while focus is inside the results area or the panel.
- The table header uses `aria-sort`; `aria-rowcount` and `aria-rowindex` are set on the grid and its rows.
- State is never colour alone: badges carry text, favourites carry an icon, the legend carries ranges.
- AA contrast, visible focus rings, `tabular-nums` for figures, 44 px touch targets on phone, `prefers-reduced-motion` respected.

## 5. UX specification

The wireframes show layout only. Copy comes from `i18n/es.ts`.

### 5.1 Map view (desktop, 1440 px)

```
+--------------------------------------------------------------------------------------------------+
| Arriendos   [ Mapa | Tabla ]     UF hoy $41.467,45   Datos: hoy 08:12      [ CLP | UF ]   (menú) |
+--------------------------------------------------------------------------------------------------+
| [Buscar título…] [Precio v] [Dorm 1 2 3 4 5+] [Baños v] [m² v] [$/m² v] [Amoblado v]             |
| [Publicado v] [Bajó de precio] [Mis marcas v]                       1.234 de 1.995 · Limpiar     |
| chips: Precio ≤ $2.000.000 x | 2–3 dorm x                           12 atípicos ocultos · ver    |
+-------------------------------------------------------------------+------------------------------+
|                                                                   | [Lista] [Análisis]  Orden v  |
|      o   o     o                                                  | +--------------------------+ |
|   o     (8)        +-----------------------+                      | | [foto] $1.866.000  UF 45 | |
|       o            | [foto] $1.866.000     |                      | | 2D · 2B · 70 m² · $26.657/m²|
|          o   o     | UF 45 · 2D 2B 70 m²   |                      | | Hace 3 días  [Bajó 5 %]  | |
|                    | $26.657/m² · Bajó 5 % |                      | | [*] [x] [+ comparar]     | |
|                    +----------v------------+                      | +--------------------------+ |
|                              (O)                                  | +--------------------------+ |
|                                                                   | | [foto] $1.450.000        | |
| +--------------------------------------------+                    | | 1D · 1B · 46 m² · sin fecha|
| | Color: Precio/m² v                         |          [+]       | +--------------------------+ |
| | [#]<0,33 [#]0,40 [#]0,47 [#]0,56 [#]>0,56  |          [-]       |  ...                         |
| | UF/m²   [ ] sin dato   (O) favorito        |                    |                              |
| +--------------------------------------------+  (c) OpenFreeMap   |                              |
+-------------------------------------------------------------------+------------------------------+
| Comparar:  [A $1,9M x] [B UF 52 x]                              [ Comparar (2) ]  [ Vaciar ]     |
+--------------------------------------------------------------------------------------------------+
```

The popup opens above the marker by default and flips below or sideways near an edge.

### 5.2 Table view (desktop)

```
+--------------------------------------------------------------------------------------------------+
| header and filter bar as above                                                                   |
+-------------------------------------------------------------------+------------------------------+
|   | Precio v   | $/m²   | D | B | m²  | Amob | Publicado | Δ precio| docked map (320 px), fitted |
|---+------------+--------+---+---+-----+------+-----------+---------| to the visible set          |
| * | $1.866.000 | 26.657 | 2 | 2 |  70 | No   | 3 días    | −5,2 %  |      o   (O) $1.866.000  o   |
|   |   UF 45,00 |        |   |   |     |      |           |         |   o          o               |
|   | $1.450.000 | 31.521 | 1 | 1 |  46 | Sí   | ~2 años   |         +------------------------------+
|>  | $2.300.000 | 20.909 | 3 | 2 | 110 | No   | sin fecha |         | [Análisis]                   |
|   | ...        |        |   |   |     |      |           |         | 1.234 propiedades            |
|   |                                                                | Mediana  $1.700.000          |
|   |  (virtualized, 36 px rows, sticky header)                      | $/m²     $17.960             |
|   |                                                                | [histograma precio]          |
|   |                                                                | [tabla dormitorios × amoblado]|
+-------------------------------------------------------------------+------------------------------+
```
Hovering a row rings its marker and shows a one-line price label; the docked map does not move. When a row is selected, the lower right area shows the detail panel instead of the analysis.

### 5.3 Detail panel (420 px)

```
+----------------------------------------+
| < Volver    12 / 1.234  [<] [>]    [X] |
| [*] Favorito  [x] Descartar  [+] Comp. |
+----------------------------------------+
| +------------------------------------+ |
| |            cover 16:10             | |
| +------------------------------------+ |
| Departamento en Las Condes ...         |
| MLC1525161537 [copiar]   [Ver aviso >] |
|                                        |
| $1.866.000 / mes                       |
| Publicado en UF 45,00 · UF 04-12-2026  |
| $26.657 / m²                           |
| [Amoblado] [Nuevo] [Bajó 5,2 %]        |
|                                        |
| Dormitorios 2      Baños 2             |
| Sup. útil 70 m²    Sup. total –        |
| Publicado ~01-dic  Visto por últ. 04-dic|
| Días en el mercado 3                   |
| 8 propiedades en esta ubicación >      |
|                                        |
| Historial de precio                    |
|  48 |____                              |
|  45 |    |______________               |
|     +--------------------- hoy         |
|  02-dic  UF 45,00  −6,3 %              |
|  04-nov  UF 48,00                      |
|  (sin cambios: una línea de texto,     |
|   sin gráfico)                         |
|                                        |
| Notas                        Guardado  |
| [ textarea ........................ ]  |
| -33.412345, -70.512345  Google Maps >  |
+----------------------------------------+
```

### 5.4 Comparator (full-screen dialog)

```
+--------------------------------------------------------------------------------------------------+
| Comparar 3 propiedades                                             [ Ver en mapa ]         [X]   |
+------------------+-------------------------+-------------------------+---------------------------+
|                  | A  [cover]          [x] | B  [cover]          [x] | C  [cover]            [x] |
| Título           | Depto Las Condes ... >  | Depto Vitacura ... >    | Depto Lo Barnechea ... >  |
| Precio           | $1.866.000  (UF 45,00)  | $1.700.000   mejor      | $2.300.000  (US$2.240)    |
| Precio / m²      | $26.657                 | $24.286                 | $20.909      mejor        |
| Dormitorios      | 2                       | 2                       | 3                         |
| Baños            | 2                       | 1                       | 2                         |
| Sup. útil        | 70 m²                   | 70 m²                   | 110 m²       mejor        |
| Sup. total       | –                       | 78 m²                   | 120 m²                    |
| Amoblado         | No                      | Sí                      | No                        |
| Días en mercado  | 3                       | 41                      | ≥ 12                      |
| Cambio de precio | −5,2 % (02-dic)         | Sin cambios             | +2,0 % (20-nov)           |
| Ubicación        | – · Google Maps >       | a 1,2 km de A · Maps >  | a 3,4 km de A · Maps >    |
| Mi estado        | Favorito                | –                       | –                         |
| Nota             | "Visitar sábado"        | –                       | –                         |
+------------------+-------------------------+-------------------------+---------------------------+
```

### 5.5 Phone (below 768 px)

```
+--------------------------+   +--------------------------+   +--------------------------+
| Arriendos  [Mapa|Lista]  |   | Arriendos  [Mapa|Lista]  |   | < Volver            [X]  |
| [Filtros (3)]    [menú]  |   | [Filtros (3)]    [menú]  |   | +----------------------+ |
+--------------------------+   +--------------------------+   | |      cover 16:10     | |
|                          |   |                          |   | +----------------------+ |
|          mapa            |   |          mapa            |   | $1.866.000 / mes         |
|    o   (8)    o          |   |          (O)             |   | UF 45,00 · $26.657/m²    |
|        o                 |   | +----------------------+ |   | 2D · 2B · 70 m²          |
|                          |   | | [foto] $1.866.000    | |   | ...                      |
|   [leyenda compacta]     |   | | 2D · 2B · 70 m²    > | |   | (detalle a pantalla      |
+--------------------------+   | +----------------------+ |   |  completa, scroll propio)|
| 1.234 resultados · Lista |   +--------------------------+   |                          |
+--------------------------+   | 1.234 resultados · Lista |   +--------------------------+
```
- `PhoneShell` has a [Mapa | Lista] toggle; each view is full-screen. There is no table on phone (`v=table` renders the list) and no draggable sheet.
- Map: a fixed footer bar ("1.234 resultados · Lista"). No hover; a tap selects.
- Tapping a marker shows `PhoneMapCard`, a fixed card above the footer. For a group it reads "8 propiedades aquí · Ver" and opens `GroupPanel` in a full-screen sheet.
- Tapping a card, on the map or in the list, opens `DetailPanel` in a full-screen shadcn `Sheet` (`side="bottom"`, `h-dvh`, its own scroll). Back or X closes it.
- Filters open as a full-screen `Sheet` with "Limpiar" and "Ver 1.234".
- Polish milestone: the comparator scrolls horizontally with a sticky label column, and "Análisis" opens from the menu as a full-screen sheet.

### 5.6 Interaction table

| Element | Hover | Click or tap | Keyboard |
|---|---|---|---|
| Map marker, one listing | Ring on top, full popup at once, thumbnail after 250 ms, matching row highlighted (no list scrolling) | Select: detail in side panel, `id` in URL | Map focused: arrows pan, +/- zoom |
| Map marker, several listings | Ring, group popup, all rows of that location highlighted | Group panel, `loc` in URL; zoom to 14 if below | Same |
| Empty map | Clears map hover | Nothing (selection stays) | Esc closes the panel |
| Pointer leaves the map | Clears map hover and popup | | |
| List card (map view) | Marker ring and one-line label if the marker is on screen; **the map never moves** | Select; the map pans only if the marker is outside the padded viewport, zoom unchanged | Up/Down move the active card; Enter selects |
| Table row | Ring and one-line label on the docked map; the map never moves | Select; detail below the docked map | Same plus Home/End, PageUp/PageDown |
| Scrolling the list or table under a still pointer | Hover does not change | | |
| Table header cell | | Toggle sort (asc, desc) | Enter or Space; `aria-sort` updates |
| Group panel row | | Open detail, keeping `loc` | Up/Down, Enter; Esc back |
| Detail panel | | Previous/next (URL replace), favourite, discard, compare, open listing | Esc closes |
| Filter control | | Change, URL replace | Tab order |
| Compare tray chip | | Remove; "Comparar" opens the dialog | Esc closes the dialog |

### 5.7 Design brief for the interface

> **Product.** A private, single-user tool for finding an apartment to rent in north-east Santiago: about 2,000 live listings on a map, in a table and in a side panel, with price history, personal marks and market statistics. The user is a data analyst who uses it daily on a desktop monitor and occasionally on a phone.
>
> **Direction.** Calm, dense, data-first. It should feel like a well-made analytical instrument, not a property portal and not a marketing page. No hero areas, no decorative illustration, no gradients, no card shadows beyond a hairline. The data is the interface.
>
> **Colour.** Neutral, slightly cool greys for all chrome. One restrained accent for interactive and selected states. Colour is otherwise reserved for data: the sequential scale on the map and legend, a single favourite colour, a muted treatment for delisted and discarded, and semantic colours only for price drop, price rise and warnings. Every state also has a text or icon cue. Light theme only. All colours are semantic tokens in Tailwind 4 `@theme` in `src/index.css`; components never use raw hex.
>
> **Typography.** One sans family with tabular numerals for every figure; a monospace only for ids. Base 13 px in dense areas, 12 px minimum, hierarchy by weight and size rather than colour. Prices are the most prominent text in any row, card or panel.
>
> **Density and layout.** 36 px table rows, 4 px spacing grid, a compact filter bar that never wraps to more than two lines at 1440 px, a fixed 420 px side panel, the map takes the rest. Borders are hairlines; radius is small and consistent.
>
> **Map.** Light, quiet basemap. Markers are small circles with a white stroke; the hovered or selected marker is larger with a dark ring and always on top. Popups are small, borderless cards with a soft shadow and a fixed-size photo box; they are styled in `features/map/map.css` with tokens, because Tailwind utilities cannot override MapLibre's own CSS.
>
> **States.** Design the loading skeletons, empty results, error, stale-data banner, missing photo, unknown publication date, "no price changes yet" and optimistic-save states with the same care as the main views.
>
> **Language and format.** Spanish (Chile) copy with correct accents, short labels, es-CL numbers ("$1.866.000", "UF 45,00", "70 m²").
>
> **Accessibility.** WCAG AA contrast, visible focus rings, 44 px touch targets on phone, reduced motion respected.
>
> **Deliverables.** Token set (colour, type scale, spacing, radius, shadow), the app shell at 1440×900 and 390×844, and specs for: filter bar, list card, table row, detail panel, popup, legend, compare dialog, badges, phone map card. Review the result against web design guidelines.

## 6. Tooling and quality

Version pins (exact in `package.json`, lockfile committed, npm, `"engines": {"node": "26.x"}`):

| Area | Packages |
|---|---|
| Runtime | `react` 19.3.1, `react-dom` 19.3.1, `react-is` 19.3.1 (Recharts peer) |
| Data | `@supabase/supabase-js` 2.120.0, `@tanstack/react-query` 5.108.4, `zod` 4.6.7 |
| Map | `maplibre-gl` 6.20.0, `react-map-gl` 8.1.3 |
| Table | `@tanstack/react-table` 9.3.1, `@tanstack/react-virtual` 3.14.32 |
| State | `nuqs` 2.10.3, `zustand` 5.1.0 |
| UI | `tailwindcss` 4.3.5, `@tailwindcss/vite` 4.3.5, `recharts` 3.11.3, `lucide-react` 1.87.0, `sonner` 2.0.8, shadcn CLI 4.24.0 through `npx` |
| Build and checks | `vite` 8.4.1, `@vitejs/plugin-react` 6.3.1, `typescript` ~7.0.2, `@biomejs/biome` 2.6.10, `vitest` 5.1.2, `@playwright/test` 1.65.2, `@axe-core/playwright` 4.14.1, `@types/node` 26, `@types/react` 19 |

Not installed: `vaul` (no shadcn `drawer`) and `next-themes`. The React Compiler stays off.

Rules after any `npx shadcn add`:
1. Diff `package.json`.
2. Restore the pins with `npm install --save-exact recharts@3.11.3 react-is@19.3.1` (the `chart` item declares `recharts@3.8.0`).
3. In `components/ui/sonner.tsx`, remove `next-themes`, pass `theme="light"`, and run `npm uninstall next-themes`.
4. Run `npm run verify`.
5. Never copy `baseUrl` from the shadcn docs.

Scripts (`web/package.json`):

| Script | Command |
|---|---|
| `dev` | `vite` |
| `dev:mock` | `vite --mode mock` |
| `build` | `tsc -b && vite build` |
| `build:mock` | `tsc -b && vite build --mode mock` |
| `preview` | `vite preview --port 4173` |
| `typecheck` | `tsc -b` |
| `check` | `biome check .` (CI uses `biome ci .`) |
| `check:fix` | `biome check --write .` |
| `test` | `vitest run` |
| `e2e` | `playwright test` |
| `fixtures` | `node scripts/make-fixtures.ts` |
| `check:bundle` | `node scripts/check-bundle.mjs` |
| `verify` | `npm run check && npm run typecheck && npm run test && npm run build && npm run check:bundle` |

Configuration that must be exactly right:
- `vite.config.ts`: first line `/// <reference types="vitest/config" />`; `test: { environment: 'node', include: ['src/**/*.test.ts'] }`; an explicit `@` alias. Never set `envDir`, never call `loadEnv` with an empty prefix, never `define` environment values.
- `playwright.config.ts`: `testDir: 'tests/e2e'`; `webServer` runs `npm run build:mock && npm run preview`; projects `desktop` (1440×900) and `phone` (Pixel-class viewport).
- `tsconfig.app.json`: `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `types: ["vite/client"]`, `paths` without `baseUrl`.
- `tsconfig.node.json`: includes `vite.config.ts`, `playwright.config.ts`, `scripts/**/*.ts` and `tests/e2e/**/*.ts`, with `types: ["node"]`, `allowImportingTsExtensions`, `noEmit`.
- `biome.json`:
  - `vcs: { enabled: true, clientKind: "git", useIgnoreFile: true }`.
  - `files.includes: ["**", "!src/components/ui/**", "!src/mocks/fixtures/**", "!dist/**", "!playwright-report/**", "!test-results/**"]`.
  - Formatter `lineEnding: "lf"`; `css.parser.tailwindDirectives: true`.
  - Recommended rules plus the a11y group.
  - One global `noRestrictedImports` rule for the boundaries in 4.1, with `overrides` entries that re-declare the rule with a reduced path list for the allowed files.
- `scripts/make-fixtures.ts` is self-contained: it imports only npm packages, never `src/` modules. The unit test `data/schema.test.ts` checks that the generated fixtures parse.
- `scripts/check-bundle.mjs` scans `dist/` and fails on `sb_secret_`, `postgres://`, `postgresql://` or `service_role`.

Unit tests (Vitest, `environment: 'node'`, pure functions only), each written in the milestone of the feature that uses the module:
- `api/paging`: 1,995 rows in two pages, de-duplication, a failing page, a count mismatch with one retry.
- `data/schema`: fixture rows parse; malformed rows are rejected; an `unknown` date row parses with null `days_on_market`.
- `domain/filters`: every row of the filter table, including nulls, bounds, unknown dates excluded by `age`, discarded hidden by default, delisted favourites under `favoritos`.
- `domain/quality`: each threshold.
- `domain/locations`: an 18-member group, key stability, medians, omitted properties.
- `domain/colorScale`: breaks, tied quantiles collapsed, expression shape, no-data branch.
- `domain/marketStats`: quantiles, histogram overflow bin, empty set, `segmentStats` with the n < 15 fallback.
- `domain/sort`: nulls last in both directions, stability.
- `domain/compare`: best-value marking.
- `domain/priceSeries`: collapsing non-price versions.
- `lib/format` and `lib/dates`: exact expected strings, naive timestamp parsing, day differences.
- `lib/geo`: haversine.
- `state/urlState`: parser round trips, defaults, `historyModeForSelection`.
- `data/userState`: `applyUserStatePatch`, `revertUserStatePatch`.
- `data/coverUrls`: reuse, expiry, chunking (pure part, with an injected storage).

Mock mode:
- `.env.mock` sets `VITE_USE_MOCKS=1`. `loadApi()` then imports `mockApi.ts`; supabase-js is not loaded at all.
- Fixtures: 1,200 synthetic listings from a seeded generator. No real data is committed. They include:
  - groups of 18 and 12, and all three currencies;
  - the known outliers, missing areas and bathrooms;
  - 40 listings with 2 to 4 price versions, including one that dropped and then rose;
  - 30 undated listings first seen on the tracking start date;
  - 20 delisted listings, 3 of them favourites.

E2E (Playwright, run locally against mock mode; not in CI in v1):
- `tests/e2e/helpers.ts` routes the OpenFreeMap style to `assets/blank-style.json` (same `glyphs` template) and font requests to `assets/fonts/`, so runs are deterministic and offline. The two glyph files (0-255 for Noto Sans Regular and Bold, OFL) are downloaded once at setup and committed.
- Marker interaction uses real pointer events at `await page.evaluate(() => __test.screenPoint(key))` after `__test.whenIdle()`.
- Specs:

| Spec | Milestone | Asserts |
|---|---|---|
| `smoke` | 4 | The page renders with no console errors. |
| `auth` | 6 | Wrong password error, login, reload keeps the session, logout. |
| `data` | 7 | The count equals the fixture; `__test.featureCount()` equals the number of distinct locations. |
| `map-hover` | 8 | Row hover sets feature-state `hover` and leaves `map.getCenter()` unchanged; a marker within 20 px of the top edge shows a popup whose box lies inside the map container; moving the pointer to the side panel removes the popup. |
| `selection` | 8 | Marker click opens detail; the 18-group opens the group panel, a row opens detail, back returns; Back closes the panel in one step after several next clicks. |
| `filters` | 10 | Filters change the count and the URL and survive reload; the list count equals the map feature count. |
| `phone` | 11 | Toggle, marker tap, card, full-screen detail, filter sheet. |
| `table` | 12 | Docked map fitted, sort, `aria-sort`, keyboard Up/Down/Enter. |
| `user-state` | 13 | Optimistic favourite; rollback on a forced error; a note autosave followed by a status toggle keeps both; a delisted favourite shows under "favoritos". |
| `compare` | 15 | Two listings, the distance row, "Ver en mapa". |
| `price-history` | 16 | The chart appears for a multi-version fixture and the text line for a single-version one; the drop filter count matches. |
| `a11y` | 17 | axe scan with no serious or critical violations. |

- Screenshots are saved as artifacts; no pixel-diff assertions.

CI (`.github/workflows/web-ci.yml`):
- Triggers: `push` and `pull_request` with `paths: ['web/**', '.github/workflows/web-ci.yml']`; `defaults.run.working-directory: web`.
- Steps: `actions/checkout@v7`; `actions/setup-node@v7` (`node-version-file: web/.nvmrc`, npm cache on `web/package-lock.json`); `npm ci`; `npx biome ci .`; `npm run typecheck`; `npm run test`; `npm run build`; `npm run check:bundle`.
- E2E joins CI later, first behind `workflow_dispatch`, once it has been stable locally.

How the work is verified:
1. `npm run verify` after each change set.
2. `npm run e2e` for the specs of the current and earlier milestones.
3. `npm run dev:mock` in the background, driven with Playwright:
   - log in with the mock credentials and take an accessibility snapshot;
   - call `__test.whenIdle()`;
   - hover and click markers with `__test.hoverLocation(key)` and `__test.clickLocation(key)`, or with the coordinate tools when the browser runs with `--caps=vision`;
   - read feature-state with evaluate and check console messages;
   - take screenshots at 1440×900 and 390×844.
4. Run the web-design-guidelines review on changed UI files.
5. Real-data checks need the user: they log in at `npm run dev` or on the production URL and confirm the milestone check.

Project conventions outline (repo root, about 170 lines):
1. What this repo is; the two halves (Python pipeline at root, web app in `web/`).
2. Commands for each half.
3. Conventions:
   - English code, identifiers and comments; Spanish UI copy only in `web/src/i18n/es.ts`. The wireframes in the design are layout sketches, not copy.
   - Python: `logging`, never `print`; pipeline tables in `database.py`; web-only objects in `sql/migrations`.
   - Timestamps are naive Chile time; "now" and "today" come from `current_rates_v`.
   - Row fields keep SQL names; domain logic is pure functions in `web/src/domain` with tests; the import boundaries of 4.1.
   - A milestone may only use data contracts that are already delivered.
4. Database rules:
   - Never read or print `.env`. Ask before any DDL or DML.
   - Changes only through a new `sql/migrations/NNN_*.sql`, then `python migrate.py` and `python verify_db.py`.
   - Do not run `migrate.py` while "Daily sync" is running.
   - Every new table or view needs explicit grants plus RLS; never `FORCE ROW LEVEL SECURITY`.
   - Every new function gets `revoke execute ... from public, anon, authenticated` and an explicit grant only if the app calls it.
   - A view change needs drop + create + grants.
5. Secrets: only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` reach `web/`; never set `envDir`; `check:bundle` must pass.
6. Version pins (the table above); read the current docs before using MapLibre, react-map-gl, TanStack Table, nuqs, Vitest or Recharts APIs; the shadcn rules above.
7. API pitfalls:
   - **MapLibre 6:** named or namespace imports only; `setWorkerUrl` with `?worker&url`; import `maplibre-gl/dist/maplibre-gl.css`; popup styling in `map.css`, not Tailwind classes; `setData(data)` with one argument; WebGL2 only; feature-state works in paint but not layout properties; string ids need `promoteId`; counts come from `getData()`, never `querySourceFeatures`; `step` stops must be strictly ascending.
   - **react-map-gl:** import from `react-map-gl/maplibre`; pass `mapLib`; memoize `data`; never one `<Marker>` per listing; no `anchor` on the hover popup; handle `onMouseOut`.
   - **TanStack Table 9:** `useTable`, `features`, `sortFn`, no destructuring of row/cell/column methods, `createColumnHelper<typeof features, T>()`; ignore any v8 snippet.
   - **Tailwind 4:** `@import "tailwindcss"`, tokens in `@theme`, no `tailwind.config.js`; unlayered third-party CSS beats utilities.
   - **TypeScript 7:** no `baseUrl`, explicit `types`, no compiler API; `npm run typecheck` is the source of truth, not editor diagnostics.
   - **Supabase:** 1,000-row cap, so always page through `fetchAllPages`; `.range()` is sent as `offset` and `limit` and the count arrives in `Content-Range`; `createSignedUrls` takes at most 1,000 paths and returns per-item errors; upserts send only the changed columns; no Supabase calls inside `onAuthStateChange`.
   - **nuqs:** adapter `nuqs/adapters/react`; `limitUrlUpdates`, not `throttleMs`; history mode per call.
   - **Zustand 5:** `useShallow` for object selectors.
   - **Vitest:** `include` is limited to `src/**/*.test.ts`; never touch `globalThis.localStorage` in `domain/` or `lib/`.
8. Verification routine (as above) and "commit only when asked".
9. Design system pointer: the tokens file and the design brief.

`web/README.md` (owner runbook, about 60 lines):
1. The six commands: `npm ci`, `npm run dev`, `npm run dev:mock`, `npm run verify`, `python migrate.py --status`, `python verify_db.py`.
2. Troubleshooting table:
   - "Sin permisos" (42501): run `verify_db.py`.
   - Rates banner: check the last "Daily sync" log.
   - A dropped-rows count above 0 in the footer: a view column changed.
   - Empty map: WebGL or basemap.
   - "Build skipped" on Vercel: expected for Python-only commits.
3. The "add a column end to end" checklist: new migration (drop view, create view, grants), `schema.ts`, fixtures, `verify_db.py`.
4. Updating Node (`winget upgrade OpenJS.NodeJS.LTS`) and dependencies (`npm outdated`, one package group at a time, `npm run verify`).
5. Backups: `python export_user_state.py`.

## 7. Deployment (Vercel Hobby; repository on a personal GitHub account)

`web/vercel.json`:
```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "framework": "vite",
  "ignoreCommand": "git diff --quiet ${VERCEL_GIT_PREVIOUS_SHA:-HEAD^} HEAD -- .",
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }],
  "headers": [
    { "source": "/assets/(.*)",
      "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }] },
    { "source": "/(.*)",
      "headers": [
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "Referrer-Policy", "value": "no-referrer" }
      ] }
  ]
}
```

- **Python-only commits:** the ignore command runs inside `web/`. No change under `web/` exits 0 and the build is cancelled; a change, or a git error from the shallow clone, is non-zero and builds. The daily sync does not commit.
- **Switching host:** nothing in `src/` is host-specific. Cloudflare needs a `web/wrangler.jsonc` with a static-assets block (SPA fallback), build watch path `web/**` and the same two variables; details to confirm at that time.

Steps the user does by hand, in this order:

| When | Where | Step |
|---|---|---|
| Milestone 1 | Supabase, Authentication, Sign In / Providers | Turn off "Allow new users to sign up"; confirm "Allow anonymous sign-ins" is off. |
| Milestone 1 | Supabase, Authentication, Users | "Add user", email plus a long random password, "Auto Confirm User" on. |
| Milestone 1 | Supabase, Settings, API Keys | Copy the project URL and the publishable key (`sb_publishable_...`) into `web/.env.local` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. |
| Milestone 4 | Windows | `winget install OpenJS.NodeJS.LTS`, open a new terminal, `node -v` (26.x). |
| Milestone 5 | Vercel | New project from the GitHub repo; Framework Vite; Root Directory `web`; Node 26.x; add the two variables for Production and Preview; deploy. |
| Milestone 5 | Vercel, Deployment Protection | Leave the default (previews behind Vercel Authentication, production open with the app's own login). |
| Milestone 5 | Supabase, Authentication, URL Configuration | Site URL = the production URL; Redirect URLs = `http://localhost:5173/**` and the Vercel preview pattern. Not used by password login; set for completeness. |
| Any | GitHub | Nothing new; `web-ci.yml` needs no secrets. |

The rest: `vercel.json`, the workflow, and a post-deploy check through Playwright on the production URL (login page renders, no console errors).

## 8. Implementation sequence

Each milestone builds only the modules its feature uses, with their unit tests.

**Phase 0: no Node needed**

| # | Milestone | Concrete check | User action |
|---|---|---|---|
| 0 | Repo hygiene: `.gitattributes`, renormalize, root `.gitignore` additions | `git ls-files --eol` shows `i/lf` for every text file; `git status` is clean after the commit | Approve the renormalize commit |
| 1 | Dashboard lockdown, before any grant | `curl -s "$URL/auth/v1/settings" -H "apikey: $KEY"` shows `"disable_signup":true` and `"anonymous_users":false`; `web/.env.local` exists and `git status` does not list it | The three Supabase steps in section 7 |
| 2 | Pipeline: `database.py`, `exchange_rates.py`, `fetch_data.py`, the write-once date in `listing_details.py`, optional cache-control header | `python exchange_rates.py`, then `select currency, count(*), max(rate_date) from exchange_rates group by 1` shows CLF and USD up to today; the next "Daily sync" run is green and its log shows the rates line after "Sync done" | Approve the run (DML) and the header change |
| 3 | `migrate.py`, `verify_db.py`, `export_user_state.py`, `sql/README.md`, migrations 001 to 005 | `python migrate.py --status` lists 5 pending; after `python migrate.py`, `python verify_db.py` prints PASS for V1 to V7 (including the anon REST check) and `python verify_db.py --write-checks` prints PASS for V8; the next "Daily sync" run is green | Approve the DDL and the write checks |

**Phase 1: base app**

| # | Milestone | Concrete check | User action |
|---|---|---|---|
| 4 | Node and scaffold: Vite into a temporary folder merged into `web/` (so `.env.local` is kept), Tailwind 4, shadcn init, Biome, Vitest, Playwright, stub tokens, `web/README.md`, `web-ci.yml`, one unit test (`lib/format`), `smoke` spec | `npm run verify` is green; `npm run e2e` passes `smoke`; the lockfile contains `@rolldown/binding-linux-x64-gnu` and `@typescript/typescript-linux-x64`; CI is green on push | Install Node; approve `npm` installs; register the Playwright |
| 5 | Walking skeleton on real data, deployed: `lib/env`, `lib/supabase`, `api/types`, `api/paging`, `supabaseApi` (auth, rates, listing pages, sign), `AuthProvider`, `LoginPage`, `schema.ts`, an unstyled count and 50-row table, one signed cover, `vercel.json` | See the list below this table | Log in locally and on a phone; Vercel steps in section 7 |
| 6 | Mock mode and URL skeleton: `make-fixtures.ts`, `mockApi` (auth, rates, listings, covers), `urlState.ts` with `v`, `id`, `loc`, `testHook.ts` | `npm run dev:mock` logs in with the demo user through Playwright; `auth` spec passes; `dist/` of a normal build contains no fixture data | |
| 7 | Map base: worker, CSS, style with fallback, `locations` source, `loc-hit`, `loc-circles` (neutral colour), `loc-count`, `loc-price` | `data` spec passes; the real map shows about 1,400 markers; console is clean | Look at the map |
| 8 | Hover and selection: `uiStore`, `useRowHover`, `useMapHighlight`, `HoverPopup`, `SidePanel` with `ResultsList`, `GroupPanel`, basic `DetailPanel`, all cover URLs, `useGridKeyboard` | `map-hover` and `selection` specs pass | Try hover and click |
| 9 | Design direction on the real components: tokens in `index.css`, shell, card, popup, panel | Screenshots at 1440×900 and 390×844; web-design-guidelines review of the changed files | Approve the look |
| 10 | Filters: `domain/filters`, `quality`, `sort`, filter URL keys, `FilterBar`, chips, outlier switch | `filters` spec passes; a copied URL reproduces the view | Try filters |
| 11 | Minimal phone layout: `PhoneShell`, `PhoneMapCard`, detail and filter sheets | `phone` spec passes; it works on a real phone through the production URL | Try it on the phone |
| 12 | Table view: `ListingsTable`, `columns`, docked map fitted to the visible set | `table` spec passes | Try the table |

Milestone 5 checks:
- The count equals `select count(*) from property_data where delisted_at is null`.
- The network panel shows `ceil(count / 1000)` range requests.
- The responses carry `content-encoding`.
- The cover request returns HTTP 200 and `storage.from('property-pictures').list()` returns nothing.
- The production URL logs in from a phone.
- A commit touching only a `.py` file shows a cancelled build.

The base app is complete after milestone 12.

**Phase 2: extras, in order of usefulness on today's data**

| # | Milestone | Concrete check | User action |
|---|---|---|---|
| 13 | Favourites, discard, notes: `userState.ts`, `StatusButtons`, `NoteEditor`, `mine` filter, `fav` and `muted` map properties, marked-listing query, CSV export, mock methods | `user-state` spec passes; after a real favourite, `select * from user_listing_state` shows the row; a note then a favourite keeps both columns | Mark one favourite and write one note |
| 13.1 | Pictures from the portal, the whole gallery and the specifications, for today's listings: migration 010 (`operation`, `property_type`, `cover_id`, `listing_kinds`, `property_pages`, `all_listings_v`), `kinds.py`, the proxy rule, the page reader as a command, `CoverImage`, `Gallery`, signing removed | `gallery` spec passes; `verify_db.py` passes and 010 proved `listings_v` unchanged; the next job is green and logs "through the proxy"; after the batch every listing whose page was read shows its whole gallery and the batch's last line says 0 waiting, and the network panel shows no request to Supabase Storage | Apply 010; approve push A; run the batch of 2,012 pages; open three listings on the computer and on the phone |
| 13.2 | The pipeline by kind, doing today's job: `search_kind`, the sync per kind, `fetch_data.py --kinds --max-pages --dry-run`, the reader as the daily step, no picture stored, `tests/`; migration 011 | `python -m unittest discover -s tests` passes; the dry run shows no id whose hash differs while its content is equal; the next job is green in under 15 minutes and logs the line of `rent-apartment`; `--write-checks` shows the old insert failing | Approve the dry run and the real run from the PC; approve the push; apply 011 |
| 13.3 | Houses for rent: loaded from the PC; the type filter, the House tag, the land, the Project tag, `fees unread` | `verify_db.py`: about 350 `rent/house` listed and 0 waiting; the job syncs two kinds; the specs for bundle B pass; with Type set to House and outliers shown, the app's count equals `select count(*) from property_data where operation = 'rent' and property_type = 'house' and delisted_at is null` | Run the five commands; approve push B; filter by House and open one |
| 13.4 | Sales loaded and measured: two first searches, the pages in eight batches, the measurements the design names | `verify_db.py`: about 4,817 and 10,685 listed, 0 waiting; the job with four kinds takes under 30 minutes and the proxy's dashboard shows under 35 MB that day; the measured limits, steps and timings are written into the design | Approve the dry run; run the commands of the first load over four days; read the proxy's dashboard once |
| 13.5 | Sale mode: the selector, loading per mode, a sale's price, the rules per mode, marks and export across modes; the cap decided | `modes` spec passes; in sale mode with outliers shown the count equals the SQL count of listed sales; the UF in the small type of one sale is the price the portal publishes; the check on the phone against the real data | Approve push C; change mode, mark a sale, export; decide the cap |
| 13.6 | Stored pictures retired: migrations 012 and 013, the bucket, the storage secrets | `verify_db.py` passes with no storage policy and no `property_pictures`; the job is green; the app shows every picture | Say yes to the deletion; apply 012 and later 013; empty the bucket |
| 14 | Market analysis: `colorScale`, `ppm2` colour mode, `MapLegend`, `marketStats`, `AnalysisPanel`, `tab` and `color` keys | The median price and median price per m² in the panel match a SQL `percentile_cont(0.5)` over the same filter | Compare one median |
| 15 | Comparator: `compare.ts`, `geo.ts`, `CompareTray`, `CompareDialog`, `cmp-letters` layer | `compare` spec passes | |
| 16 | Price history: `priceSeries.ts`, `PriceHistory`, drop badge, `drop` filter | `price-history` spec passes; on real data either a listing with `price_change_count >= 1` shows a chart that matches its history rows, or the disabled-filter hint shows | Open one changed listing, if any exist |

Rows 13.1 to 13.6 are amendment 22: four kinds of listing, built on the data model that 14 to
17 then use. Their steps, commands and checks are in `docs/listing-kinds-design.md` (its
sections 3, 4 and 9).

**Phase 3**

| # | Milestone | Concrete check | User action |
|---|---|---|---|
| 17 | Polish: `a11y` spec, full state pass (4.16), comparator and analysis on phone, design review of every view | `a11y` spec passes; the web-design-guidelines review has no open items; all specs pass together | Final look on desktop and phone |
| 18 | v1.1 backlog (each item on request) | Per item | Decide |

v1.1 backlog:
- delisted layer with a 90-day window;
- "Buscar en esta zona";
- `price` and `age` colour modes;
- 7-day and 30-day drop windows;
- scatter plot;
- per-listing market position;
- comparator sparklines;
- column visibility menu;
- single-key shortcuts;
- edge arrow for an off-screen hovered listing;
- CSP header;
- thumbnails;
- `details_checked_at`;
- E2E in CI.

Milestones 0 to 3 can start immediately.

## 9. Risks and open questions

Risks:
- **Strict storage policy.** The operation names and the helper are verified, but the policy has not been exercised. Milestone 5 tests it; the fallback is migration 006 (2.6).
- **Single trusted user.** Read policies are `using (true)` for `authenticated`. This holds only while sign-ups stay off; anonymous sessions are blocked by policy either way. `verify_db.py` re-checks the setting on every run. If a second person is ever added, switch to an allow-list table of user ids.
- **Objects created by another role.** The defaults of `supabase_admin` in `public` still auto-grant to `anon` and `authenticated`, and cannot be changed by `postgres`. V1 and V2 fail on any unexpected relation, which catches a table created through a dashboard feature.
- **Delisting flaps.** 202 listings were marked delisted by reruns on the first day, and the pipeline reactivates a listing when it reappears. The app therefore says "No visto desde" and keeps favourites and notes visible.
- **Unknown listing ages.** About half the active listings are undated until the backfill finishes; after that, about 0.5% stay undated. A listing that enters the data only because the search filters were widened will be labelled `first_seen` with a fresh date unless its page gives one.
- **Approximate ages.** `published_date_approx` is coarse ("hace 2 años" becomes 730 days). The UI marks approximate values with "~".
- **No price history yet.** Drop features can only be checked on real data after some daily runs. The mock fixtures cover them, and the empty states are designed.
- **Young library majors.** MapLibre 6, Table 9, Vitest 5 and TypeScript 7 are newer than most training data. The mitigations are the notes on pitfalls, the current docs, the early walking skeleton and E2E.
- **TypeScript 7.** If any tool misbehaves, pin `typescript@~6.0.3`; the tsconfig is valid for both.
- **OpenFreeMap has no SLA.** The fallback style keeps points visible. Self-hosted PMTiles is the long-term option.
- **Egress.** A full load is about 1.6 MB of JSON before compression; covers are about 100 kB each and load in list cards. Watch the Supabase usage page in the first week; dropping card thumbnails is the first lever.
- **E2E is local only.** A regression in map interaction is caught when somebody runs `npm run e2e`, not by CI.
- **Free-plan pausing.** The daily sync keeps the project active. A week of failed runs could pause it and take the app down with it.
- **`migrate.py` locks.** DDL waits at most 5 s for a lock and then fails cleanly; rerun it outside the sync window.

Open questions for the user:
1. Confirm hosting (Vercel Hobby, non-commercial) and that the GitHub repo is under a personal account.
2. Confirm Spanish UI.
3. Confirm the default sort: newest first, with undated listings last. The alternative is cheapest first.
4. Are the outlier thresholds in 4.8 acceptable as a starting point?
5. Should discarded listings also disappear from the statistics? The design says yes: statistics follow the visible set.
6. Is "price drop" as "current price below the highest price ever seen" the wanted definition for the badge and filter?
7. Is the pipeline tweak (long cache-control on cover uploads) approved?
8. Which v1.1 items, if any, should move into version 1?
9. Is light theme only acceptable for version 1?

## Appendix A. Findings rejected or resolved differently

| Finding | Decision | Why |
|---|---|---|
| UX: make the default sort independent of dates | Kept `listed_date.desc`, with unknown dates always last | With undated rows last, they no longer bury the new listings. Visited listings get a date 99.5% of the time, so coverage will be near complete after the backfill. Left as open question 3. |
| Feasibility: make `mockFetch` follow the PostgREST and auth wire contracts | Not built; replaced by the `Api` seam the scope reviewer asked for | The two reviewers contradicted each other. An interface-level mock removes the protocol emulation and its risks. The wire facts are kept in the conventions, and the real protocol is proven in milestone 5. |
| Feasibility: a custom three-height phone sheet with a drag handle | Not built; the UX reviewer's layout is used (full-screen views, fixed card, shadcn `Sheet`) | It needs no drag code and no gesture conflict with the map, and it matches the scope reviewer's "simplified" phone milestone. |
| UX: fix the per-listing market position (major), against scope: defer it | Deferred to v1.1 with the corrected bedrooms × furnished segment recorded | It is not in the user's feature list. The confound itself is fixed in what ships: `SegmentTable` splits by furnished, and the legend carries the hint. |
| Security: scripted `POST /auth/v1/signup` check | Replaced by `GET /auth/v1/settings` | The POST would create a junk user exactly when the check fails. The GET reports `disable_signup` and `anonymous_users` without side effects. |
| Security: `details_checked_at` so picture-less listings are not revisited daily | Deferred to v1.1 | The data bug (date drift) is fixed by the write-once condition. The revisit costs one request per such listing per day and can still pick up a missing date. The column would need an `ALTER` on the core table and an entry in the `DATA_COLUMNS` exclusion list. |
| Security: `price_history_v` returning both version-date and current-rate conversions | Only current-rate conversion is kept | One convention everywhere removes the disagreement between chart and badge, and removes the historical rate backfill. |
| Security: mutation scope per listing (`'uls:' + property_id`) | One global scope `'user-state'` | Simpler and strictly ordered; a single user's writes are rare. |
| UX: edge arrow pointing to an off-screen hovered listing | The reviewer's alternative, "nothing", is used; the arrow is in the v1.1 backlog | The table view always has the marker on screen; in map view a click pans. |
| Scope: cut "roving tabindex with focus restoration" | Replaced by the `aria-activedescendant` grid pattern with the v1 keys | The UX reviewer showed roving tabindex breaks under virtualization. The replacement is one small hook. |
| Feasibility: SwiftShader flags for CI | Not applied in v1 | E2E does not run in CI (scope finding). The flags are noted in Appendix B as the local fallback. |

Every other blocker, major and minor finding is applied as described in the sections above.

## Appendix B. Not verified; check these first

| # | Assumption | How to check, and when |
|---|---|---|
| 1 | The strict storage policy lets `createSignedUrls` work | Milestone 5: sign one path, load the image (HTTP 200), and confirm `.list()` returns nothing. On failure apply migration 006. |
| 2 | `alter default privileges for role postgres revoke execute on functions from public` is allowed for `postgres` on this project | Milestone 3: migration 001 applies and V4a passes. |
| 3 | Revoking EXECUTE on `rls_auto_enable()` does not stop the event trigger | Milestone 3: migration 002 creates a table afterwards; V1 shows `relrowsecurity = t` for `user_listing_state`. |
| 4 | `GET /auth/v1/settings` is reachable through the gateway with the publishable key | Milestone 1 curl. If it is blocked, check the two toggles by eye and try one manual sign-up from the browser console. |
| 5 | Partial upsert through supabase-js keeps the other column (verified in PostgREST source, not end to end) | Milestone 3 V8 (SQL level) and milestone 13 (`user-state` spec plus one real note and favourite). |
| 6 | The PostgREST gateway compresses JSON responses | Milestone 5: the network panel shows `content-encoding` and a transferred size well below 1.6 MB. |
| 7 | The shadcn CLI, Vite 8 and Biome work in a TypeScript 7 project | Milestone 4: `npm run verify`. On failure pin `typescript@~6.0.3`. |
| 8 | Biome reads `web/.gitignore` with the git root one level up, and the `noRestrictedImports` override shape is accepted | Milestone 4: `npx biome check .` on a file with a deliberate forbidden import must fail, and must not scan `dist/`. |
| 9 | The lockfile generated on Windows contains the Linux optional packages | Milestone 4: search `package-lock.json` for the two names before the first push; regenerate from a clean state if missing. |
| 10 | Node 26's Web Storage global does not disturb Vitest in the node environment | Milestone 4: the first unit test run. Storage is injected, so no test should touch the global. |
| 11 | Synthetic mouse events on the MapLibre canvas trigger hover and click | Milestone 8: `__test.hoverLocation(key)` sets feature-state. Otherwise register the browser with `--caps=vision` and use `screenPoint`. |
| 12 | Headless Chromium on the Windows machine provides WebGL2 | Milestone 7: the `data` spec. On `GPUInitializationError` add `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`. |
| 13 | `role="grid"` with `aria-activedescendant` on virtualized rows passes axe and reads well | Milestone 8 by snapshot, milestone 17 `a11y` spec. |
| 14 | The popup's dynamic anchor keeps it inside the 420×320 docked map | Milestone 8: the `map-hover` edge assertion; repeat in table view at milestone 12. |
| 15 | `Intl` in es-CL produces the exact strings in 4.15 | Milestone 4: `lib/format.test.ts` with the expected strings. |
| 16 | The shadcn `chart` component written for Recharts 3.8.0 works with 3.11.3 | Milestone 14: `npm run verify` after restoring the pin, plus a look at the histograms. |
| 17 | Vercel's ignore command behaves as documented on this repo's shallow clone | Milestone 5: a `.py`-only commit shows a cancelled build and a `web/` commit builds. |
| 18 | `git add --renormalize .` changes line endings only | Milestone 0: `git diff --cached --stat` and `git diff --cached -w` (the second must be empty). |
| 19 | The cache-control header is stored for raw-body uploads | Milestone 2: a HEAD request on a newly uploaded cover (through a signed URL) shows `max-age=31536000`. |
| 20 | Queries over the pooler count as activity against free-plan pausing | Not checkable in advance; watch for Supabase's warning email. |

### Critical Files for Implementation
- C:/Users/c-wie/Python Projects/portal-inmobiliario/sql/migrations/003_views.sql
- C:/Users/c-wie/Python Projects/portal-inmobiliario/sql/migrations/004_grants_and_policies.sql
- C:/Users/c-wie/Python Projects/portal-inmobiliario/fetch_data.py
- C:/Users/c-wie/Python Projects/portal-inmobiliario/web/src/api/types.ts
- C:/Users/c-wie/Python Projects/portal-inmobiliario/web/src/features/map/ListingsMap.tsx