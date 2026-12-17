// Drafts of forms (DM-064): input that is not saved is kept in the browser's local storage,
// per specification and per form, so it survives closing or reloading the tab. A draft is
// removed when the form is saved, when the user discards it, or when the input is back to
// what is stored. Local storage may be missing (private mode, an embedded page): then the
// app works as before, without drafts.
import type { Navigatie } from './context';

/** One draft: what the form is, where it is, the unsaved input and when it was kept. */
export interface Concept {
  /** Key of the form within the specification: "stroom:<id>", "eis:nieuw". */
  sleutel: string;
  /** What the form is, as in the question: "stroom KLM", "de nieuwe eis". */
  wat: string;
  /** Where the form is, to go back to it. */
  plek: Navigatie;
  /** The input of the form, as the form gives it. */
  invoer: unknown;
  /** ISO time it was kept. */
  tijd: string;
}

export interface Concepten {
  lees(sleutel: string): Promise<Concept | null>;
  /** Keep a draft; its time is now. */
  bewaar(c: Omit<Concept, 'tijd'>): Promise<void>;
  wis(sleutel: string): Promise<void>;
  /** All drafts of the open specification, newest first. */
  alle(): Promise<Concept[]>;
}

const VOORVOEGSEL = 'datamodeller:concept:';

function opslag(): Storage | null {
  try {
    const s = globalThis.localStorage;
    // Some embedded pages have the object but refuse writes.
    s.setItem(`${VOORVOEGSEL}test`, '1');
    s.removeItem(`${VOORVOEGSEL}test`);
    return s;
  } catch {
    return null;
  }
}

/**
 * The drafts of one specification. `specificatie` gives its id in local storage once it is
 * known; until then nothing is read or written.
 */
export function maakConcepten(specificatie: Promise<string | null>, s: Storage | null = opslag()): Concepten {
  const sleutel = async (k: string) => {
    const id = await specificatie;
    return s && id ? `${VOORVOEGSEL}${id}:${k}` : null;
  };
  return {
    async lees(k) {
      const key = await sleutel(k);
      if (!key || !s) return null;
      try {
        const v = s.getItem(key);
        return v ? (JSON.parse(v) as Concept) : null;
      } catch {
        return null;
      }
    },
    async bewaar(c) {
      const key = await sleutel(c.sleutel);
      if (!key || !s) return;
      try {
        s.setItem(key, JSON.stringify({ ...c, tijd: new Date().toISOString() }));
      } catch {
        // Storage full or refused: the in-page question still guards the input.
      }
    },
    async wis(k) {
      const key = await sleutel(k);
      if (key && s) s.removeItem(key);
    },
    async alle() {
      const begin = await sleutel('');
      if (!begin || !s) return [];
      const uit: Concept[] = [];
      for (let i = 0; i < s.length; i++) {
        const key = s.key(i);
        if (!key?.startsWith(begin)) continue;
        try {
          uit.push(JSON.parse(s.getItem(key) ?? '') as Concept);
        } catch {
          // An unreadable draft is skipped.
        }
      }
      return uit.sort((a, b) => b.tijd.localeCompare(a.tijd));
    },
  };
}

/** "vandaag om 14:05" or "16 december om 14:05", for the draft notice. */
export function wanneer(iso: string, nu = new Date()): string {
  const t = new Date(iso);
  const tijd = t.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
  const zelfdeDag = t.toDateString() === nu.toDateString();
  return zelfdeDag ? `vandaag om ${tijd}` : `${t.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' })} om ${tijd}`;
}
