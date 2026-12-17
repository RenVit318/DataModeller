// Helpers for the forms (PSA 8.1, 8.5): the read-back sentence that changes with every
// input, messages next to their field, and saving that never blocks.
import { isDienstFout, type Melding } from '../diensten';
import type { Attachment } from 'svelte/attachments';
import type { Concept } from './concepten';
import type { Navigatie, Omgeving } from './context';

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
  /** A draft from earlier that the user can restore or discard (DM-064), or null. */
  readonly concept: Concept | null;
  /** Put the draft's input on the form; it stays unsaved until the user saves. */
  herstel(): void;
  /** Throw the draft away. */
  weggooien(): void;
}

/** Where a form is and how to put a draft back, for `bewaakInvoer`. */
export interface InvoerOpties {
  /** What the form is, for the question: "stroom KLM", "de nieuwe eis". */
  wat: () => string;
  /** The input to guard; compared as JSON. */
  invoer: () => unknown;
  /** Save without leaving the form; false if it did not succeed. */
  bewaar: () => Promise<boolean>;
  /** Key of the form's draft: "stroom:<id>" or "stroom:nieuw" (DM-064). */
  sleutel: string;
  /** Where the form is, to come back to it from the overview. */
  plek: Navigatie;
  /** Put the input of a draft on the form. */
  herstel: (invoer: unknown) => void;
}

/**
 * Guards a form against losing unsaved input. Leaving it asks first (DM-046); closing or
 * reloading the tab keeps the input as a draft in local storage, offered again when the form
 * opens (DM-064). The form is changed once the user has worked in it and its input differs
 * from where it started. Until the user works in it, the starting point follows the input,
 * so values that the form loads or fills in itself (a stored part, the defaults of a kind of
 * check) do not count.
 */
export function bewaakInvoer(o: Omgeving, opties: InvoerOpties): Invoerwacht {
  const nu = () => JSON.stringify($state.snapshot(opties.invoer()));
  let basis = $state(nu());
  let aangeraakt = $state(false);
  const gewijzigd = $derived(aangeraakt && nu() !== basis);
  $effect(() => {
    const v = nu();
    if (!aangeraakt) basis = v;
  });

  // --- drafts -----------------------------------------------------------------------------
  let concept = $state<Concept | null>(null);
  /** Whether this form wrote a draft that must be removed once the input is saved or undone. */
  let geschreven = false;
  void o.concepten.lees(opties.sleutel).then((c) => {
    if (c && !gewijzigd) concept = c;
  });
  const schrijf = () => {
    // While a draft from earlier waits for the user's choice, it is not overwritten.
    if (concept || !gewijzigd) return;
    geschreven = true;
    void o.concepten.bewaar({ sleutel: opties.sleutel, wat: opties.wat(), plek: $state.snapshot(opties.plek) as Navigatie, invoer: JSON.parse(nu()) });
  };
  const wis = () => {
    if (!geschreven) return;
    geschreven = false;
    void o.concepten.wis(opties.sleutel);
  };
  $effect(() => {
    if (!gewijzigd) {
      wis();
      return;
    }
    nu();
    const t = setTimeout(schrijf, 300);
    return () => clearTimeout(t);
  });
  $effect(() => {
    // Closing or reloading the tab: keep the latest input at once, without a dialog.
    const weg = () => schrijf();
    const verborgen = () => {
      if (document.visibilityState === 'hidden') schrijf();
    };
    addEventListener('pagehide', weg);
    document.addEventListener('visibilitychange', verborgen);
    return () => {
      removeEventListener('pagehide', weg);
      document.removeEventListener('visibilitychange', verborgen);
    };
  });

  $effect(() =>
    o.bewaak({
      wat: opties.wat,
      gewijzigd: () => gewijzigd,
      bewaar: opties.bewaar,
      weggooien: () => {
        geschreven = true;
        wis();
      },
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
    get concept() {
      return concept;
    },
    herstel() {
      if (!concept) return;
      const c = concept;
      concept = null;
      aangeraakt = true;
      geschreven = true;
      opties.herstel(c.invoer);
    },
    weggooien() {
      concept = null;
      geschreven = true;
      wis();
    },
  };
}

/** See `geraakteVelden`. */
export interface GeraakteVelden {
  /** Attach to the form's region: typing in a field, or leaving it, marks it as touched. */
  readonly volg: Attachment<HTMLElement>;
  /** The user tried to save: from now on every message shows. */
  alles(): void;
  /** The messages to show now. */
  filter(meldingen: Melding[]): Melding[];
}

/**
 * DM-050: on a new form, a message about a field shows once the user typed in that field or
 * left it, and a message about the part as a whole once the user saved. So "De formule is
 * leeg" does not appear before the user could fill it in. A stored part shows everything:
 * its messages are about what was saved.
 */
export function geraakteVelden(nieuw: () => boolean): GeraakteVelden {
  let geraakt = $state<string[]>([]);
  let allesTonen = $state(false);
  const raak = (e: Event) => {
    const veld = (e.target as HTMLElement | null)?.closest?.('[data-veld]')?.getAttribute('data-veld');
    if (veld && !geraakt.includes(veld)) geraakt = [...geraakt, veld];
  };
  return {
    volg: (el) => {
      el.addEventListener('input', raak);
      el.addEventListener('change', raak);
      el.addEventListener('focusout', raak);
      return () => {
        el.removeEventListener('input', raak);
        el.removeEventListener('change', raak);
        el.removeEventListener('focusout', raak);
      };
    },
    alles() {
      allesTonen = true;
    },
    filter(meldingen) {
      if (allesTonen || !nieuw()) return meldingen;
      return meldingen.filter((m) => m.plek.veld !== undefined && geraakt.some((v) => m.plek.veld === v || m.plek.veld?.startsWith(`${v}.`) || v.startsWith(`${m.plek.veld}.`)));
    },
  };
}
