// Helpers for the forms (PSA 8.1, 8.5): the read-back sentence that changes with every
// input, messages next to their field, and saving that never blocks.
import { isDienstFout, type Melding } from '../diensten';
import type { Attachment } from 'svelte/attachments';
import type { Omgeving } from './context';

export interface Bekeken<R> {
  readonly waarde: R | null;
}

/**
 * Calls `bekijk` with a snapshot of the input a moment after every change (API 1 point 10).
 * A request replaced by a newer one ends with 'vervangen' and is ignored.
 */
export function bekijkBij<T, R>(invoer: () => T, bekijk: (v: T) => Promise<R>, wacht = 150): Bekeken<R> {
  let waarde = $state<R | null>(null);
  let teller = 0;
  $effect(() => {
    const v = $state.snapshot(invoer()) as T;
    const nr = ++teller;
    const t = setTimeout(() => {
      bekijk(v).then(
        (r) => {
          if (nr === teller) waarde = r;
        },
        (e: unknown) => {
          if (isDienstFout(e) && e.code === 'vervangen') return;
          if (nr === teller) waarde = null;
        },
      );
    }, wacht);
    return () => clearTimeout(t);
  });
  return {
    get waarde() {
      return waarde;
    },
  };
}

/** Messages of a form: the preview of the unsaved input and the stored ones, once each. */
export function samen(...lijsten: (Melding[] | null | undefined)[]): Melding[] {
  const uit: Melding[] = [];
  for (const lijst of lijsten) for (const m of lijst ?? []) if (!uit.some((x) => x.sleutel === m.sleutel)) uit.push(m);
  return uit;
}

/** Messages about one field, e.g. "naam" or "parameters.minInclusive". */
export const vanVeld = (meldingen: Melding[], veld: string): Melding[] => meldingen.filter((m) => m.plek.veld === veld);

/** Messages about the part as a whole, or about a field the form does not show. */
export const algemeen = (meldingen: Melding[], velden: string[]): Melding[] =>
  meldingen.filter((m) => !m.plek.veld || !velden.some((v) => m.plek.veld === v || m.plek.veld?.startsWith(`${v}.`)));

/** A DOM id from a field key: letters, digits and "-" only. */
export const veldId = (vorm: string, veld: string): string => `${vorm}-${veld.replace(/[^A-Za-z0-9-]/g, '-')}`;

/** Value for aria-describedby: the id of the field's messages, if there are any. */
export const beschrevenDoor = (meldingen: Melding[], vorm: string, veld: string, extra?: string): string | undefined => {
  const ids = [vanVeld(meldingen, veld).length ? `${veldId(vorm, veld)}-meldingen` : '', extra ?? ''].filter(Boolean);
  return ids.length ? ids.join(' ') : undefined;
};

/** Focus the field a message pointed to, once it is on the screen (PSA 8.9, "Ga naar"). */
export function focusVeld(wortel: HTMLElement | undefined, veld: string | undefined): void {
  if (!wortel || !veld) return;
  const doel = wortel.querySelector<HTMLElement>(`[data-veld="${CSS.escape(veld)}"]`);
  doel?.focus();
}

/** The guard of one form, see `bewaakInvoer`. */
export interface Invoerwacht {
  /** Whether the user changed the input since it was loaded or saved. */
  readonly gewijzigd: boolean;
  /** Attach to the form's region: input, change and clicks in it count as the user's work. */
  readonly volg: Attachment<HTMLElement>;
  /** The input is saved (or removed): what is on the form now is the new starting point. */
  opgeslagen(): void;
}

/**
 * Guards a form against losing unsaved input when the user leaves it (DM-046). The form is
 * changed once the user has worked in it (`raak`) and its input differs from where it started.
 * Until the user works in it, the starting point follows the input, so values that the form
 * loads or fills in itself (a stored part, the defaults of a kind of check) do not count.
 */
export function bewaakInvoer(o: Omgeving, opties: { wat: () => string; invoer: () => unknown; bewaar: () => Promise<boolean> }): Invoerwacht {
  const nu = () => JSON.stringify($state.snapshot(opties.invoer()));
  let basis = $state(nu());
  let aangeraakt = $state(false);
  const gewijzigd = $derived(aangeraakt && nu() !== basis);
  $effect(() => {
    const v = nu();
    if (!aangeraakt) basis = v;
  });
  $effect(() =>
    o.bewaak({
      wat: opties.wat,
      gewijzigd: () => gewijzigd,
      bewaar: opties.bewaar,
    }),
  );
  return {
    get gewijzigd() {
      return gewijzigd;
    },
    volg(el) {
      // Capture: the user's work must count before the field's own handler changes the input.
      const raak = () => (aangeraakt = true);
      for (const t of ['input', 'change', 'click']) el.addEventListener(t, raak, true);
      return () => {
        for (const t of ['input', 'change', 'click']) el.removeEventListener(t, raak, true);
      };
    },
    opgeslagen() {
      basis = nu();
      aangeraakt = false;
    },
  };
}
