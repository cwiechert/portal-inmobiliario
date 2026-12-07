import { useQueryClient } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { markedListingsKey, useActiveListings } from '@/data/listings';
import { useRates } from '@/data/rates';
import type { ListingRow } from '@/data/schema';
import { useUserState } from '@/data/userState';
import { hasNote, marksCsv } from '@/domain/marks';
import { en } from '@/i18n/en';

/** Hands the browser a text to save as a file. The mark in front tells Excel it is UTF-8. */
function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob(['﻿', text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // The download has its own copy by then.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * The user's marks as a CSV file (`marksCsv`), built from what the app already holds: nothing
 * is asked of the server. It sits on the band at the top, so the focus outline and the hover
 * are the band's.
 */
export function ExportMarksButton({ className }: { className?: string }) {
  const queryClient = useQueryClient();
  const marks = useUserState().data;
  const listings = useActiveListings().data;
  const today = useRates().data?.today_cl ?? null;
  const any =
    marks !== undefined &&
    [...marks.values()].some((mark) => mark.status !== null || hasNote(mark));

  const handleClick = () => {
    if (!marks || !any) {
      return;
    }
    // The active listings, and the ones no longer listed that were loaded for their marks.
    const byId = new Map<string, ListingRow>();
    const loaded = queryClient.getQueriesData<ListingRow[]>({ queryKey: markedListingsKey });
    for (const row of [...(listings?.rows ?? []), ...loaded.flatMap(([, rows]) => rows ?? [])]) {
      byId.set(row.id, row);
    }
    download(en.marks.exportFile(today), marksCsv(marks, byId));
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      title={en.marks.exportHint}
      // Nothing to export yet: it keeps the focus and does nothing.
      aria-disabled={!any}
      onClick={handleClick}
      className={className}
    >
      <Download aria-hidden="true" data-icon="inline-start" />
      {/* Its name alone between 768 and 1024 px, where the band has no room for the words. */}
      <span className="max-lg:sr-only">{en.marks.export}</span>
    </Button>
  );
}
