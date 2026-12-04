// Every string the interface shows lives here. Numbers, prices and dates are formatted in
// lib/format.ts with Chilean conventions, whatever the language of the copy.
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
    activeListings: (count: string) => `${count} active listings`,
    droppedRows: (count: string) => `${count} rows could not be read`,
    rowRange: (from: string, to: string, total: string) =>
      `Listings ${from} to ${to} of ${total}, ordered by id`,
    pagination: 'Pages',
    previous: 'Previous',
    next: 'Next',
    pageOf: (page: string, pages: string) => `Page ${page} of ${pages}`,
    selectHint: 'Choose a listing on the map or in the table to open it.',
    listingsHere: (count: string) => `${count} listings at this location`,
    selected: 'Selected listing',
    notActive: (id: string) => `Listing ${id} is not among the active listings.`,
    openOnPortal: 'Open on Portal Inmobiliario',
    close: 'Close',
    coverOf: (title: string) => `Cover picture of ${title}`,
    noCover: 'No cover picture',
    retry: 'Retry',
    missing: '—',
    columns: {
      listing: 'Listing',
      price: 'Price',
      bedrooms: 'Beds',
      bathrooms: 'Baths',
      area: 'Area',
      listed: 'Listed',
    },
  },
  map: {
    label: 'Map of listings',
    loading: 'Loading map…',
    unavailable: 'The map could not start (it needs WebGL2). The table below still works.',
    notLoaded:
      'The map could not be loaded. Reload the page to try again. The table below still works.',
    from: (price: string) => `from ${price}`,
    searchArea: 'Dashed line: the area the pipeline searches',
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
