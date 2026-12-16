// Export (DM-041, docs/API.md 3.10, PSA 8.8): what stops the export, and the export itself.
// The package comes from the same generator as the test run (genereerPakket, DM-040), with
// the version the user chose and today's date. The export is stopped by the errors of PSA
// 4.2, 4.6 and 4.7 (PSA 8.1, "Melden, niet tegenhouden"): the messages that block the export,
// what the generator refuses (a cycle, a formula error, an unknown attribute), and a test
// case that does not pass, because all test cases run before an export (PSA 4.6, 8.8, B5).
import type { Generatie } from '../kern/generator';
import { genereerPakket } from './genereren';
import { ONDERDEELNAAM } from './meldingen';
import { momentopname } from './momentopname';
import { slug } from './schrijven';
import { WERKBESTAND } from './schijf';
import type { Specificatie } from './specificatie';
import { NS } from './termen';
import type { Bestanden, ExportStatus, Melding, Plek, TestRun } from './typen';

/** The explanation of the three parts of the version (PSA 5.4). */
export const UITLEG_VERSIE =
  'Het versienummer heeft drie delen, zoals 2.1.0. Verhoog het eerste deel als berichten anders beoordeeld kunnen worden, ' +
  'zoals bij een nieuwe eis of een strenger oordeel. Verhoog het tweede deel bij een uitbreiding die bestaande uitkomsten ' +
  'niet verandert. Verhoog het derde deel bij alleen tekstwijzigingen. Zo ziet de afnemer aan het nummer of de ' +
  'productiecontrole andere uitkomsten kan geven.';

/** Three parts of digits (PSA 5.4), without leading zeros, as in semantic versioning. */
const VERSIE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
export const geldigeVersie = (versie: string): boolean => VERSIE.test(versie);

/** One line per file of PSA 5.1, in the order of its table. */
const INHOUD: [string, string][] = [
  ['pakket.ttl', 'Pakketgegevens met de versie, de afspraak, het dataproduct en de stromen.'],
  ['model.ttl', 'Gegevensverzamelingen en attributen, met hun definities.'],
  ['shapes.ttl', 'De kwaliteitseisen en afleidingsregels van de berichtstroom; dit voert de productiecontrole uit.'],
  ['shapes-extern.ttl', 'De eisen van de externe stromen; dit voert het systeem uit dat de referentiedata controleert.'],
  ['shapes-output.ttl', 'Wat de afnemer ontvangt.'],
  ['tests/manifest.ttl', 'De lijst van testgevallen met hun verwachting.'],
];

/** The files of an export with one line each on their content (API 3.10), the working file last. */
export function bestandenlijst(pakket: Bestanden): { pad: string; inhoud: string }[] {
  const vast = new Map(INHOUD);
  const volgorde = (p: string): number => {
    const i = INHOUD.findIndex(([q]) => q === p);
    if (i >= 0) return i;
    return p.startsWith('tests/data/') ? INHOUD.length : p.startsWith('tests/verwacht/') ? INHOUD.length + 1 : INHOUD.length + 2;
  };
  const inhoud = (p: string): string =>
    vast.get(p) ??
    (p.startsWith('tests/data/')
      ? 'Testgegevens: een klein bericht voor een of meer testgevallen.'
      : p.startsWith('tests/verwacht/')
        ? 'Een shape die de verwachte uitkomst van een afleidingsregel controleert.'
        : 'Een bestand dat het manifest noemt.');
  const paden = Object.keys(pakket).sort((a, b) => volgorde(a) - volgorde(b) || a.localeCompare(b));
  return [
    ...paden.map((pad) => ({ pad, inhoud: inhoud(pad) })),
    { pad: WERKBESTAND, inhoud: 'Het werkbestand: formules, voorwaarden en keuzes die alleen de app nodig heeft. Het gaat niet mee in het pakket.' },
  ];
}

const plekPakket = (s: Specificatie, veld?: string): Plek => {
  const p: Plek = { soort: 'export', id: s.pakket?.value ?? '', naam: ONDERDEELNAAM.export };
  if (veld) p.veld = veld;
  return p;
};

function blokkade(sleutel: string, plek: Plek, tekstBijVeld: string): Melding {
  return {
    sleutel,
    oordeel: 'Blokkade',
    tekst: `${ONDERDEELNAAM[plek.soort]} ${plek.naam}: ${tekstBijVeld}`.replace(/^Export Export: /, 'Export: '),
    tekstBijVeld,
    plek,
    blokkeertExport: true,
  };
}

/** A version the export cannot use (PSA 5.4); null if it is fine. */
export function versieBlokkade(s: Specificatie, versie: string): Melding | null {
  if (geldigeVersie(versie)) return null;
  return blokkade('export-versie', plekPakket(s, 'versie'), 'Vul een versienummer in met drie delen, zoals 1.0.0.');
}

/**
 * What stops the export besides the test cases: the messages that block it, and what the
 * generator refuses that no message already says about the same part.
 */
export function exportBlokkades(s: Specificatie, g: Generatie): Melding[] {
  const uit = s.meldingen.filter((m) => m.blokkeertExport);
  const gemeld = new Set(uit.map((m) => m.plek.id));
  if (!g.ok) {
    for (const b of g.blokkades) {
      if (b.onderdelen.length > 0 && b.onderdelen.every((o) => gemeld.has(o))) continue;
      const eerste = b.onderdelen.find((o) => !gemeld.has(o));
      const plek: Plek = eerste ? s.verwijzing(eerste) : plekPakket(s);
      uit.push(blokkade(`export-${b.soort}-${slug(eerste ?? 'pakket')}`, plek, b.tekst));
    }
    return uit;
  }
  // PSA B6, B26: the package has no own terms. The generator leaves them out; this guards it.
  const eigen = Object.entries(g.pakket).filter(([, tekst]) => tekst.includes(NS.dm)).map(([pad]) => pad);
  if (eigen.length) {
    uit.push(blokkade('export-eigen-termen', plekPakket(s), `Het pakket zou eigen termen van de app bevatten (in ${eigen.join(', ')}). Meld dit als fout in de app.`));
  }
  return uit;
}

/** A test case that did not pass stops the export (PSA 4.6, 8.8): one message per test case. */
export function testBlokkades(s: Specificatie, run: TestRun): Melding[] {
  return run.uitkomsten
    .filter((u) => u.uitkomst !== 'Geslaagd')
    .map((u) => {
      const reden =
        u.uitkomst === 'Mislukt'
          ? `Het testgeval is mislukt. ${u.verschil.join(' ')}`.trim()
          : (u.fout ?? 'Het testgeval kon niet draaien.');
      const m = blokkade(`export-testgeval-${slug(u.testgeval.id.split(/[#/]/).pop() ?? u.testgeval.id)}`, { ...u.testgeval }, reden);
      m.actie = 'Testgeval bekijken';
      return m;
    });
}

/** The state of the export screen (API 3.10). */
export function exportStatus(s: Specificatie): ExportStatus {
  const g = genereerPakket(s);
  const vorigeVersie = s.kop().versie;
  return {
    blokkades: exportBlokkades(s, g),
    vorigeVersie,
    uitlegVersie: UITLEG_VERSIE,
    // Without a package, the files as they would be once the blocks are solved.
    bestanden: bestandenlijst(g.ok ? g.pakket : momentopname(s).pakket),
  };
}

/** "2 blokkades houden de export tegen." */
export function blokkadeTekst(blokkades: Melding[]): string {
  const n = blokkades.length;
  return `${n} ${n === 1 ? 'blokkade houdt' : 'blokkades houden'} de export tegen.`;
}
