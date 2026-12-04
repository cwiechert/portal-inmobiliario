// One-time MapLibre setup, imported by ListingsMap (and so only loaded with the map chunk).
// MapLibre 6 finds its worker next to its own file, which no longer exists after bundling:
// Vite emits the worker as a separate file and its URL is handed over here.
import { setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
// After MapLibre's stylesheet, whose popup rules it adjusts.
import './map.css';

setWorkerUrl(workerUrl);
