// Fails when a pipeline secret, or mock-mode code, reached the browser bundle.
// Scans every file under dist/ for the markers below and exits 1 if one is found. It prints the
// file and the marker only, never the text around the match, so a leaked value is not copied
// into the build log. Run it after "npm run build".
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const MARKERS = [
  // supabase-js itself contains the bare prefix (key.startsWith("sb_secret_")), so only the
  // prefix followed by key characters counts as a leaked secret key.
  { name: 'sb_secret_', pattern: /sb_secret_[A-Za-z0-9_-]{8}/ },
  { name: 'postgres://', pattern: /postgres:\/\// },
  { name: 'postgresql://', pattern: /postgresql:\/\// },
  { name: 'service_role', pattern: /service_role/ },
  // The app uses the new key format only, so no JWT belongs in the bundle (this also catches the
  // legacy anon and service_role keys).
  { name: 'JWT', pattern: /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}/ },
  // Mock mode must stay out of a normal build: the fixed UF value every generated row uses
  // (src/mocks/generate.ts) and the demo account (src/api/mockApi.ts).
  { name: 'mock data', pattern: /41467\.45|demo@example\.com/ },
  { name: 'test hook', pattern: /__test/ },
];
const distDir = join(import.meta.dirname, '..', 'dist');

function listFiles(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

function run() {
  let files;
  try {
    files = listFiles(distDir);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    files = [];
  }
  if (files.length === 0) {
    console.error('check-bundle: dist/ is missing or empty. Run "npm run build" first.');
    return 1;
  }

  let matches = 0;
  for (const file of files) {
    // latin1 maps every byte to one character, so binary files are scanned too.
    const content = readFileSync(file, 'latin1');
    for (const marker of MARKERS) {
      if (marker.pattern.test(content)) {
        matches += 1;
        const name = relative(distDir, file).split(sep).join('/');
        console.error(`check-bundle: dist/${name} contains "${marker.name}"`);
      }
    }
  }
  if (matches > 0) {
    console.error(`check-bundle: FAILED, ${matches} match(es) in ${files.length} files.`);
    return 1;
  }
  console.log(`check-bundle: OK, ${files.length} files scanned, no secret markers found.`);
  return 0;
}

process.exitCode = run();
