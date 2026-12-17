// Test runner of the services (DM-008, docs/API.md 3.8): `draaiTestgevallen` runs the
// manifest with the core (rules, validation, comparison as tools/conformiteit.py) and
// describes each difference in plain Dutch. It runs on the files of the generator
// (DM-040, PSA B13, B27), not on the files the package was opened from.
import type * as RDF from '@rdfjs/types';
import { draaiManifest, type Resultaat, type TestgevalUitkomst as KernUitkomst } from '../kern/manifest';
import { dienstFout } from './fout';
import type { Generatie } from '../kern/generator';
import { genereerPakket } from './genereren';
import type { Specificatie } from './specificatie';
import { NS } from './termen';
import type { Id, TestgevalUitkomst, TestRun } from './typen';

const MANIFEST = 'tests/manifest.ttl';
const KERN_BASIS = 'file:///';
const BASIS = 'file:///pakket/';

/** The core resolves files against file:///, the services against file:///pakket/. */
const alsId = (kernIri: string): Id => (kernIri.startsWith(KERN_BASIS) ? BASIS + kernIri.slice(KERN_BASIS.length) : kernIri);

const lokaleNaam = (iri: string): string => iri.slice(Math.max(iri.lastIndexOf('#'), iri.lastIndexOf('/')) + 1);

function waardeTekst(w: RDF.Term | null): string | null {
  if (!w) return null;
  if (w.termType !== 'Literal') return lokaleNaam(w.value);
  const dt = w.datatype.value;
  if (dt === NS.xsd + 'decimal' || dt === NS.xsd + 'double' || dt === NS.xsd + 'float') return String(Number(w.value)).replace('.', ',');
  return w.value;
}

/** "een melding van Aantal dieren binnen bereik bij Diertransport 2 (Aantal dieren, waarde 0)" */
function melding(spec: Specificatie, r: Resultaat): string {
  const eis = r.eis ? spec.naam(r.eis) : 'een onbekende eis';
  const details = [r.attribuut ? spec.naam(r.attribuut) : null, waardeTekst(r.waarde) !== null ? `waarde ${waardeTekst(r.waarde)}` : null].filter(
    (x): x is string => x !== null,
  );
  return `een melding van ${eis} bij ${spec.knoopNaam(r.knoop)}${details.length ? ` (${details.join(', ')})` : ''}`;
}

/** One sentence per result that differs (PSA 8.6); empty when the test case passed. */
export function verschil(spec: Specificatie, u: KernUitkomst): string[] {
  if (!u.gekregen || u.geslaagd) return [];
  const gekregen = new Set(u.gekregen.resultaten);
  const verwacht = new Set(u.verwacht.resultaten);
  const zinnen = [
    ...u.verwacht.details.filter((r) => !gekregen.has(r.sleutel)).map((r) => `Verwacht was ${melding(spec, r)}, maar die kwam er niet.`),
    ...u.gekregen.details.filter((r) => !verwacht.has(r.sleutel)).map((r) => `Niet verwacht was ${melding(spec, r)}, maar die kwam er wel.`),
  ];
  if (zinnen.length === 0) {
    const oordeel = (c: boolean) => (c ? 'zonder meldingen' : 'met meldingen');
    zinnen.push(`Verwacht was een rapport ${oordeel(u.verwacht.conforms)}, maar het rapport is ${oordeel(u.gekregen.conforms)}.`);
  }
  return zinnen;
}

function samenvatting(aantal: number, geslaagd: number, nietGedraaid: number): string {
  const woord = aantal === 1 ? 'testgeval' : 'testgevallen';
  if (aantal === 0) return 'Er zijn geen testgevallen om te draaien.';
  const basis = `${geslaagd} van ${aantal} ${woord} geslaagd`;
  return nietGedraaid > 0 ? `${basis}; ${nietGedraaid} niet gedraaid` : basis;
}

/**
 * Run the test cases of `spec`: all, or those in `keuze.testgevallen` and those
 * about a requirement or rule in `keuze.onderwerpen` (API 3.8). `versie` is the
 * version of the specification the run uses. `gegenereerd` is the package to run on when
 * the caller already made it, as the export does with the chosen version.
 */
export async function draaiTestgevallen(
  spec: Specificatie,
  versie: number,
  keuze: { testgevallen?: Id[]; onderwerpen?: Id[] } = {},
  gegenereerd?: Generatie,
): Promise<TestRun> {
  const bekend = new Set(spec.testgevallen.map((x) => x.iri));
  for (const id of keuze.testgevallen ?? []) if (!bekend.has(id)) throw dienstFout('onbekend-id', 'Onbekend testgeval.');
  const testgevallen = new Set(keuze.testgevallen ?? []);
  const onderwerpen = new Set(keuze.onderwerpen ?? []);
  const alles = testgevallen.size === 0 && onderwerpen.size === 0;

  const moment = new Date().toISOString();
  const gekozen = (iri: Id, onderwerp: string | null) => alles || testgevallen.has(iri) || (onderwerp !== null && onderwerpen.has(onderwerp));
  if (spec.testgevallen.length === 0) return run(moment, versie, []);

  const g = gegenereerd ?? genereerPakket(spec);
  if (!g.ok) {
    // Without a package nothing can run; each chosen test case says why.
    const reden = `Het testgeval kon niet draaien, want het pakket kan niet gemaakt worden: ${g.blokkades.map((b) => b.tekst).join(' ')}`;
    return run(
      moment,
      versie,
      spec.testgevallen
        .filter((x) => gekozen(x.iri, x.onderwerp))
        .map((x) => ({
          testgeval: spec.verwijzing(x.iri),
          onderwerp: spec.verwijzing(x.onderwerp ?? ''),
          uitkomst: 'Niet gedraaid' as const,
          verschil: [],
          fout: reden,
        })),
    );
  }
  const kern = g.pakket[MANIFEST] === undefined ? [] : await draaiManifest(g.pakket, MANIFEST, (iri, onderwerp) => gekozen(alsId(iri), onderwerp));

  const uitkomsten: TestgevalUitkomst[] = kern.map((u) => {
    const id = alsId(u.iri);
    const uit: TestgevalUitkomst = {
      testgeval: spec.verwijzing(id),
      onderwerp: spec.verwijzing(u.onderwerp ?? ''),
      uitkomst: u.fout !== undefined ? 'Niet gedraaid' : u.geslaagd ? 'Geslaagd' : 'Mislukt',
      verschil: verschil(spec, u),
    };
    if (u.fout !== undefined) uit.fout = `Het testgeval kon niet draaien: ${u.fout}`;
    return uit;
  });
  return run(moment, versie, uitkomsten);
}

function run(moment: string, versie: number, uitkomsten: TestgevalUitkomst[]): TestRun {
  const geslaagd = uitkomsten.filter((u) => u.uitkomst === 'Geslaagd').length;
  const nietGedraaid = uitkomsten.filter((u) => u.uitkomst === 'Niet gedraaid').length;
  return {
    moment,
    versie,
    verouderd: false,
    aantal: uitkomsten.length,
    geslaagd,
    uitkomsten,
    samenvatting: samenvatting(uitkomsten.length, geslaagd, nietGedraaid),
  };
}
