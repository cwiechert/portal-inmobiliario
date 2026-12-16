import { Layer, Source } from 'react-map-gl/maplibre';
import type { LetterPoints } from '@/domain/compare';
import { COMPARE_LAYERS, COMPARE_SOURCE, TOP_HIGHLIGHT_LAYER } from './layers';
import { useLayerAdded } from './useLayerAdded';

/**
 * The letters of the compared listings, each at the corner of its marker, also of one that the
 * filters leave out. It waits for the layers it goes above: all the others.
 */
export function CompareLetters({ points }: { points: LetterPoints }) {
  const highlightAdded = useLayerAdded(TOP_HIGHLIGHT_LAYER);
  if (!highlightAdded) {
    return null;
  }
  return (
    <Source id={COMPARE_SOURCE} type="geojson" data={points}>
      {COMPARE_LAYERS.map((layer) => (
        <Layer key={layer.id} {...layer} />
      ))}
    </Source>
  );
}
