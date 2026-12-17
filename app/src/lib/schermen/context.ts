// What every screen of the workspace shares: the services, the navigation and the message
// bar (PSA 8.2). Set once by Werkruimte.svelte through Svelte's context.
import { getContext, setContext } from 'svelte';
import type { Dienstenlaag, Id, Onderdeel, Plek } from '../diensten';
import type { Concepten } from './concepten';

/** The services the screens use. */
export type SchermDiensten = Dienstenlaag;

/** The screens of the navigation, in the order of the work (PSA 8.3). */
export type Scherm =
  | 'overzicht'
  | 'afspraak'
  | 'stromen'
  | 'gegevens'
  | 'kwaliteit'
  | 'eisen'
  | 'afleidingsregels'
  | 'testgevallen'
  | 'controle'
  | 'exporteren';

/** Where the workspace is: a screen, and on it a list (no id), a part or a new part. */
export interface Navigatie {
  scherm: Scherm;
  /** The part shown, if not the list. */
  soort?: Onderdeel;
  id?: Id;
  /** A new part of this kind, with values filled in beforehand (e.g. the tested attribute). */
  nieuw?: { soort: Onderdeel; vooraf?: Record<string, string> };
  /** On the Kwaliteit screen: the chosen NORA dimension and quality attribute (DM-065). */
  nora?: { dimensie: Id; kwaliteitsattribuut?: Id };
  /** Field to focus, from a message (PSA 8.9). */
  veld?: string;
}

export interface Omgeving {
  diensten: SchermDiensten;
  gaNaar(n: Navigatie): void;
  /** Go to the place of a message. */
  gaNaarPlek(p: Plek): void;
  /** Show a text in the message bar (PSA 8.2); read by screen readers without moving focus. */
  meld(tekst: string): void;
  /**
   * Register an open form, so that leaving it with unsaved input asks the user first
   * (DM-046). Returns the function that unregisters it.
   */
  bewaak(b: Bewaking): () => void;
  /** Drafts of the forms of the open specification (DM-064). */
  concepten: Concepten;
  /** Calls `luisteraar` after every test run (DM-048). Returns the unsubscribe. */
  opTestRun(luisteraar: () => void): () => void;
}

/** An open form whose input must not be lost without the user choosing so (DM-046). */
export interface Bewaking {
  /** What the form is, for the question: "Stroom KLM", "Nieuwe eis". */
  wat(): string;
  /** Whether the form holds input that is not saved. */
  gewijzigd(): boolean;
  /** Save the input without leaving the form; false if it did not succeed. */
  bewaar(): Promise<boolean>;
  /** The user chose not to save: remove the draft too (DM-064). */
  weggooien(): void;
  /** Save before the other guards, e.g. a new party that the form then refers to (DM-049). */
  eerst?: boolean;
}

const SLEUTEL = Symbol('datamodeller');

export const zetOmgeving = (o: Omgeving): Omgeving => setContext(SLEUTEL, o);
export const omgeving = (): Omgeving => getContext<Omgeving>(SLEUTEL);

/** For `laadBij`: load again after every change and after every test run (DM-048). */
export const naWijzigingOfTestRun =
  (o: Omgeving) =>
  (luisteraar: () => void): (() => void) => {
    const a = o.diensten.opWijziging(luisteraar);
    const b = o.opTestRun(luisteraar);
    return () => {
      a();
      b();
    };
  };

/** The screen on which a part is edited. */
export const SCHERM_VAN: Record<Onderdeel, Scherm> = {
  afspraak: 'afspraak',
  stroom: 'stromen',
  gegevensverzameling: 'gegevens',
  attribuut: 'gegevens',
  eis: 'eisen',
  afleidingsregel: 'afleidingsregels',
  testgeval: 'testgevallen',
  testgegevens: 'testgevallen',
  export: 'exporteren',
};

export function naarPlek(p: Plek): Navigatie {
  const n: Navigatie = { scherm: SCHERM_VAN[p.soort] };
  if (p.soort !== 'afspraak' && p.soort !== 'export') {
    n.soort = p.soort;
    n.id = p.id;
  }
  if (p.veld) n.veld = p.veld;
  return n;
}

/** Text of an error for the message bar. */
export const foutTekst = (e: unknown): string => (e instanceof Error ? e.message : String(e));
