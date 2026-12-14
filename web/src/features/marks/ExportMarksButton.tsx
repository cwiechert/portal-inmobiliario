import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { errorCodeOf } from '@/api/types';
import { Button } from '@/components/ui/button';
import { useFetchListings } from '@/data/listings';
import { useRates } from '@/data/rates';
import { useUserState } from '@/data/userState';
import { markedIds, marksCsv } from '@/domain/marks';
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
 * The user's marks as a CSV file (`marksCsv`): every one of them, whatever mode is on screen.
 * The app may hold the listings of one mode alone, so it asks for the marked ones by their ids.
 * It sits on the band at the top, so the focus outline and the hover are the band's.
 */
export function ExportMarksButton({ className }: { className?: string }) {
  const marks = useUserState().data;
  const today = useRates().data?.today_cl ?? null;
  const { mutate, isPending } = useFetchListings();
  const ids = marks === undefined ? [] : markedIds(marks);
  const idle = ids.length > 0 && !isPending;

  const handleClick = () => {
    if (!marks || !idle) {
      return;
    }
    mutate(ids, {
      onSuccess: (rows) =>
        download(
          en.marks.exportFile(today),
          marksCsv(marks, new Map(rows.map((row) => [row.id, row]))),
        ),
      onError: (error) => {
        // One message, however many times it is pressed.
        toast.error(`${en.marks.notExported} ${en.errors[errorCodeOf(error)]}`, { id: 'export' });
      },
    });
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      title={en.marks.exportHint}
      // Nothing to export yet, or a file on its way: it keeps the focus and does nothing.
      aria-disabled={!idle}
      onClick={handleClick}
      className={className}
    >
      <Download aria-hidden="true" data-icon="inline-start" />
      {/* Its name alone between 768 and 1024 px, where the band has no room for the words. */}
      <span className="max-lg:sr-only">{en.marks.export}</span>
    </Button>
  );
}
