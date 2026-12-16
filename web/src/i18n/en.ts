// Every string the interface shows lives here. Numbers, prices and dates are formatted in
// lib/format.ts with Chilean conventions, whatever the language of the copy.
/** `1 listing`, `1.180 listings`. The count arrives formatted, so only the number one is "1". */
function counted(count: string, one: string, many: string): string {
  return `${count} ${count === '1' ? one : many}`;
}

/** What a count of results is a count of, in a view of the marks. */
const COUNTED_IN_VIEW = {
  fav: ['favourite', 'favourites'],
  noted: ['listing with a note', 'listings with a note'],
  discarded: ['discarded listing', 'discarded listings'],
  all: ['listing', 'listings'],
} as const;

/** What the listings of a mode are, inside a sentence. */
const OFFERED = { rent: 'for rent', sale: 'for sale' } as const;
type Operation = keyof typeof OFFERED;

/** What they are by the type that is chosen; `any` without one. */
const HOMES = {
  any: ['home', 'homes'],
  apartment: ['apartment', 'apartments'],
  house: ['house', 'houses'],
} as const;

export const en = {
  app: {
    name: 'Properties',
    tagline: 'Homes for rent and for sale in north-east Santiago',
  },
  login: {
    email: 'Email',
    password: 'Password',
    submit: 'Sign in',
    submitting: 'Signing in…',
  },
  shell: {
    /** The menu at the right end of the bar. */
    account: 'Account',
    signedInAs: 'Signed in as',
    signOut: 'Sign out',
    /** The choice of the header between the two modes. */
    mode: 'Rent or sale',
    modes: { rent: 'Rent', sale: 'Sale' },
    /** The choice of the header, from 768 px: the big map with the list, or the table. */
    view: 'View',
    viewMap: 'Map',
    viewTable: 'Table',
    /** The first control of the page, for the keyboard: past the filters and the map. */
    skip: 'Skip to the listings',
    ufToday: 'UF today',
    usdToday: 'Dollar today',
    /** The same when the last value known is of another day: the dollar has none on weekends. */
    ufOf: (date: string) => `UF of ${date}`,
    usdOf: (date: string) => `Dollar of ${date}`,
    updated: 'Listings updated',
    offline: 'No connection. What was loaded stays; the rest waits until it is back.',
    /** Of a mode, or of its apartments or its houses alone. */
    staleData: (type: keyof typeof HOMES, operation: Operation, date: string, time: string) =>
      `The ${HOMES[type][1]} ${OFFERED[operation]} were last updated on ${date} at ${time}.`,
    loadAgain: 'Load them again',
    loadingListings: (operation: Operation) => `Loading listings ${OFFERED[operation]}…`,
    /** After it, once the first of them have arrived: `3.000 of 4.752`. */
    loadedSoFar: (read: string, total: string) => `${read} of ${total}`,
    listingsNotLoaded: (operation: Operation) => `Listings ${OFFERED[operation]} not loaded`,
    droppedRows: (count: string) => `${counted(count, 'row', 'rows')} could not be read`,
    pagination: 'Pages',
    /** The second pager of the phone's list, under its last row. */
    paginationEnd: 'Pages, at the end of the list',
    previous: 'Previous',
    next: 'Next',
    pageOf: (page: string, pages: string) => `Page ${page} of ${pages}`,
    pageOfShort: (page: string, pages: string) => `${page} of ${pages}`,
    close: 'Close',
    coverOf: (title: string) => `Cover picture of ${title}`,
    noCover: 'No cover picture',
    retry: 'Retry',
    missing: '—',
  },
  results: {
    /** How many listings show, in large type: `37 apartments for sale`. */
    count: (shown: string, type: keyof typeof HOMES, operation: Operation) => {
      const [one, many] = HOMES[type];
      return `${counted(shown, one, many)} ${OFFERED[operation]}`;
    },
    /** And after it, when the filters hide some: `of 600 active listings`. */
    ofActive: (total: string) => `of ${counted(total, 'active listing', 'active listings')}`,
    /** The same in a view of the marks, for what that view holds: `2 favourites`, `of 3`. */
    countInView: (shown: string, view: keyof typeof COUNTED_IN_VIEW) => {
      const [one, many] = COUNTED_IN_VIEW[view];
      return counted(shown, one, many);
    },
    ofAll: (total: string) => `of ${total}`,
    rowRange: (from: string, to: string) => `Listings ${from} to ${to}`,
    sortLabel: 'Order',
    sort: {
      'listed_date.desc': 'Newest first',
      'listed_date.asc': 'Oldest first',
      'total_clp.asc': 'Price: low to high',
      'total_clp.desc': 'Price: high to low',
      'total_clp_per_m2.asc': 'Price per m²: low to high',
      'total_clp_per_m2.desc': 'Price per m²: high to low',
      'area_m2.desc': 'Area: largest first',
      'area_m2.asc': 'Area: smallest first',
    },
    outliersHidden: (count: string) => `${counted(count, 'outlier', 'outliers')} hidden`,
    outliersShown: (count: string) => `${counted(count, 'outlier', 'outliers')} shown`,
    showOutliers: 'Show',
    hideOutliers: 'Hide',
    /** The same buttons for a screen reader, which may hear them away from their sentence. */
    showOutliersLabel: 'Show outliers',
    hideOutliersLabel: 'Hide outliers',
    /** The discarded listings the everyday view leaves out, and the way to them. */
    discardedHidden: (count: string) => `${count} discarded hidden`,
    showDiscarded: 'Show',
    showDiscardedLabel: 'Show the discarded listings',
    none: 'No listing matches these filters.',
    /** A mode without a single listing. The sales are being loaded kind by kind: "yet". */
    noneAtAll: {
      rent: 'There are no listings for rent.',
      sale: 'There are no listings for sale yet.',
    },
    /** A view of the marks that holds nothing in this mode, whatever the other filters. */
    noneInView: {
      fav: (operation: Operation) =>
        `No favourites ${OFFERED[operation]} yet. The star on a listing keeps it here, also after the portal drops it.`,
      noted: (operation: Operation) => `No listing ${OFFERED[operation]} has a note yet.`,
      discarded: (operation: Operation) => `No listing ${OFFERED[operation]} is discarded.`,
    },
  },
  filters: {
    label: 'Filters',
    search: 'Search by title or listing id',
    searchPlaceholder: 'Title or id',
    type: 'Type',
    types: { apartment: 'Apartments', house: 'Houses' },
    price: 'Price',
    priceTitle: { rent: 'Price per month', sale: 'Price' },
    /** Under the fields of the price range: what the price is. */
    priceNote: {
      rent: 'In pesos: rent plus common expenses, when the listing states them.',
      sale: 'In UF. A price published in pesos counts at the UF of today.',
    },
    /** The same while the price is set in the other money of the mode. */
    priceNoteOther: {
      rent: 'In UF at the value of today: rent plus common expenses, when the listing states them.',
      sale: 'In pesos at the UF of today.',
    },
    /** The choice of the money the price range is in. */
    money: { label: 'Currency of the price', clp: 'CLP', uf: 'UF' },
    bedrooms: 'Bedrooms',
    /** The buttons: `1` … `4`, and `5+` for the last. */
    bedsOption: (count: string, orMore: boolean) => (orMore ? `${count}+` : count),
    bedsLabel: (count: string, orMore: boolean) =>
      orMore ? `${count} or more bedrooms` : counted(count, 'bedroom', 'bedrooms'),
    bathrooms: 'Bathrooms',
    bathsOption: (count: string) => `${count}+`,
    bathsAtLeast: (count: string) => `${count} or more bathrooms`,
    /** A choice with the listings behind it, for a screen reader: `2 bedrooms, 386 listings`. */
    choice: (name: string, count: string) => `${name}, ${counted(count, 'listing', 'listings')}`,
    area: 'Area',
    ppm2: 'Price per m²',
    ppm2Note: {
      rent: 'In pesos, on the rent plus common expenses.',
      sale: 'In UF per m².',
    },
    furnishing: 'Furnishing',
    furnished: { yes: 'Furnished', no: 'Unfurnished' },
    cut: 'Price cut',
    cutOption: (percent: string) => `${percent}+`,
    cutLabel: (percent: string) => `Price cut of ${percent} or more`,
    cutNote: 'Below the highest price the listing was seen at.',
    days: 'Days on market',
    /** A bound of that range: `1 day`, `30 days`. */
    daysCount: (days: string) => counted(days, 'day', 'days'),
    /** The listings with the tag New, and what that means. */
    fresh: 'New only',
    freshHint: (days: string) => `Listed in the last ${days} days`,
    /** Which listings show, by what the user made of them (domain/marks.ts). */
    mine: {
      label: 'My marks',
      /** The first choice, which is the everyday view. */
      none: 'All but discarded',
      fav: 'Favourites',
      noted: 'With a note',
      discarded: 'Discarded',
      all: 'Everything',
    },
    undated: (count: string) =>
      count === '1'
        ? '1 listing has no known date and never matches.'
        : `${count} listings have no known date and never match.`,
    min: 'From',
    max: 'To',
    noMin: 'No minimum',
    noMax: 'No limit',
    minOf: (name: string) => `Minimum: ${name}`,
    maxOf: (name: string) => `Maximum: ${name}`,
    range: {
      any: 'Any',
      /** The same for the price per m², whose bars have the colours of the map. */
      anyColoured: 'Any · colours the map',
      between: (low: string, high: string) => `${low} to ${high}`,
      from: (low: string) => `from ${low}`,
      upTo: (high: string) => `up to ${high}`,
    },
    clear: 'Clear filters',
    clearCount: (count: string) => `Clear ${counted(count, 'filter', 'filters')}`,
    /** The button of the bar that folds their column; folded, it is `sheet.open`. */
    hide: 'Hide filters',
    remove: (name: string) => `Remove the filter: ${name}`,
    matching: (shown: string, total: string) =>
      `${shown} of ${counted(total, 'listing', 'listings')} ${shown === '1' ? 'matches' : 'match'}.`,
  },
  /** What the user made of a listing: a favourite or a discarded one, and a note. */
  marks: {
    /** The two buttons of a listing; each stays pressed while it holds. */
    favourite: 'Favourite',
    discard: 'Discard',
    /** The same as signs on a row that has no buttons. */
    isFavourite: 'Favourite',
    isDiscarded: 'Discarded',
    hasNote: 'Has a note',
    column: 'My marks',
    notSeenSince: (date: string) => `Not seen since ${date}`,
    note: 'Note',
    notePlaceholder: 'Only you see it. It is saved as you type.',
    saving: 'Saving…',
    saved: 'Saved',
    notSaved: 'Not saved',
    noteLength: (used: string, most: string) => `${used} of ${most} characters`,
    /** The messages that come up from the corner of the screen. */
    discarded: 'Listing discarded.',
    /** A change other than a discard took the listing out of the view on screen. */
    leftView: 'Listing removed from this view.',
    undo: 'Undo',
    statusNotSaved: 'The change could not be saved.',
    noteNotSaved: 'The note could not be saved.',
    export: 'Export my marks',
    exportHint: 'Favourites, discarded listings and notes, as a CSV file',
    /** `properties-marks-2026-12-06.csv`. */
    exportFile: (date: string | null) =>
      date === null ? 'properties-marks.csv' : `properties-marks-${date}.csv`,
    notExported: 'The marks could not be exported.',
  },
  /** The table view (from 768 px): the results as a table, next to the small map. */
  table: {
    label: 'Table of listings',
    /** The headers, by the field each column shows. */
    columns: {
      total_clp: 'Price',
      total_clp_per_m2: 'Price per m²',
      bedrooms: 'Beds',
      bathrooms: 'Baths',
      area_m2: 'Area',
      furnished: 'Furnished',
      listed_date: 'Listed',
      title: 'Title',
    },
    yes: 'Yes',
    no: 'No',
  },
  /** The filters where they have no column of their own: a sheet over the page. */
  sheet: {
    /** The button that opens it: `Filters`, or `Filters (3)` with three in use. */
    open: (inUse: string | null) => (inUse === null ? 'Filters' : `Filters (${inUse})`),
    title: 'Filters',
    outliers: 'Outliers',
    /** Over the button that takes away a zone, which is drawn on the map. */
    zone: 'Zone drawn on the map',
    outliersHint: 'Listings whose figures look wrong stay out of the results unless shown.',
    show: (count: string) => `Show ${counted(count, 'listing', 'listings')}`,
    /** The same button while there is no count to say. */
    showUncounted: 'Show listings',
  },
  /** The phone layout: the map or the list, one at a time. */
  phone: {
    view: 'View',
    views: { map: 'Map', list: 'List', analysis: 'Analysis' },
    seeList: 'See the list',
    tapped: 'Tapped on the map',
    hideCard: 'Hide this card',
    seeAll: 'See them all',
  },
  zone: {
    draw: 'Draw zone',
    redraw: 'Redraw zone',
    clear: 'Clear zone',
    drawing: 'Drawing a zone',
    hint: 'Click the map to add corners. Click the first corner, or double-click, to close the shape.',
    hintTouch: 'Tap the map to add corners. Tap the first corner, or Finish, to close the shape.',
    corners: (count: string) => counted(count, 'corner', 'corners'),
    finish: 'Finish',
    cancel: 'Cancel',
    useView: 'Use the visible map',
  },
  quality: {
    badge: 'Outlier',
    why: (reasons: string) => `Hidden from the results by default: ${reasons}.`,
    reasons: {
      bedrooms: 'more than 10 bedrooms',
      bathrooms: 'more than 10 bathrooms',
      area_large: 'area above 2.000 m²',
      area_small: 'area below 15 m²',
      price_high: 'price above UF 1.000',
      ppm2_low: 'price per m² below UF 0,05',
      ppm2_high: 'price per m² above UF 3',
    },
  },
  panel: {
    label: 'Listings',
    /**
     * The same column in the table view, under the small map: what was chosen in the table, or
     * the analysis while nothing is.
     */
    selection: 'Selection',
    results: 'Results',
    listing: 'Listing details',
    building: 'Listings at this location',
    listingsHere: (count: string) => `${counted(count, 'listing', 'listings')} at this location`,
    backToLocation: (count: string) => `${count} at this location`,
    position: (index: string, total: string) => `${index} of ${total}`,
    previousListing: 'Previous listing',
    nextListing: 'Next listing',
    notActive: (id: string, operation: Operation) =>
      `Listing ${id} is not among the active listings ${OFFERED[operation]}.`,
    notInResults: 'This listing does not match the current filters.',
    noLocation: 'There is no active listing at this location.',
    noneMatchHere: (count: string) =>
      count === '1'
        ? 'The listing at this location does not match the current filters.'
        : `The ${count} listings at this location do not match the current filters.`,
    moreHere: (count: string) =>
      `${count} more at this location ${count === '1' ? 'does' : 'do'} not match the current filters.`,
    openOnPortal: 'Open on Portal Inmobiliario',
    googleMaps: 'View on Google Maps',
    newTab: '(opens in a new tab)',
  },
  /** What the matching listings have in common: next to the big map, or under the small one. */
  analysis: {
    /** The two tabs over the list of the map view. */
    tabs: { label: 'Listings or analysis', list: 'List', analysis: 'Analysis' },
    label: 'Analysis',
    title: (count: string) => `Analysis of ${counted(count, 'listing', 'listings')}`,
    median: 'median',
    /** Under the bars of a figure: the half of the listings around the median. */
    half: (low: string, high: string) => `half from ${low} to ${high}`,
    /** Why the count of a figure is lower than the one of the title. */
    known: (count: string) => `${count} state it`,
    bedrooms: {
      title: 'By bedrooms',
      measure: 'Figure of the table',
      column: 'Bedrooms',
      columns: {
        unfurnished: 'Unfurnished',
        furnished: 'Furnished',
        apartment: 'Apartments',
        house: 'Houses',
        all: 'All',
      },
      note: {
        rent: (few: string) =>
          `Medians, with how many listings. The bedrooms and the furnishing set in the filters do not count here. In grey, fewer than ${few} listings.`,
        sale: (few: string) =>
          `Medians, with how many listings. The bedrooms set in the filters do not count here. In grey, fewer than ${few} listings.`,
      },
    },
    days: 'Days on market',
    /** The listings with a known date. */
    daysOf: (count: string) => `median of ${count}`,
    cuts: 'Price cut',
    cutsBy: (count: string, percent: string) =>
      `${counted(count, 'listing', 'listings')}, by ${percent}`,
    noCuts: 'no listing',
    furnished: 'Furnished',
    furnishedOf: (count: string) => counted(count, 'listing', 'listings'),
  },
  /** A few listings side by side: the button that picks one, the bar of the picked, the table. */
  compare: {
    add: 'Compare',
    full: (most: string) => `Up to ${most} listings can be compared. Take one out first.`,
    tray: 'Comparison',
    pickAnother: 'Pick another listing to compare',
    open: 'Compare',
    clear: 'Clear',
    clearLabel: 'Clear the comparison',
    remove: (letter: string) => `Take ${letter} out of the comparison`,
    /** After the letter on a row of the phone's list. */
    pickedAs: 'in the comparison',
    notListed: 'Not listed',
    title: (count: string) => `Comparison of ${counted(count, 'listing', 'listings')}`,
    showOnMap: 'Show on the map',
    /** The first row: the picture, the tags and the links. */
    listing: 'Listing',
    details: 'Details',
    onPortal: 'On the portal',
    googleMaps: 'Google Maps',
    /** Next to the best figure of a row. */
    lowest: 'Lowest',
    largest: 'Largest',
    totalOrLand: 'Total area, or land',
    priceChange: 'Price change',
    noChange: 'None seen',
    changed: (date: string) => `Changed on ${date}`,
    moved: (percent: string, up: boolean, date: string) =>
      `${up ? 'Up' : 'Down'} ${percent} on ${date}`,
    belowPeak: (percent: string) => `${percent} below its highest`,
    location: 'Location',
    samePlace: (letter: string) => `Same place as ${letter}`,
    distance: (distance: string, letter: string) => `${distance} from ${letter}`,
    loadingSpecs: 'Loading…',
    specsNotLoaded: (letters: string) => `Those of ${letters} could not be loaded.`,
    pageUnread: (letters: string) => `The page of ${letters} was not read yet.`,
    same: 'The same in all',
  },
  /** The pictures of an open listing: one at a time, with the two buttons and the count. */
  gallery: {
    label: 'Pictures',
    previous: 'Previous picture',
    next: 'Next picture',
    /** `3 / 27`. */
    counter: (place: string, total: string) => `${place} / ${total}`,
    /** What a picture after the cover is, for whoever does not see it. */
    pictureOf: (place: string, title: string) => `Picture ${place}: ${title}`,
    notAvailable: 'Picture not available',
    /** Next to Retry: the request for what the listing's own page gave failed. */
    restNotLoaded: 'The rest of this listing could not be loaded.',
  },
  listing: {
    /** After the price of an open rent. */
    perMonth: 'per month',
    /** What that price is made of, under it. */
    rentPlusFee: (rent: string, fee: string) => `Rent ${rent} + common expenses ${fee}`,
    /** Also for a page that states one which does not count: Specifications then lists it. */
    noFeeAdded: 'No common expenses added: the price is the rent alone.',
    noFeeRead: 'Common expenses not read: the price is the rent alone.',
    /** The same next to a price in small type: `UF 45,00 + $166.000`, or `rent only`. */
    rentPlusFeeShort: (rent: string, fee: string) => `${rent} + ${fee}`,
    rentOnly: 'rent only',
    feesUnread: 'fees unread',
    /** Before the price of a project, which is the one of its cheapest home. */
    from: 'from',
    publishedAt: (price: string) => `Published at ${price}`,
    rate: (unit: string, date: string, value: string) => `${unit} of ${date}: ${value}`,
    beds: (count: string) => `${count} bd`,
    baths: (count: string) => `${count} ba`,
    house: 'House',
    project: 'Project',
    furnished: 'Furnished',
    isNew: 'New',
    /** Before the percentage of the tag, for a screen reader. */
    cut: 'Price cut',
    // Short: in a row they share the last line with the title and the tags.
    listedToday: 'Today',
    listedDaysAgo: (days: string) => `${days} days ago`,
    listedYesterday: 'Yesterday',
    noListedDate: 'No date',
    facts: {
      bedrooms: 'Bedrooms',
      bathrooms: 'Bathrooms',
      usefulArea: 'Useful area',
      totalArea: 'Total area',
      /** A house has these two in the place of the two areas above. */
      builtArea: 'Built area',
      land: 'Land',
      perM2: 'Price per m²',
      listed: 'Listed',
      daysOnMarket: 'Days on market',
      lastSeen: 'Last seen',
      /** Only for a listing whose price never changed: the others have the whole history. */
      priceChange: 'Price change',
    },
    noChangeSince: (date: string) => `None since ${date}`,
    /** The prices a listing has had. */
    history: {
      title: 'Price history',
      rentNote: 'The rent as published, without common expenses.',
      loading: 'Loading…',
      notLoaded: 'It could not be loaded.',
      /** Next to each price: what it moved from the one before. */
      firstSeen: 'First seen',
      sameValue: 'Same value',
      moved: (percent: string, up: boolean) => `${up ? 'Up' : 'Down'} ${percent}`,
    },
    listedSource: {
      published: 'date on the portal',
      first_seen: 'first seen by the pipeline',
    },
    seenSince: (date: string) => `No date · seen since ${date}`,
    atLeastDays: (days: string) => `at least ${days}`,
    /** Over what the listing's own page states, which is in the portal's words. */
    specs: 'Specifications',
  },
  map: {
    label: 'Map of listings',
    loading: 'Loading map…',
    unavailable: 'The map could not start (it needs WebGL2). The list of results still works.',
    notLoaded:
      'The map could not be loaded. Reload the page to try again. The list of results still works.',
    from: (price: string) => `from ${price}`,
    searchArea: 'Dashed line: the area the pipeline searches',
    listingsHere: (count: string) => `${counted(count, 'listing', 'listings')} at this location`,
    priceRange: (low: string, high: string) => `${low} to ${high}`,
    more: (count: string) => `+${count} more · click to see them all`,
    oneOf: (count: string) => `1 of ${count} here`,
    /** What the colours of the markers are: `Price per m² low ●●●●● high`. */
    heat: { name: 'Price per m²', low: 'low', high: 'high' },
  },
  errors: {
    invalid_credentials: 'Wrong email or password.',
    rate_limited: 'Too many attempts. Wait a minute and try again.',
    network: 'No connection to the server. Check the internet connection and try again.',
    forbidden: 'No permission: check the grants and policies (python scripts/verify_db.py).',
    unknown: 'Something went wrong. Try again.',
  },
  startup: {
    title: 'The app could not start',
    url: 'VITE_SUPABASE_URL in web/.env.local is missing or is not an https URL such as https://<project-ref>.supabase.co.',
    key: 'VITE_SUPABASE_PUBLISHABLE_KEY in web/.env.local is missing or is not a publishable key (sb_publishable_…).',
    secret_key:
      'web/.env.local holds a secret key. Use the publishable key (sb_publishable_…), and rotate the secret key in the Supabase dashboard.',
    unknown: 'Reload the page. If it keeps failing, check the browser console.',
  },
} as const;
