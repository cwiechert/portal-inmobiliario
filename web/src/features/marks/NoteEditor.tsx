import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { en } from '@/i18n/en';
import { formatInteger } from '@/lib/format';
import { useMarks } from './MarksProvider';

/** The note is saved once the typing has stopped for this long. */
const AUTOSAVE_MS = 800;
/** The most the column takes (migration 002). */
const NOTE_MAX = 4000;
/** From here on the field says how much of that is used. */
const COUNT_FROM = 3800;

type Saving = 'idle' | 'saving' | 'saved' | 'error';

/** The text of a field as the note it stands for, `''` for none: spaces alone are no note. */
const asNote = (text: string) => (text.trim() === '' ? '' : text);

/**
 * The user's note on one listing. There is no button to save it: it is saved a moment after the
 * typing stops, when the field loses the focus, when the listing is left and when the tab is
 * hidden, and the line above the field says how that went. A note of spaces alone is no note.
 *
 * One per listing: the parent gives it a `key`, so another listing starts a new editor and
 * this one saves what it holds as it goes.
 */
export function NoteEditor({ id }: { id: string }) {
  const { marks, saveNote, noteTakenBack } = useMarks();
  const saved = marks.get(id)?.note ?? '';
  const [text, setText] = useState(saved);
  const [saving, setSaving] = useState<Saving>('idle');
  const fieldId = useId();

  // The saved note changed under a field that is not being edited: another device wrote it, and
  // the marks were read again. While this field is saving, or failed to, the change is its own
  // (the note shown at once, or taken back), and the text that was typed stays.
  const [base, setBase] = useState(saved);
  if (saved !== base) {
    setBase(saved);
    if (text === base && (saving === 'idle' || saving === 'saved')) {
      setText(saved);
    }
  }

  // What the timer and the events below read: they outlive the render that set them up.
  const latest = useRef({ text, saved, saveNote });
  latest.current = { text, saved, saveNote };
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Only the answer to the last save says how the note stands.
  const lastSave = useRef(0);
  const onTheirWay = useRef(0);
  const mounted = useRef(true);

  const save = useRef(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    const now = latest.current;
    const note = asNote(now.text);
    if (note === now.saved) {
      // Typed and taken back: nothing to save. A save still on its way answers for itself.
      if (mounted.current && onTheirWay.current === 0) {
        setSaving((state) => (state === 'saving' ? 'idle' : state));
      }
      return;
    }
    lastSave.current += 1;
    onTheirWay.current += 1;
    const mine = lastSave.current;
    if (mounted.current) {
      setSaving('saving');
    }
    // Asked if this save fails. A text typed over since is saved when that typing stops, and
    // one taken back to the saved note needs no save: neither failure is one to speak of.
    const stillInField = () => asNote(latest.current.text) === note;
    void now.saveNote(id, note === '' ? null : note, stillInField).then((ok) => {
      onTheirWay.current -= 1;
      if (mounted.current && lastSave.current === mine) {
        // Text typed since this save went out is still waiting for its own: not "Saved" yet.
        const waiting = timer.current !== null;
        setSaving(ok ? (waiting ? 'saving' : 'saved') : 'error');
      }
    });
  }).current;

  useEffect(() => {
    mounted.current = true;
    const onHide = () => {
      if (document.visibilityState === 'hidden') {
        save();
      }
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      // Another listing, or the panel closed: what was typed is saved on the way out.
      mounted.current = false;
      save();
    };
  }, [save]);

  const status: Record<Saving, string> = {
    idle: '',
    saving: en.marks.saving,
    saved: en.marks.saved,
    error: en.marks.notSaved,
  };
  // "Retry" of the message at the foot of the screen saves the note without this field knowing:
  // once the note that is saved is the text in the field, nothing is left to say or to retry.
  const line: Saving = saving === 'error' && asNote(text) === saved ? 'saved' : saving;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex min-h-6 items-center justify-between gap-3">
        <label htmlFor={fieldId} className="font-semibold tracking-tight">
          {en.marks.note}
        </label>
        <span className="flex items-center gap-2 text-xs">
          <span
            aria-live="polite"
            className={line === 'error' ? 'text-destructive' : 'text-muted-foreground'}
          >
            {status[line]}
          </span>
          {line === 'error' && (
            <Button
              type="button"
              variant="link"
              size="xs"
              onClick={save}
              className="h-auto px-0 underline decoration-primary/40 underline-offset-[3px] hover:decoration-primary max-md:min-h-11 max-md:min-w-11"
            >
              {en.shell.retry}
            </Button>
          )}
        </span>
      </div>
      <Textarea
        id={fieldId}
        name="note"
        rows={3}
        maxLength={NOTE_MAX}
        autoComplete="off"
        placeholder={en.marks.notePlaceholder}
        value={text}
        onChange={(event) => {
          const typed = event.target.value;
          setText(typed);
          latest.current.text = typed;
          setSaving('saving');
          // Back at the saved note, there will be nothing to write: a save that failed before
          // must not stay on offer, with the text that has just been taken back.
          if (asNote(typed) === saved) {
            noteTakenBack(id);
          }
          if (timer.current !== null) {
            clearTimeout(timer.current);
          }
          timer.current = setTimeout(save, AUTOSAVE_MS);
        }}
        onBlur={save}
        className="min-h-20"
      />
      {text.length >= COUNT_FROM && (
        <p className="text-xs tabular-nums text-muted-foreground">
          {en.marks.noteLength(formatInteger(text.length), formatInteger(NOTE_MAX))}
        </p>
      )}
    </div>
  );
}
