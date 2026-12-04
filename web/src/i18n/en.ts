// Every string the interface shows lives here. Numbers, prices and dates are formatted in
// lib/format.ts with Chilean conventions, whatever the language of the copy.
/** `1 listing`, `1.180 listings`. The count arrives formatted, so only the number one is "1". */
function counted(count: string, one: string, many: string): string {
  return `${count} ${count === '1' ? one : many}`;
}

export const en = {
  app: {
    name: 'Rentals',
    tagline: 'Rental listings in north-east Santiago',
  },
  login: {
    email: 'Email',
    password: 'Password',
    submit: 'Sign in',
    submitting: 'Signing in…',
  },
  shell: {
    signedInAs: 'Signed in as',
    signOut: 'Sign out',
    ufToday: 'UF today',
    usdToday: 'Dollar today',
    loadingListings: 'Loading listings…',
    activeListings: (count: string) => counted(count, 'active listing', 'active listings'),
    droppedRows: (count: string) => `${counted(count, 'row', 'rows')} could not be read`,
    rowRange: (from: string, to: string, total: string) =>
      `Listings ${from} to ${to} of ${total}, ordered by id`,
    pagination: 'Pages',
    previous: 'Previous',
    next: 'Next',
    pageOf: (page: string, pages: string) => `Page ${page} of ${pages}`,
    close: 'Close',
    coverOf: (title: string) => `Cover picture of ${title}`,
    noCover: 'No cover picture',
    retry: 'Retry',
    missing: '—',
  },
  panel: {
    label: 'Listings',
    results: 'Results',
    listing: 'Listing details',
    building: 'Listings at this location',
    listingsHere: (count: string) => `${counted(count, 'listing', 'listings')} at this location`,
    backToLocation: (count: string) => `${count} at this location`,
    position: (index: string, total: string) => `${index} of ${total}`,
    previousListing: 'Previous listing',
    nextListing: 'Next listing',
    notActive: (id: string) => `Listing ${id} is not among the active listings.`,
    noLocation: 'There is no active listing at this location.',
    openOnPortal: 'Open on Portal Inmobiliario',
    googleMaps: 'View on Google Maps',
    newTab: '(opens in a new tab)',
  },
  listing: {
    perMonth: 'per month',
    publishedAt: (price: string) => `Published at ${price}`,
    rate: (unit: string, date: string, value: string) => `${unit} of ${date}: ${value}`,
    beds: (count: string) => `${count} bd`,
    baths: (count: string) => `${count} ba`,
    furnished: 'Furnished',
    isNew: 'New',
    listedToday: 'Listed today',
    listedDaysAgo: (days: string) => `Listed ${days} days ago`,
    listedYesterday: 'Listed yesterday',
    noListedDate: 'No listing date',
    facts: {
      bedrooms: 'Bedrooms',
      bathrooms: 'Bathrooms',
      usefulArea: 'Useful area',
      totalArea: 'Total area',
      perM2: 'Price per m²',
      listed: 'Listed',
      daysOnMarket: 'Days on market',
      lastSeen: 'Last seen',
    },
    listedSource: {
      published: 'date on the portal',
      first_seen: 'first seen by the pipeline',
    },
    seenSince: (date: string) => `No date · seen since ${date}`,
    atLeastDays: (days: string) => `at least ${days}`,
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
