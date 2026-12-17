// DM-049: what is done and what the next step is, in the order of the navigation (PSA 8.3).
// Only reads what the services already give; nothing here decides about the content.
import type { Afspraak, EisGroep, ExportStatus, GegevensBoom, StroomRegel, TestgevalGroep, TestRun } from '../diensten';
import type { Navigatie } from './context';

export interface Stap {
  naam: string;
  /** Done; an optional step that is not needed counts as done. */
  af: boolean;
  /** What is done, or what is still to do, in one sentence. */
  tekst: string;
  /** Where the user does the step. */
  naar: Navigatie;
  /** Label of the button for the next step. */
  actie: string;
}

export interface Stand {
  afspraak: Afspraak;
  stromen: StroomRegel[];
  gegevens: GegevensBoom[];
  eisen: EisGroep[];
  regels: number;
  testgevallen: TestgevalGroep[];
  run: TestRun | null;
  export: ExportStatus;
}

const meervoud = (n: number, een: string, meer: string) => `${n} ${n === 1 ? een : meer}`;

export function voortgang(s: Stand): { stappen: Stap[]; volgende: Stap | null } {
  const a = s.afspraak.invoer;
  const ontbreekt = [!a.leverancier && 'de leverancier', !a.afnemer && 'de afnemer', !a.titel.trim() && 'de titel van het dataproduct'].filter(Boolean) as string[];
  const attributen = s.gegevens.reduce((n, g) => n + g.attributen.length, 0);
  const eisen = s.eisen.reduce((n, g) => n + g.eisen.length, 0);
  const aantalTestgevallen = s.testgevallen.reduce((n, g) => n + g.testgevallen.length, 0);
  // A requirement or rule without a passing or failing test case (PSA 4.6): shown here,
  // not only at the export (melkveerapport, knelpunt 8).
  const tekortTest = s.testgevallen.flatMap((g) => g.meldingen);
  const stappen: Stap[] = [
    {
      naam: 'Afspraak',
      af: ontbreekt.length === 0,
      tekst: ontbreekt.length ? `Nog in te vullen: ${zin(ontbreekt)}.` : `Leverancier, afnemer en dataproduct zijn ingevuld.`,
      naar: { scherm: 'afspraak' },
      actie: 'Afspraak invullen',
    },
    {
      naam: 'Stromen',
      af: s.stromen.length > 0,
      tekst: s.stromen.length ? `${meervoud(s.stromen.length, 'stroom', 'stromen')} vastgelegd.` : 'Nog geen stroom: leg vast hoe de gegevens binnenkomen.',
      naar: s.stromen.length ? { scherm: 'stromen' } : { scherm: 'stromen', nieuw: { soort: 'stroom' } },
      actie: 'Stroom toevoegen',
    },
    {
      naam: 'Gegevens',
      af: attributen > 0 && s.afspraak.output.length > 0,
      tekst:
        attributen === 0
          ? 'Nog geen attributen: leg vast welke gegevens er zijn.'
          : s.afspraak.output.length === 0
            ? `${meervoud(attributen, 'attribuut', 'attributen')}, maar nog niet gekozen wat de afnemer ontvangt (onder Afspraak).`
            : `${meervoud(attributen, 'attribuut', 'attributen')}; de afnemer ontvangt er ${s.afspraak.output.length}.`,
      naar: attributen > 0 && s.afspraak.output.length === 0 ? { scherm: 'afspraak', veld: 'output' } : { scherm: 'gegevens' },
      actie: attributen > 0 && s.afspraak.output.length === 0 ? 'Kiezen wat de afnemer ontvangt' : 'Gegevens vastleggen',
    },
    {
      naam: 'Eisen',
      af: eisen > 0,
      tekst: eisen ? `${meervoud(eisen, 'kwaliteitseis', 'kwaliteitseisen')}.` : 'Nog geen kwaliteitseis.',
      naar: eisen ? { scherm: 'eisen' } : { scherm: 'eisen', nieuw: { soort: 'eis' } },
      actie: 'Eis toevoegen',
    },
    {
      naam: 'Afleidingsregels',
      af: true,
      tekst: s.regels ? `${meervoud(s.regels, 'afleidingsregel', 'afleidingsregels')}.` : 'Geen; alleen nodig voor een attribuut dat de app berekent.',
      naar: { scherm: 'afleidingsregels' },
      actie: 'Afleidingsregels bekijken',
    },
    {
      naam: 'Testgevallen',
      af: aantalTestgevallen > 0 && tekortTest.length === 0,
      tekst:
        aantalTestgevallen === 0
          ? 'Nog geen testgevallen.'
          : tekortTest.length
            ? `${meervoud(aantalTestgevallen, 'testgeval', 'testgevallen')}. Bij ‘${tekortTest[0]?.plek.naam ?? ''}’: ${klein(tekortTest[0]?.tekstBijVeld ?? '')}${tekortTest.length > 1 ? ` Nog ${tekortTest.length - 1} meer.` : ''}`
            : `${meervoud(aantalTestgevallen, 'testgeval', 'testgevallen')}; elke eis en regel heeft er genoeg.`,
      naar: tekortTest[0] ? { scherm: 'testgevallen', nieuw: { soort: 'testgeval', vooraf: { onderwerp: tekortTest[0].plek.id } } } : { scherm: 'testgevallen' },
      actie: 'Testgeval toevoegen',
    },
    testStap(s.run, aantalTestgevallen),
    {
      naam: 'Exporteren',
      af: false,
      tekst: s.export.blokkades.length
        ? `${meervoud(s.export.blokkades.length, 'blokkade houdt', 'blokkades houden')} de export tegen.`
        : 'Er houdt niets de export tegen.',
      naar: { scherm: s.export.blokkades.length ? 'controle' : 'exporteren' },
      actie: s.export.blokkades.length ? 'Blokkades bekijken' : 'Exporteren',
    },
  ];
  const volgende = stappen.find((x) => !x.af) ?? null;
  return { stappen, volgende };
}

function testStap(run: TestRun | null, aantal: number): Stap {
  const basis = { naam: 'Testen', naar: { scherm: 'testgevallen' } as Navigatie, actie: 'Naar de testgevallen' };
  if (!aantal) return { ...basis, af: false, tekst: 'Er is nog niets te testen.' };
  if (!run) return { ...basis, af: false, tekst: 'Nog niet getest: kies Testen bovenaan.' };
  if (run.verouderd) return { ...basis, af: false, tekst: `${run.samenvatting}, maar daarna is er iets gewijzigd: test opnieuw.` };
  if (run.geslaagd < run.aantal) return { ...basis, naar: { scherm: 'controle' }, actie: 'Testuitkomsten bekijken', af: false, tekst: `${run.samenvatting}.` };
  return { ...basis, af: true, tekst: `${run.samenvatting}.` };
}

function zin(delen: string[]): string {
  return delen.length < 2 ? (delen[0] ?? '') : `${delen.slice(0, -1).join(', ')} en ${delen[delen.length - 1]}`;
}

const klein = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
