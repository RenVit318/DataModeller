// Local storage of specifications (DM-009, PSA 6: IndexedDB with navigator.storage.persist()).
// One record per specification: its name, when it was last opened, and the copy from
// momentopname.ts. The services save after opening and after every change (API 1 point 9).
import type { Momentopname } from './momentopname';

export interface OpgeslagenSpecificatie extends Momentopname {
  id: string;
  naam: string;
  /** ISO 8601 date-time. */
  laatstGeopend: string;
}

export interface Opslag {
  bewaar(record: OpgeslagenSpecificatie): Promise<void>;
  lees(id: string): Promise<OpgeslagenSpecificatie | null>;
  /** All records without their files, most recently opened first. */
  lijst(): Promise<Pick<OpgeslagenSpecificatie, 'id' | 'naam' | 'laatstGeopend'>[]>;
  /** Ask the browser not to clear the storage (PSA risk "Browseropslag wordt gewist"). */
  vraagBlijvend(): Promise<boolean>;
}

const nieuwsteEerst = (a: { laatstGeopend: string }, b: { laatstGeopend: string }) =>
  b.laatstGeopend.localeCompare(a.laatstGeopend);

const kort = ({ id, naam, laatstGeopend }: OpgeslagenSpecificatie) => ({ id, naam, laatstGeopend });

/** Kept in memory only: for tests, and where the browser has no IndexedDB. */
export function geheugenOpslag(): Opslag {
  const records = new Map<string, string>();
  return {
    async bewaar(r) {
      records.set(r.id, JSON.stringify(r));
    },
    async lees(id) {
      const r = records.get(id);
      return r === undefined ? null : (JSON.parse(r) as OpgeslagenSpecificatie);
    },
    async lijst() {
      return [...records.values()].map((r) => kort(JSON.parse(r) as OpgeslagenSpecificatie)).sort(nieuwsteEerst);
    },
    async vraagBlijvend() {
      return false;
    },
  };
}

const DATABASE = 'datamodeller';
const TABEL = 'specificaties';

const alsBelofte = <T>(verzoek: IDBRequest<T>): Promise<T> =>
  new Promise((klaar, mis) => {
    verzoek.onsuccess = () => klaar(verzoek.result);
    verzoek.onerror = () => mis(verzoek.error ?? new Error('IndexedDB-verzoek mislukt'));
  });

/** IndexedDB in the browser. The database opens on first use. */
export function indexedDbOpslag(idb: IDBFactory = indexedDB, naam = DATABASE): Opslag {
  let db: Promise<IDBDatabase> | null = null;
  const open = (): Promise<IDBDatabase> => {
    db ??= new Promise((klaar, mis) => {
      const verzoek = idb.open(naam, 1);
      verzoek.onupgradeneeded = () => {
        verzoek.result.createObjectStore(TABEL, { keyPath: 'id' });
      };
      verzoek.onsuccess = () => klaar(verzoek.result);
      verzoek.onerror = () => mis(verzoek.error ?? new Error('IndexedDB opent niet'));
      verzoek.onblocked = () => mis(new Error('IndexedDB is geblokkeerd door een ander tabblad'));
    });
    return db;
  };
  const tabel = async (modus: IDBTransactionMode) => (await open()).transaction(TABEL, modus).objectStore(TABEL);

  return {
    async bewaar(r) {
      const t = await tabel('readwrite');
      // The change counts as saved only once the transaction is committed (API 1 point 4).
      const vastgelegd = new Promise<void>((klaar, mis) => {
        t.transaction.oncomplete = () => klaar();
        t.transaction.onerror = () => mis(t.transaction.error ?? new Error('Opslaan mislukt'));
        t.transaction.onabort = () => mis(t.transaction.error ?? new Error('Opslaan afgebroken'));
      });
      t.put(r);
      await vastgelegd;
    },
    async lees(id) {
      const r = await alsBelofte((await tabel('readonly')).get(id));
      return (r as OpgeslagenSpecificatie | undefined) ?? null;
    },
    async lijst() {
      const alle = (await alsBelofte((await tabel('readonly')).getAll())) as OpgeslagenSpecificatie[];
      return alle.map(kort).sort(nieuwsteEerst);
    },
    async vraagBlijvend() {
      const storage = typeof navigator === 'undefined' ? undefined : navigator.storage;
      if (!storage?.persist) return false;
      try {
        return (await storage.persisted?.()) || (await storage.persist());
      } catch {
        return false;
      }
    },
  };
}

/** IndexedDB where the browser has it, memory otherwise. */
export const standaardOpslag = (): Opslag => (typeof indexedDB === 'undefined' ? geheugenOpslag() : indexedDbOpslag());
