// The services layer (PSA 5, docs/API.md): the only entry point for the presentation layer.
// DM-022 delivered the read side; DM-023 the change side: making, changing and removing,
// `bekijk*`, the metashapes and the messages, `controleer` and `afhankelijkheden`.
// DM-008 added the test runner; DM-009 local storage (opslag.ts, momentopname.ts) and the
// files from and to disk (schijf.ts): every change is kept locally before its promise
// resolves. DM-041 added the export (export.ts: exportStatus, exporteer). DM-035 added the
// choice lists (grootheden, eenheden, waardelijsten, dimensies) from the app configuration;
// the NORA dimensions there are the full framework with NORA's IRIs (DM-025, ADR 0013).
import { FUNCTIENAMEN } from '../kern/formule';
import { alsSoortControle, type CatalogusSoort, leesCatalogus } from './catalogus';
import { blokkadeTekst, exportBlokkades, exportStatus, testBlokkades, versieBlokkade } from './export';
import { dienstFout } from './fout';
import { genereerPakket } from './genereren';
import * as kl from './keuzelijsten';
import { controleerFormule } from './formules';
import { bepaalMeldingen, eigenMeldingen, parameterMeldingen, telTekst } from './meldingen';
import { momentopname } from './momentopname';
import { type Opslag, standaardOpslag } from './opslag';
import { bewaarOpSchijf, leesBestanden } from './schijf';
import { getypt, slug, zet } from './schrijven';
import { DataFactory } from 'n3';
import { lokaleNaam, Specificatie } from './specificatie';
import { samenvattingAfhankelijkheden, waaromBerekend } from './teksten';
import { t } from './termen';
import { draaiTestgevallen } from './testen';
import { zinTestgeval } from './teruglezen';
import { eenheidSymbool } from './zinnen';
import type {
  Afgeleid,
  Afhankelijkheid,
  Aanvulling,
  DatatypeKeuze,
  Diensten,
  Id,
  Keuze,
  Melding,
  Opgeslagen,
  TestFormulier,
  TestgevalGroep,
  TestgevalRegel,
  TestRun,
  TestVeld,
  Verwijzing,
  Wijziging,
} from './typen';
import * as w from './wijzigen';

export type * from './typen';
export { isDienstFout } from './fout';
export { geldigeVersie } from './export';
export { geheugenOpslag, indexedDbOpslag, type Opslag } from './opslag';

/** The read functions of DM-022. */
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

/** All of `Diensten` (API 3.11). */
export type Dienstenlaag = Diensten;

const ALLE: Wijziging['onderdelen'] = ['afspraak', 'stroom', 'gegevensverzameling', 'attribuut', 'eis', 'afleidingsregel', 'testgeval', 'testgegevens', 'export'];

/** For tests only: the specification behind a services object. */
const intern = new WeakMap<object, () => Specificatie | null>();
export const specificatieVan = (d: object): Specificatie | null => intern.get(d)?.() ?? null;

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

export interface DienstenOpties {
  /** Where specifications are kept; default IndexedDB (memory where the browser has none). */
  opslag?: Opslag;
  /** The clock, for `laatstGeopend`. */
  nu?: () => Date;
}

export function maakDiensten(opties: DienstenOpties = {}): Dienstenlaag {
  const catalogus = leesCatalogus();
  const opslag = opties.opslag ?? standaardOpslag();
  const nu = opties.nu ?? (() => new Date());
  let spec: Specificatie | null = null;
  /** Id of the open specification in local storage. */
  let opslagId: string | null = null;
  let blijvendGevraagd = false;
  let versie = 0;
  const luisteraars = new Set<(w: Wijziging) => void>();
  let laatsteRun: TestRun | null = null;

  const huidig = (): Specificatie => {
    if (!spec) throw dienstFout('geen-specificatie', 'Er is geen specificatie geopend.');
    return spec;
  };
  const metStand = (run: TestRun | null): TestRun | null =>
    run && { ...run, verouderd: run.versie !== versie, uitkomsten: run.uitkomsten.map((u) => ({ ...u, verschil: [...u.verschil] })) };
  const uitkomstVan = (id: string) => laatsteRun?.uitkomsten.find((u) => u.testgeval.id === id) ?? null;
  const metUitkomst = (r: TestgevalRegel): TestgevalRegel => {
    const u = uitkomstVan(r.testgeval.id);
    return u ? { ...r, uitkomst: u.uitkomst, verouderd: laatsteRun?.versie !== versie } : r;
  };
  const metUitkomsten = (groepen: TestgevalGroep[]): TestgevalGroep[] => groepen.map((g) => ({ ...g, testgevallen: g.testgevallen.map(metUitkomst) }));
  // DM-048: every part that lists its test cases shows the outcome of the last run, as the list does.
  const metRegels = <T extends { testgevallen: TestgevalRegel[] }>(x: T): T => ({ ...x, testgevallen: x.testgevallen.map(metUitkomst) });
  // Every function is asynchronous (API 1 point 4), also when the work is not.
  const lees =
    <A extends unknown[], R>(f: (s: Specificatie, ...a: A) => R) =>
    async (...a: A): Promise<R> =>
      f(huidig(), ...a);

  // Changes run one after the other (API 1 point 4).
  let rij: Promise<unknown> = Promise.resolve();
  const naElkaar = <R>(f: () => Promise<R>): Promise<R> => {
    const p = rij.then(f, f);
    rij = p.catch(() => undefined);
    return p;
  };
  const meld = (onderdelen: Wijziging['onderdelen'], ids: Id[]) => {
    versie += 1;
    const wijziging: Wijziging = { versie, onderdelen: [...new Set(onderdelen)], ids: [...new Set(ids)] };
    for (const l of luisteraars) l(wijziging);
  };

  /**
   * Keep a specification locally (API 1 point 9): after opening and after every change,
   * before its promise resolves (API 1 point 4).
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
    laatsteRun = null;
    meld(ALLE, []);
  };
  const nieuwId = () => `urn:uuid:${crypto.randomUUID()}`;

  /**
   * A change works on a copy, which replaces the specification only when it succeeded; so a
   * DienstFout leaves the specification as it was. Then the messages, the listeners (before
   * the promise resolves, API 1 point 8) and `Opgeslagen`.
   */
  const wijzig = <A extends unknown[]>(f: (s: Specificatie, ...a: A) => w.Gewijzigd | Promise<w.Gewijzigd>) =>
    (...a: A): Promise<Opgeslagen> =>
      naElkaar(async () => {
        const oud = huidig();
        const k = oud.kopie();
        const g = await f(k, ...a);
        w.rondAf(k);
        k.meldingen = await bepaalMeldingen(k);
        await bewaar(k);
        spec = k;
        meld(g.onderdelen, g.ids);
        return opgeslagen(oud.meldingen, k.meldingen, g);
      });

  // `bekijk*` (API 1 point 10): on a copy, no listeners, no SHACL (bekijkEis: only the small
  // parameter metashapes of DM-047); the newest call wins.
  const vragen = new Map<string, number>();
  const bekijk = async <R>(sleutel: string, f: (k: Specificatie) => R | Promise<R>): Promise<R> => {
    const n = (vragen.get(sleutel) ?? 0) + 1;
    vragen.set(sleutel, n);
    await Promise.resolve();
    if (vragen.get(sleutel) !== n) throw dienstFout('vervangen', 'Er is een nieuwere vraag voor dit formulier.');
    const r = await f(huidig().kopie());
    if (vragen.get(sleutel) !== n) throw dienstFout('vervangen', 'Er is een nieuwere vraag voor dit formulier.');
    return r;
  };
  /** Apply a change to a copy and return the messages about the form itself. */
  const opKopie = (k: Specificatie, g: w.Gewijzigd): Melding[] => {
    w.rondAf(k);
    return eigenMeldingen(k, new Set([g.id]));
  };

  const diensten: Dienstenlaag = {
    // 3.1 ------------------------------------------------------------------------------------
    async nieuweSpecificatie(invoer) {
      return naElkaar(async () => {
        const ns = invoer.namespace ?? `https://example.org/${slug(invoer.naam)}#`;
        const nieuw = Specificatie.leeg(ns, catalogus);
        w.vulNieuw(nieuw, invoer.naam);
        nieuw.meldingen = await bepaalMeldingen(nieuw);
        const id = nieuwId();
        await bewaar(nieuw, id);
        wordtOpen(nieuw, id);
        return nieuw.kop();
      });
    },
    async openPakket(pakket, werkbestand) {
      return naElkaar(async () => {
        const nieuw = new Specificatie(pakket, werkbestand, catalogus);
        nieuw.meldingen = await bepaalMeldingen(nieuw);
        // Every opened package is a new local specification: reopening an export must not
        // overwrite local work on the same package.
        const id = nieuwId();
        await bewaar(nieuw, id);
        wordtOpen(nieuw, id);
        return {
          kop: nieuw.kop(),
          zonderWerkbestand: nieuw.zonderWerkbestand,
          meldingen: nieuw.meldingen,
          samenvatting: `Specificatie geopend; ${telTekst(nieuw.telling())}.`,
        };
      });
    },
    async recenteSpecificaties() {
      try {
        return await opslag.lijst();
      } catch (e) {
        throw dienstFout('opslag', `De lokaal bewaarde specificaties zijn niet te lezen: ${e instanceof Error ? e.message : String(e)}`);
      }
    },
    async openRecent(id) {
      return naElkaar(async () => {
        let record;
        try {
          record = await opslag.lees(id);
        } catch (e) {
          throw dienstFout('opslag', `De specificatie is niet te lezen: ${e instanceof Error ? e.message : String(e)}`);
        }
        if (!record) throw dienstFout('onbekend-id', 'Deze specificatie is niet (meer) lokaal bewaard.');
        const nieuw = new Specificatie(record.pakket, record.werkbestand, catalogus);
        nieuw.meldingen = await bepaalMeldingen(nieuw);
        await bewaar(nieuw, id);
        wordtOpen(nieuw, id);
        return nieuw.kop();
      });
    },
    leesBestanden: (bestanden) => leesBestanden(bestanden),
    async bewaarExport(uitkomst) {
      await bewaarOpSchijf(uitkomst, huidig().kop().naam);
    },
    kop: lees((s) => s.kop()),
    overzicht: lees((s) => ({ ...s.overzicht(), samenvatting: `${telTekst(s.telling())}.` })),
    opWijziging(luisteraar) {
      luisteraars.add(luisteraar);
      return () => void luisteraars.delete(luisteraar);
    },

    // 3.2 ------------------------------------------------------------------------------------
    leesAfspraak: lees((s) => s.leesAfspraak()),
    bekijkAfspraak: (invoer) =>
      bekijk('afspraak', (k) => {
        const meldingen = opKopie(k, w.wijzigAfspraak(k, invoer));
        return { zin: k.leesAfspraak().zin, meldingen };
      }),
    wijzigAfspraak: wijzig(w.wijzigAfspraak),
    partijen: lees((s) => s.partijen()),
    maakPartij: wijzig((s, invoer: { naam: string }) => w.maakPartij(s, invoer.naam)),
    zetOutput: wijzig(w.zetOutput),

    // 3.3 ------------------------------------------------------------------------------------
    lijstStromen: lees((s) => s.lijstStromen()),
    leesStroom: lees((s, id: string) => s.leesStroom(id)),
    bekijkStroom: (invoer, id) =>
      bekijk(`stroom ${id ?? ''}`, (k) => {
        const g = id ? w.wijzigStroom(k, id, invoer) : w.maakStroom(k, invoer);
        const meldingen = opKopie(k, g);
        return { zin: k.leesStroom(g.id).zin, meldingen };
      }),
    maakStroom: wijzig(w.maakStroom),
    wijzigStroom: wijzig(w.wijzigStroom),
    verwijderStroom: wijzig(w.verwijderStroom),
    tabelStromenEnAttributen: lees((s) => s.tabelStromenEnAttributen()),

    // 3.4 ------------------------------------------------------------------------------------
    boomGegevens: lees((s) => s.boomGegevens()),
    leesGegevensverzameling: lees((s, id: string) => s.leesGegevensverzameling(id)),
    bekijkGegevensverzameling: (invoer, id) =>
      bekijk(`gegevensverzameling ${id ?? ''}`, (k) => {
        const g = id ? w.wijzigGegevensverzameling(k, id, invoer) : w.maakGegevensverzameling(k, invoer);
        const meldingen = opKopie(k, g);
        return { zin: k.leesGegevensverzameling(g.id).zin, meldingen };
      }),
    maakGegevensverzameling: wijzig(w.maakGegevensverzameling),
    wijzigGegevensverzameling: wijzig(w.wijzigGegevensverzameling),
    verwijderGegevensverzameling: wijzig(w.verwijderGegevensverzameling),
    datatypen: async () => DATATYPEN.map((d) => ({ ...d })),
    grootheden: async () => kl.grootheden(),
    eenheden: async (filter) => kl.eenheden(filter?.grootheid),
    async waardelijsten() {
      // The lists of the app, plus a list an opened package refers to that the app does not know.
      const lijsten = kl.keuzelijsten().waardelijsten.map(({ id, naam, uitleg }): Keuze => (uitleg ? { id, naam, uitleg } : { id, naam }));
      const store = spec?.spec;
      for (const bron of store?.getObjects(null, t('dct', 'source'), null) ?? []) {
        if (!store || bron.termType !== 'NamedNode' || lijsten.some((l) => l.id === bron.value)) continue;
        const isLijst = store.getSubjects(t('dct', 'source'), bron, null).some((d) => store.getQuads(d, t('sh', 'in'), null, null).length > 0);
        if (isLijst) lijsten.push({ id: bron.value, naam: store.getObjects(bron, t('skos', 'prefLabel'), null)[0]?.value || lokaleNaam(bron.value) || bron.value });
      }
      return lijsten;
    },
    attributen: lees((s, filter: { metInput?: boolean }) => s.lijstAttributen(filter.metInput)),
    leesAttribuut: lees((s, id: string) => metRegels(s.leesAttribuut(id))),
    bekijkAttribuut: (invoer, id) =>
      bekijk(`attribuut ${id ?? ''}`, (k) => {
        const variabelenaam = id ? lokaleNaam(id) : w.variabelenaamVoor(k, invoer.naam);
        const g = id ? w.wijzigAttribuut(k, id, invoer) : w.maakAttribuut(k, invoer);
        const meldingen = opKopie(k, g);
        return { zin: k.leesAttribuut(g.id).zin, meldingen, variabelenaam };
      }),
    maakAttribuut: wijzig(w.maakAttribuut),
    wijzigAttribuut: wijzig(w.wijzigAttribuut),
    bekijkVariabelenaam: (id, naam) =>
      bekijk(`variabelenaam ${id}`, (k) => {
        if (!k.attributen.has(id)) throw dienstFout('onbekend-id', 'Onbekend attribuut.');
        const fout = w.variabelenaamFout(k, id, naam);
        return { geldig: fout === null, meldingen: fout ? [naamMelding(k, id, fout)] : [] };
      }),
    async wijzigVariabelenaam(id, naam) {
      const s = huidig();
      if (!s.attributen.has(id)) throw dienstFout('onbekend-id', 'Onbekend attribuut.');
      const fout = w.variabelenaamFout(s, id, naam);
      if (fout) return { id, meldingen: [naamMelding(s, id, fout)], opgelost: [], samenvatting: 'Niet opgeslagen: de variabelenaam kan niet.', aangepast: [] };
      let aangepast: string[] = [];
      const uit = await wijzig((k: Specificatie) => {
        const g = w.wijzigVariabelenaam(k, id, naam);
        aangepast = g.aangepast;
        return g;
      })();
      return { ...uit, aangepast: aangepast.map((x) => huidig().verwijzing(x)) };
    },
    verwijderAttribuut: wijzig(w.verwijderAttribuut),
    verwijzingenNaar: lees((s, id: string) => s.verwijzingenNaar(id)),

    // 3.5 ------------------------------------------------------------------------------------
    dimensies: async () => kl.dimensies(),
    async soortenControle(getoetstAttribuut) {
      const kinds = catalogus.filter((k) => k.stroomtypen.length > 0);
      return (getoetstAttribuut ? kinds.filter((k) => past(huidig(), getoetstAttribuut, k)) : kinds).map(alsSoortControle);
    },
    lijstEisen: lees((s) => s.lijstEisen()),
    leesEis: lees((s, id: string) => metRegels(s.leesEis(id))),
    bekijkEis: (invoer, id) =>
      bekijk(`eis ${id ?? ''}`, async (k) => {
        const g = id ? w.wijzigEis(k, id, invoer) : w.maakEis(k, invoer);
        // DM-047: wrong bounds show at their field while typing, not only after saving.
        const meldingen = [...opKopie(k, g), ...(await parameterMeldingen(k, g.id))];
        const eis = k.leesEis(g.id);
        return { zin: eis.zin, meldingen, afgeleid: eis.afgeleid, ...(eis.voorwaarde ? { voorwaarde: eis.voorwaarde } : {}) };
      }),
    maakEis: wijzig(w.maakEis),
    wijzigEis: wijzig(w.wijzigEis),
    bevestigZin: wijzig(w.bevestigZin),
    verwijderEis: wijzig(w.verwijderEis),

    // 3.6 ------------------------------------------------------------------------------------
    analyseerFormule: lees((s, tekst: string, soort: 'formule' | 'voorwaarde', context?: { attribuut: string | null }) =>
      controleerFormule(s, tekst, soort, soort === 'formule' ? context?.attribuut : null).analyse,
    ),
    vulAan: lees((s, tekst: string, cursor: number) => vulAan(s, tekst, cursor)),

    // 3.7 ------------------------------------------------------------------------------------
    lijstAfleidingsregels: lees((s) => s.lijstAfleidingsregels()),
    leesAfleidingsregel: lees((s, id: string) => metRegels(s.leesAfleidingsregel(id))),
    bekijkAfleidingsregel: (invoer, id) =>
      bekijk(`afleidingsregel ${id ?? ''}`, (k) => {
        const g = id ? w.wijzigAfleidingsregel(k, id, invoer) : w.maakAfleidingsregel(k, invoer);
        const meldingen = opKopie(k, g);
        const regel = k.leesAfleidingsregel(g.id);
        return { zin: regel.zin, meldingen, formule: regel.formule, afgeleid: regel.afgeleid };
      }),
    maakAfleidingsregel: wijzig(w.maakAfleidingsregel),
    wijzigAfleidingsregel: wijzig(w.wijzigAfleidingsregel),
    verwijderAfleidingsregel: wijzig(w.verwijderAfleidingsregel),

    // 3.8 ------------------------------------------------------------------------------------
    lijstTestgevallen: lees((s) => metUitkomsten(s.lijstTestgevallen())),
    testgegevensFormulier: lees((s, onderwerp: string) => testgegevensFormulier(s, onderwerp)),
    lijstTestgegevens: lees((s) => s.lijstTestgegevens()),
    leesTestgegevens: lees((s, id: string) => s.leesTestgegevens(id)),
    maakTestgegevens: wijzig(w.maakTestgegevens),
    wijzigTestgegevens: wijzig(w.wijzigTestgegevens),
    verwijderTestgegevens: wijzig(w.verwijderTestgegevens),
    leesTestgeval: lees((s, id: string) => {
      const g = s.leesTestgeval(id);
      const u = uitkomstVan(id);
      return u ? { ...g, uitkomst: { ...u, verschil: [...u.verschil] }, verouderd: laatsteRun?.versie !== versie } : g;
    }),
    // No SHACL here (API 1 point 10): only whether subject and test data exist.
    bekijkTestgeval: (invoer, id) =>
      bekijk(`testgeval ${id ?? ''}`, (k) => {
        const meldingen: Melding[] = [];
        const plek = id ? k.verwijzing(id) : { soort: 'testgeval' as const, id: '', naam: invoer.naam };
        if (!k.eisen.has(invoer.onderwerp) && !k.regels.includes(invoer.onderwerp)) {
          meldingen.push(formMelding('testgeval-onderwerp', plek, 'onderwerp', 'Kies de eis of afleidingsregel die dit testgeval test.'));
        }
        if (!k.data.has(iriPad(invoer.testgegevens))) {
          meldingen.push(formMelding('testgeval-testgegevens', plek, 'testgegevens', 'Kies de testgegevens.'));
        }
        return { zin: zinTestgeval(k, invoer), meldingen };
      }),
    maakTestgeval: wijzig(w.maakTestgeval),
    wijzigTestgeval: wijzig(w.wijzigTestgeval),
    verwijderTestgeval: wijzig(w.verwijderTestgeval),
    async draaiTestgevallen(keuze) {
      // Runs on the state at its start (API 1 point 4).
      const s = huidig();
      const run = await draaiTestgevallen(s, versie, keuze);
      if (spec === s) laatsteRun = run;
      return metStand(run) ?? run;
    },
    laatsteTestRun: async () => metStand(laatsteRun),

    // 3.9 ------------------------------------------------------------------------------------
    controleer: lees((s) => {
      const telling = s.telling();
      const exportGeblokkeerd = s.meldingen.some((m) => m.blokkeertExport);
      return {
        samenvatting: `${telTekst(telling).replace(/^g/, 'G')}; ${exportGeblokkeerd ? 'de export is geblokkeerd' : 'de export kan'}.`,
        meldingen: s.meldingen,
        telling,
        exportGeblokkeerd,
      };
    }),
    afhankelijkheden: lees((s) => afhankelijkheden(s)),
    samenvattingAfhankelijkheden: lees((s) => samenvattingAfhankelijkheden(afhankelijkheden(s))),

    // 3.10 -----------------------------------------------------------------------------------
    exportStatus: lees((s) => exportStatus(s)),
    exporteer(gekozen) {
      // In the queue of changes: the export works on the state at its start (API 1 point 4),
      // and afterwards keeps the version in the specification like any change.
      return naElkaar(async () => {
        const s = huidig();
        const versieNu = versie;
        const nummer = gekozen.trim();
        const fout = versieBlokkade(s, nummer);
        if (fout) return { ok: false as const, blokkades: [fout], testRun: null, samenvatting: blokkadeTekst([fout]) };
        const datum = nu().toISOString().slice(0, 10);
        const g = genereerPakket(s, { versie: nummer, datum });
        const blokkades = exportBlokkades(s, g);
        // All test cases run before an export (PSA 8.8); without a package they cannot.
        if (!g.ok) return { ok: false as const, blokkades, testRun: null, samenvatting: blokkadeTekst(blokkades) };
        const run = await draaiTestgevallen(s, versieNu, {}, g);
        laatsteRun = run;
        blokkades.push(...testBlokkades(s, run));
        if (blokkades.length > 0) {
          return { ok: false as const, blokkades, testRun: metStand(run) ?? run, samenvatting: blokkadeTekst(blokkades) };
        }
        // The exported version and date become those of the specification (vorigeVersie).
        const k = s.kopie();
        const pakket = k.pakket?.value;
        if (pakket) {
          zet(k.spec, pakket, t('dcat', 'version'), DataFactory.literal(nummer));
          zet(k.spec, pakket, t('dct', 'issued'), getypt(datum, 'date'));
        }
        w.rondAf(k);
        k.meldingen = await bepaalMeldingen(k);
        await bewaar(k);
        spec = k;
        meld(['export', 'afspraak'], pakket ? [pakket] : []);
        // Only the version changed, which no test case checks: the run still holds.
        laatsteRun = { ...run, versie };
        return {
          ok: true as const,
          export: { versie: nummer, pakket: g.pakket, werkbestand: g.werkbestand },
          testRun: metStand(laatsteRun) ?? run,
          samenvatting: `Versie ${nummer} geëxporteerd; ${run.samenvatting.charAt(0).toLowerCase()}${run.samenvatting.slice(1).replace(/\.$/, '')}.`,
        };
      });
    },
  };
  intern.set(diensten, () => spec);
  return diensten;
}

const iriPad = (id: string): string => (id.startsWith('file:///pakket/') ? decodeURI(id.slice('file:///pakket/'.length)) : '');

function formMelding(sleutel: string, plek: Verwijzing, veld: string, tekst: string): Melding {
  return { sleutel, oordeel: 'Blokkade', tekst, tekstBijVeld: tekst, plek: { ...plek, veld }, blokkeertExport: true };
}

const naamMelding = (s: Specificatie, id: Id, tekst: string): Melding =>
  formMelding(`variabelenaam-${slug(lokaleNaam(id))}`, s.verwijzing(id), 'variabelenaam', tekst);

/** `Opgeslagen` from the messages before and after a change (API 2). */
function opgeslagen(voor: Melding[], na: Melding[], g: w.Gewijzigd): Opgeslagen {
  const oud = new Set(voor.map((m) => m.sleutel));
  const ids = new Set([g.id, ...g.ids]);
  const nieuw = na.filter((m) => !oud.has(m.sleutel));
  const nu = new Set(na.map((m) => m.sleutel));
  const opgelost = [...oud].filter((k) => !nu.has(k));
  const delen = ['Opgeslagen'];
  if (nieuw.length) delen.push(`${nieuw.length} ${nieuw.length === 1 ? 'nieuwe melding' : 'nieuwe meldingen'}`);
  if (opgelost.length) delen.push(`${opgelost.length} ${opgelost.length === 1 ? 'melding' : 'meldingen'} opgelost`);
  return {
    id: g.id,
    meldingen: na.filter((m) => ids.has(m.plek.id) || !oud.has(m.sleutel)),
    opgelost,
    samenvatting: delen.join('; '),
  };
}

/** Completion of variable names and functions at the cursor (API 3.6). */
function vulAan(s: Specificatie, tekst: string, cursor: number): Aanvulling[] {
  let vanaf = cursor;
  while (vanaf > 0 && /[a-z0-9_]/.test(tekst.charAt(vanaf - 1))) vanaf--;
  let tot = cursor;
  while (tot < tekst.length && /[a-z0-9_]/.test(tekst.charAt(tot))) tot++;
  const begin = tekst.slice(vanaf, cursor);
  const uit: Aanvulling[] = [];
  for (const a of s.attributenInVolgorde()) {
    const v = lokaleNaam(a);
    if (v.startsWith(begin)) uit.push({ invoegen: v, naam: s.naam(a), uitleg: s.tekst(a, { termType: 'NamedNode', value: 'http://www.w3.org/2004/02/skos/core#definition' } as never), vanaf, tot });
  }
  for (const f of FUNCTIENAMEN) {
    if (f.startsWith(begin)) uit.push({ invoegen: `${f}(`, naam: f, uitleg: f === 'log' ? 'Logaritme met grondtal 10, of log(x; grondtal).' : `De functie ${f}.`, vanaf, tot });
  }
  if ('pi'.startsWith(begin)) uit.push({ invoegen: 'pi', naam: 'pi', uitleg: 'Het getal pi.', vanaf, tot });
  return uit;
}

/**
 * Whether a kind of check fits the tested attribute (ADR 0004, dm:stroomtype). A kind runs
 * on the stream named by its stream types. Most test an attribute of that stream itself
 * (Bericht kinds, Externe beoordeling). A kind that reads an attribute of an external stream
 * (a parameter for an attribute, such as the requested yes/no of a Referentiecontrole) tests
 * a value from the message against that stream: it fits an attribute that comes in through a
 * message, when the specification has such an external stream (DM-055).
 */
function past(s: Specificatie, attribuut: Id, k: CatalogusSoort): boolean {
  const kanalen = new Set(s.attributen.get(attribuut)?.input.map((x) => x.kanaal ?? 'Bericht') ?? []);
  const leestExtern = !k.stroomtypen.includes('Bericht') && k.parameters.some((p) => p.soort === 'attribuut');
  if (!leestExtern) return k.stroomtypen.some((st) => kanalen.has(st));
  return kanalen.has('Bericht') && s.stromen.some((x) => x.kanaal !== null && k.stroomtypen.includes(x.kanaal));
}

/** The form per node for test data (API 3.8, PSA 8.6). */
function testgegevensFormulier(s: Specificatie, onderwerp: Id): TestFormulier {
  const attribuut = s.eisen.get(onderwerp)?.pad ?? s.analyse.berekent.get(onderwerp)?.[0];
  if (!s.eisen.has(onderwerp) && !s.regels.includes(onderwerp)) throw dienstFout('onbekend-id', 'Onbekende eis of afleidingsregel.');
  const start = attribuut ? (s.attributen.get(attribuut)?.gegevensverzameling ?? '') : (s.gegevensverzamelingen[0] ?? '');
  const perGegevensverzameling = s.gegevensverzamelingenInVolgorde().map((g) => ({
    gegevensverzameling: s.verwijzing(g),
    velden: s
      .vasteVolgorde([...s.attributen.values()].filter((a) => a.gegevensverzameling === g).map((a) => a.iri))
      .map((iri) => s.attributen.get(iri))
      .filter((a) => a !== undefined)
      .map((a): TestVeld => {
        const invoer = s.attribuutInvoer(a.iri);
        const veld: TestVeld = {
          attribuut: s.verwijzing(a.iri),
          soort: invoer.datatype === 'verwijzing' ? 'knoop' : invoer.datatype,
          verplicht: invoer.verplicht,
          meerdereWaarden: invoer.meerdereWaarden,
          wordtBerekend: a.input.length === 0 && s.regelsVoor(a.iri).length > 0,
          alsofOpgevraagdBij: (() => {
            const extern = a.input.find((x) => x.kanaal !== null && x.kanaal !== 'Bericht');
            return extern && !a.input.some((x) => x.kanaal === 'Bericht') ? s.verwijzing(extern.iri) : null;
          })(),
        };
        if (invoer.eenheid) veld.eenheid = eenheidSymbool(invoer.eenheid);
        if (invoer.verwijstNaar) veld.kindGegevensverzameling = invoer.verwijstNaar;
        return veld;
      }),
  }));
  const eisen = [...s.eisen.keys(), ...[...s.attributen.values()].filter((a) => a.definitie).map((a) => a.iri)];
  return { startGegevensverzameling: start, perGegevensverzameling, eisen: eisen.map((e) => s.verwijzing(e)) };
}

/**
 * The dependencies tab (API 3.9, F6). Besides the facts in standard terms (`sh:condition`,
 * `dct:requires`), a requirement or rule supports on the rules that compute an attribute it
 * tests or reads, because those rules run first (PSA 4.7, `sh:order`); what supports on an
 * entry is the inverse, so the list and its summary agree.
 */
function afhankelijkheden(s: Specificatie): Afhankelijkheid[] {
  const steuntOp = new Map<string, Verwijzing[]>();
  const waarom = new Map<string, string>();
  const voeg = (x: string, a: Afgeleid<Verwijzing[]>, gelezen: string[]) => {
    const regels = [...new Set(gelezen.flatMap((g) => s.regelsVoor(g)))].filter((r) => r !== x && !a.waarde.some((v) => v.id === r));
    steuntOp.set(x, [...a.waarde, ...regels.map((r) => s.verwijzing(r))]);
    waarom.set(x, regels.length ? `${a.waarom} ${waaromBerekend(regels.map((r) => s.verwijzing(r).naam))}` : a.waarom);
  };
  for (const e of s.eisen.keys()) {
    const pad = s.eisen.get(e)?.pad;
    voeg(e, s.leesEis(e).afgeleid.voorliggendeEisen, [...(pad ? [pad] : []), ...s.gebruikteAttributen(e)]);
  }
  for (const r of s.regels) voeg(r, s.leesAfleidingsregel(r).afgeleid.voorwaarden, s.analyse.leest.get(r) ?? []);
  return [...steuntOp.keys()].map((x) => ({
    regel: s.verwijzing(x),
    steuntOp: { waarde: steuntOp.get(x) ?? [], waarom: waarom.get(x) ?? '' },
    steunenErop: [...steuntOp].filter(([, v]) => v.some((y) => y.id === x)).map(([k]) => s.verwijzing(k)),
    meldingen: s.meldingenVan(x).filter((m) => m.sleutel.startsWith('kringloop')),
  }));
}
