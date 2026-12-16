// The services layer (PSA 5, docs/API.md): the only entry point for the presentation layer.
// DM-022 delivers the read side: opening a package and the functions that read it.
// The change functions, `bekijk*`, the metashapes and the messages follow in the next
// package; export (DM-006) in its own. DM-008 adds the test runner. DM-009 adds local
// storage (opslag.ts, momentopname.ts) and the files from and to disk (schijf.ts).
import { alsSoortControle, leesCatalogus } from './catalogus';
import { dienstFout } from './fout';
import { momentopname } from './momentopname';
import { type Opslag, standaardOpslag } from './opslag';
import { bewaarOpSchijf, leesBestanden } from './schijf';
import { Specificatie } from './specificatie';
import { draaiTestgevallen } from './testen';
import type { DatatypeKeuze, Diensten, TestgevalGroep, TestRun, Wijziging } from './typen';

export type * from './typen';
export { isDienstFout } from './fout';
export { geheugenOpslag, indexedDbOpslag, type Opslag } from './opslag';

/** The functions of `Diensten` this package delivers. */
export type Leesdiensten = Pick<
  Diensten,
  | 'openPakket'
  | 'kop'
  | 'overzicht'
  | 'opWijziging'
  | 'leesAfspraak'
  | 'partijen'
  | 'lijstStromen'
  | 'leesStroom'
  | 'tabelStromenEnAttributen'
  | 'boomGegevens'
  | 'leesGegevensverzameling'
  | 'datatypen'
  | 'attributen'
  | 'leesAttribuut'
  | 'verwijzingenNaar'
  | 'soortenControle'
  | 'lijstEisen'
  | 'leesEis'
  | 'lijstAfleidingsregels'
  | 'leesAfleidingsregel'
  | 'lijstTestgevallen'
  | 'lijstTestgegevens'
  | 'leesTestgegevens'
  | 'leesTestgeval'
  | 'draaiTestgevallen'
  | 'laatsteTestRun'
  | 'recenteSpecificaties'
  | 'openRecent'
  | 'leesBestanden'
  | 'bewaarExport'
>;

export interface DienstenOpties {
  /** Where specifications are kept; default IndexedDB (memory where the browser has none). */
  opslag?: Opslag;
  /** The clock, for `laatstGeopend`. */
  nu?: () => Date;
}

/** The datatypes of PSA 4.1, with the names of its first column. */
export const DATATYPEN: DatatypeKeuze[] = [
  { code: 'janee', naam: 'Ja/nee', uitleg: 'Ja of nee.' },
  { code: 'geheelGetal', naam: 'Geheel getal', uitleg: 'Een getal zonder decimalen, zoals 25.' },
  { code: 'decimaal', naam: 'Decimaal getal (exact)', uitleg: 'Een getal met decimalen, zoals 12,5.' },
  { code: 'hoeveelheid', naam: 'Hoeveelheid', uitleg: 'Een getal met een grootheid en eenheid, zoals een gewicht in kg.' },
  { code: 'bedrag', naam: 'Bedrag', uitleg: 'Een geldbedrag in een valuta, zoals euro.' },
  { code: 'tekst', naam: 'Tekst', uitleg: 'Letters en cijfers; ook een enkel teken.' },
  { code: 'datum', naam: 'Datum', uitleg: 'Een dag, zoals 16-12-2026.' },
  { code: 'datumTijd', naam: 'Datum en tijd', uitleg: 'Een dag met een tijdstip.' },
  { code: 'duur', naam: 'Duur', uitleg: 'Een tijdsduur, zoals 2 uur.' },
  { code: 'webadres', naam: 'Webadres of identificatie', uitleg: 'Een webadres of andere unieke identificatie.' },
  { code: 'waardelijst', naam: 'Waardelijst', uitleg: 'Een begrip uit een vaste lijst.' },
  { code: 'verwijzing', naam: 'Verwijzing naar gegeven', uitleg: 'Een verwijzing naar een gegeven in een andere gegevensverzameling.' },
];

export function maakDiensten(opties: DienstenOpties = {}): Leesdiensten {
  const catalogus = leesCatalogus();
  const opslag = opties.opslag ?? standaardOpslag();
  const nu = opties.nu ?? (() => new Date());
  let spec: Specificatie | null = null;
  /** Id of the open specification in local storage. */
  let opslagId: string | null = null;
  let blijvendGevraagd = false;
  let versie = 0;
  let laatsteRun: TestRun | null = null;
  const luisteraars = new Set<(w: Wijziging) => void>();

  const huidig = (): Specificatie => {
    if (!spec) throw dienstFout('geen-specificatie', 'Er is geen specificatie geopend.');
    return spec;
  };
  // Every function is asynchronous (API 1 point 4), also when the work is not.
  // The last run, marked stale once the specification changed after it (API 3.8).
  const metStand = (run: TestRun | null): TestRun | null =>
    run && { ...run, verouderd: run.versie !== versie, uitkomsten: run.uitkomsten.map((u) => ({ ...u, verschil: [...u.verschil] })) };
  const uitkomstVan = (id: string) => laatsteRun?.uitkomsten.find((u) => u.testgeval.id === id) ?? null;
  const metUitkomsten = (groepen: TestgevalGroep[]): TestgevalGroep[] =>
    groepen.map((g) => ({
      ...g,
      testgevallen: g.testgevallen.map((r) => {
        const u = uitkomstVan(r.testgeval.id);
        return u ? { ...r, uitkomst: u.uitkomst, verouderd: laatsteRun?.versie !== versie } : r;
      }),
    }));
  const lees =
    <A extends unknown[], R>(f: (s: Specificatie, ...a: A) => R) =>
    async (...a: A): Promise<R> =>
      f(huidig(), ...a);

  /**
   * Keep a specification locally (API 1 point 9). Called after opening and, from DM-023 on,
   * after every change, before its promise resolves (API 1 point 4).
   */
  const bewaar = async (s: Specificatie, id: string | null = opslagId): Promise<void> => {
    if (id === null) throw dienstFout('geen-specificatie', 'Er is geen specificatie geopend.');
    try {
      await opslag.bewaar({ id, naam: s.kop().naam, laatstGeopend: nu().toISOString(), ...momentopname(s) });
    } catch (e) {
      throw dienstFout('opslag', `De specificatie is niet lokaal bewaard: ${e instanceof Error ? e.message : String(e)}`);
    }
    if (!blijvendGevraagd) {
      blijvendGevraagd = true;
      // Not awaited: a browser may ask the user, and saving does not depend on the answer.
      void opslag.vraagBlijvend().catch(() => false);
    }
  };
  /** Make a specification the open one and tell the listeners that everything changed. */
  const wordtOpen = (nieuw: Specificatie, id: string): void => {
    spec = nieuw;
    opslagId = id;
    versie += 1;
    laatsteRun = null;
    const w: Wijziging = {
      versie,
      onderdelen: ['afspraak', 'stroom', 'gegevensverzameling', 'attribuut', 'eis', 'afleidingsregel', 'testgeval', 'testgegevens', 'export'],
      ids: [],
    };
    for (const l of luisteraars) l(w);
  };

  return {
    async openPakket(pakket, werkbestand) {
      const nieuw = new Specificatie(pakket, werkbestand, catalogus);
      // Every opened package is a new local specification: reopening an export must not
      // overwrite local work on the same package.
      const id = `urn:uuid:${crypto.randomUUID()}`;
      await bewaar(nieuw, id);
      wordtOpen(nieuw, id);
      return { kop: nieuw.kop(), zonderWerkbestand: nieuw.zonderWerkbestand, meldingen: [], samenvatting: '' };
    },
    async recenteSpecificaties() {
      try {
        return await opslag.lijst();
      } catch (e) {
        throw dienstFout('opslag', `De lokaal bewaarde specificaties zijn niet te lezen: ${e instanceof Error ? e.message : String(e)}`);
      }
    },
    async openRecent(id) {
      let record;
      try {
        record = await opslag.lees(id);
      } catch (e) {
        throw dienstFout('opslag', `De specificatie is niet te lezen: ${e instanceof Error ? e.message : String(e)}`);
      }
      if (!record) throw dienstFout('onbekend-id', 'Deze specificatie is niet (meer) lokaal bewaard.');
      const nieuw = new Specificatie(record.pakket, record.werkbestand, catalogus);
      await bewaar(nieuw, id);
      wordtOpen(nieuw, id);
      return nieuw.kop();
    },
    leesBestanden: (bestanden) => leesBestanden(bestanden),
    async bewaarExport(uitkomst) {
      await bewaarOpSchijf(uitkomst, huidig().kop().naam);
    },
    kop: lees((s) => s.kop()),
    overzicht: lees((s) => s.overzicht()),
    opWijziging(luisteraar) {
      luisteraars.add(luisteraar);
      return () => void luisteraars.delete(luisteraar);
    },
    leesAfspraak: lees((s) => s.leesAfspraak()),
    partijen: lees((s) => s.partijen()),
    lijstStromen: lees((s) => s.lijstStromen()),
    leesStroom: lees((s, id: string) => s.leesStroom(id)),
    tabelStromenEnAttributen: lees((s) => s.tabelStromenEnAttributen()),
    boomGegevens: lees((s) => s.boomGegevens()),
    leesGegevensverzameling: lees((s, id: string) => s.leesGegevensverzameling(id)),
    datatypen: async () => DATATYPEN.map((d) => ({ ...d })),
    attributen: lees((s, filter: { metInput?: boolean }) => s.lijstAttributen(filter.metInput)),
    leesAttribuut: lees((s, id: string) => s.leesAttribuut(id)),
    verwijzingenNaar: lees((s, id: string) => s.verwijzingenNaar(id)),
    async soortenControle(getoetstAttribuut) {
      // The kinds that fit the stream the attribute comes in through (ADR 0004, dm:stroomtype).
      const kanaal = getoetstAttribuut ? huidig().rol(getoetstAttribuut).kanaal : null;
      return catalogus
        .filter((k) => k.stroomtypen.length > 0)
        .filter((k) => !getoetstAttribuut || (kanaal !== null && k.stroomtypen.includes(kanaal)))
        .map(alsSoortControle);
    },
    lijstEisen: lees((s) => s.lijstEisen()),
    leesEis: lees((s, id: string) => s.leesEis(id)),
    lijstAfleidingsregels: lees((s) => s.lijstAfleidingsregels()),
    leesAfleidingsregel: lees((s, id: string) => s.leesAfleidingsregel(id)),
    lijstTestgevallen: lees((s) => metUitkomsten(s.lijstTestgevallen())),
    lijstTestgegevens: lees((s) => s.lijstTestgegevens()),
    leesTestgegevens: lees((s, id: string) => s.leesTestgegevens(id)),
    leesTestgeval: lees((s, id: string) => {
      const g = s.leesTestgeval(id);
      const u = uitkomstVan(id);
      return u ? { ...g, uitkomst: { ...u, verschil: [...u.verschil] }, verouderd: laatsteRun?.versie !== versie } : g;
    }),
    async draaiTestgevallen(keuze) {
      // Runs on the state at its start (API 1 point 4).
      const s = huidig();
      const run = await draaiTestgevallen(s, versie, keuze);
      if (spec === s) laatsteRun = run;
      return metStand(run) ?? run;
    },
    laatsteTestRun: async () => metStand(laatsteRun),
  };
}
