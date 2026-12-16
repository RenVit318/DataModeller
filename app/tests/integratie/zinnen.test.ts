// Integration test for DM-013: every requirement, definition, rule and message of the
// example Diertransport has a read-back sentence from app/configuratie/zinnen.ttl.
// "Klaar als" in docs/BACKLOG.md: every requirement and message in the example has a sentence.
import { fileURLToPath } from 'node:url';
import { Parser, Store } from 'n3';
import { describe, expect, it } from 'vitest';
import { Specificatie } from '../../src/lib/diensten/specificatie';
import { resultatenUitRapport, zinBijResultaat } from '../../src/lib/diensten/teruglezen';
import { laad, valideer, voerRegelsUit } from '../../src/lib/kern';
import { leesMap } from '../bestanden';

const alles = leesMap(fileURLToPath(new URL('../../../voorbeelden/diertransport/', import.meta.url)));
const werkbestand = alles['app/werkbestand.ttl'];
const pakket = Object.fromEntries(Object.entries(alles).filter(([p]) => !p.startsWith('app/')));
const EX = 'https://example.org/diertransport#';
const ex = (l: string) => EX + l;

const ZINNEN_EIS = {
  'eis-aantal-dieren':
    'Als bij een diertransport aantal dieren lager is dan 1 of hoger is dan 500, volgt een blokkade: "Het aantal dieren ligt niet tussen 1 en 500."',
  'eis-gewicht-per-dier':
    'Als bij een diertransport gemiddeld gewicht per dier hoger is dan 1000 kg, volgt een waarschuwing: "Het gemiddeld gewicht per dier is hoger dan 1000 kg." ' +
    'De melding komt bij totaalgewicht. Deze eis wordt alleen vastgesteld als aantal dieren en totaalgewicht geen blokkade hebben.',
  'eis-diernummer-bestaat':
    'Als bij een dier diernummer niet in het register voorkomt (de opgevraagde uitkomst dier bestaat in register ontbreekt of is nee), volgt een blokkade: ' +
    '"Het diernummer komt niet voor in het I&R-register." Deze eis wordt alleen vastgesteld als dier bestaat in register geen blokkade heeft. ' +
    'De eis wordt uitgevoerd bij de stroom Opvraging I&R-register, niet op het bericht.',
};

const VERPLICHT_EEN = 'Het attribuut is verplicht en heeft hoogstens één waarde. Klopt dat niet, dan volgt een blokkade.';
const ZINNEN_ATTRIBUUT = {
  aantal_dieren: `Aantal dieren is een geheel getal bij een diertransport. ${VERPLICHT_EEN}`,
  totaalgewicht: `Totaalgewicht is een hoeveelheid in kg bij een diertransport. ${VERPLICHT_EEN}`,
  gemiddeld_gewicht_per_dier:
    'Gemiddeld gewicht per dier is een hoeveelheid in kg bij een diertransport. Het attribuut is niet verplicht en heeft hoogstens één waarde. ' +
    'Klopt dat niet, dan volgt een blokkade. Het wordt berekend met de afleidingsregel Gemiddeld gewicht per dier.',
  dier: 'Dier is een verwijzing naar een dier bij een diertransport. Het attribuut is verplicht en heeft een of meer waarden. Klopt dat niet, dan volgt een blokkade.',
  diernummer: `Diernummer is een tekst bij een dier. ${VERPLICHT_EEN}`,
  dier_bestaat_in_register: `Dier bestaat in register is ja of nee bij een dier. ${VERPLICHT_EEN}`,
};

describe('teruggelezen zinnen van het voorbeeld (met werkbestand)', () => {
  const s = new Specificatie(pakket, werkbestand);

  it('elke eis heeft zijn zin (PSA 8.5)', () => {
    expect([...s.eisen.keys()].sort()).toEqual(Object.keys(ZINNEN_EIS).map(ex).sort());
    for (const [e, zin] of Object.entries(ZINNEN_EIS)) expect(s.leesEis(ex(e)).zin, e).toBe(zin);
  });

  it('elke attribuutdefinitie heeft haar zin (PSA 4.1)', () => {
    expect([...s.attributen.keys()].sort()).toEqual(Object.keys(ZINNEN_ATTRIBUUT).map(ex).sort());
    for (const [a, zin] of Object.entries(ZINNEN_ATTRIBUUT)) expect(s.leesAttribuut(ex(a)).zin, a).toBe(zin);
  });

  it('de afleidingsregel, zijn formule en de voorwaarde van de consistentiecontrole hebben een zin', () => {
    const r = s.leesAfleidingsregel(ex('afl-gemiddeld-gewicht'));
    expect(r.zin).toBe(
      'Gemiddeld gewicht per dier van een diertransport is totaalgewicht gedeeld door aantal dieren. ' +
        'De regel rekent alleen als aantal dieren en totaalgewicht geen blokkade hebben.',
    );
    expect(r.formule.zin).toBe('Uitkomst: totaalgewicht gedeeld door aantal dieren.');
    expect(s.leesEis(ex('eis-gewicht-per-dier')).voorwaarde?.zin).toBe('Voldaan als gemiddeld gewicht per dier ten hoogste 1000 kg is.');
  });
});

describe('zonder werkbestand', () => {
  const s = new Specificatie(pakket, undefined);

  it('heeft elke eis en regel toch een zin, die zegt dat de voorwaarde alleen als SPARQL te lezen is', () => {
    expect(s.leesEis(ex('eis-gewicht-per-dier')).zin).toBe(
      'Als bij een diertransport totaalgewicht niet voldoet aan een voorwaarde die alleen als SPARQL te lezen is, volgt een waarschuwing: ' +
        '"Het gemiddeld gewicht per dier is hoger dan 1000 kg." Deze eis wordt alleen vastgesteld als aantal dieren en totaalgewicht geen blokkade hebben.',
    );
    expect(s.leesEis(ex('eis-aantal-dieren')).zin).toBe(ZINNEN_EIS['eis-aantal-dieren']);
    expect(s.leesAfleidingsregel(ex('afl-gemiddeld-gewicht')).zin).toBe(
      'Gemiddeld gewicht per dier van een diertransport wordt berekend met een regel die alleen als SPARQL te lezen is. ' +
        'De regel rekent alleen als aantal dieren en totaalgewicht geen blokkade hebben.',
    );
  });
});

const ZINNEN_MELDING = [
  'Blokkade bij diertransport t2 (aantal dieren is 0): Het aantal dieren ligt niet tussen 1 en 500.',
  'Blokkade bij diertransport t5 (aantal dieren is 600): Het aantal dieren ligt niet tussen 1 en 500.',
  'Blokkade bij dier d5 (diernummer is NL999999999999): Het diernummer komt niet voor in het I&R-register.',
  'Waarschuwing bij diertransport t3 (totaalgewicht is 20000,0 kg): Het gemiddeld gewicht per dier is hoger dan 1000 kg.',
];

describe('meldingen op de testgegevens van het voorbeeld', () => {
  const s = new Specificatie(pakket, werkbestand);

  it('elke verwachte melding in het manifest heeft een zin', () => {
    const verwacht = resultatenUitRapport(s.manifest);
    expect(verwacht.length).toBeGreaterThan(0);
    const zinnen = verwacht.map((r) => zinBijResultaat(s, r));
    expect([...new Set(zinnen)].sort()).toEqual([...ZINNEN_MELDING].sort());
  });

  it('elke melding die het uitvoeren van de testgevallen geeft, heeft haar zin', async () => {
    const zinnen = new Set<string>();
    let aantal = 0;
    for (const x of s.testgevallen) {
      if (!x.data || !x.shapes) continue;
      const data = laad(pakket, x.data);
      const shapes = laad(pakket, x.shapes);
      await voerRegelsUit(data, shapes);
      for (const r of resultatenUitRapport(await valideer(data, shapes))) {
        aantal++;
        zinnen.add(zinBijResultaat(s, r));
      }
    }
    expect(aantal).toBe(resultatenUitRapport(s.manifest).length);
    expect([...zinnen].sort()).toEqual([...ZINNEN_MELDING].sort());
  });

  it('een niet uit te rekenen voorwaarde krijgt een extra zin (DM-029)', () => {
    const [r] = resultatenUitRapport(s.manifest).filter((x) => x.bron === ex('eis-gewicht-per-dier'));
    expect(r).toBeDefined();
    if (!r) return;
    expect(zinBijResultaat(s, { ...r, nietTeBerekenen: true })).toMatch(
      /: Het gemiddeld gewicht per dier is hoger dan 1000 kg\. De voorwaarde was niet uit te rekenen, bijvoorbeeld door delen door nul, en telt daarom als niet voldaan\.$/,
    );
  });
});

describe('meldingen van attribuutdefinities (geen eigen melding in het pakket)', () => {
  const s = new Specificatie(pakket, werkbestand);
  const shapes = laad(pakket, 'shapes.ttl');

  async function zinnenBij(turtle: string): Promise<string[]> {
    const data = new Store(new Parser().parse(`@prefix ex: <${EX}> . @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .\n${turtle}`));
    await voerRegelsUit(data, shapes);
    return resultatenUitRapport(await valideer(data, shapes))
      .map((r) => zinBijResultaat(s, r))
      .sort();
  }

  it('ontbreken, meer waarden, datatype en verwijzing', async () => {
    expect(
      await zinnenBij(`
        ex:t1 a ex:Diertransport ; ex:aantal_dieren 3, 4 ; ex:totaalgewicht "veel" ; ex:dier ex:x .
        ex:x a ex:Diertransport .
        ex:d1 a ex:Dier .`),
    ).toEqual(
      [
        'Blokkade bij diertransport t1: Aantal dieren heeft meer dan één waarde.',
        'Blokkade bij diertransport t1 (dier is x): Dier verwijst niet naar een dier.',
        'Blokkade bij diertransport t1 (totaalgewicht is veel): Totaalgewicht is niet een hoeveelheid in kg.',
        'Blokkade bij diertransport x: Aantal dieren ontbreekt.',
        'Blokkade bij diertransport x: Dier ontbreekt.',
        'Blokkade bij diertransport x: Totaalgewicht ontbreekt.',
        'Blokkade bij dier d1: Diernummer ontbreekt.',
      ].sort(),
    );
  });
});

describe('andere soorten controle (eisen toegevoegd aan het voorbeeld)', () => {
  const extra = `
ex:Herkomst-Dier sh:property ex:eis-lengte , ex:eis-formaat .
ex:eis-lengte a sh:PropertyShape , dqv:Metric ;
    sh:name "Lengte diernummer"@nl ; sh:path ex:diernummer ;
    sh:minLength 3 ; sh:maxLength 14 ; sh:severity sh:Info .
ex:eis-formaat a sh:PropertyShape , dqv:Metric ;
    sh:name "Formaat diernummer"@nl ; sh:path ex:diernummer ;
    sh:pattern "^NL[0-9]{12}$" ; sh:flags "i" ; sh:severity sh:Warning ;
    sh:message "Het diernummer heeft niet de vorm NL en 12 cijfers."@nl .
`;
  const shapesTekst = (pakket['shapes.ttl'] ?? '').replace('sh:minInclusive 1 ;\n    sh:maxInclusive 500 ;', 'sh:minExclusive 0 ;\n    sh:maxExclusive 501 ;');
  const s = new Specificatie({ ...pakket, 'shapes.ttl': shapesTekst + extra }, werkbestand);

  it('bereik met grenzen die niet meetellen', () => {
    expect(s.leesEis(ex('eis-aantal-dieren')).zin).toMatch(/^Als bij een diertransport aantal dieren 0 of lager is of 501 of hoger is, volgt een blokkade/);
  });

  it('lengte, zonder eigen melding', () => {
    expect(s.leesEis(ex('eis-lengte')).zin).toBe(
      'Als bij een dier diernummer minder dan 3 tekens heeft of meer dan 14 tekens heeft, volgt een melding ter informatie.',
    );
  });

  it('formaat met opties', () => {
    expect(s.leesEis(ex('eis-formaat')).zin).toBe(
      'Als bij een dier diernummer niet het patroon ^NL[0-9]{12}$ volgt (met de opties i), volgt een waarschuwing: "Het diernummer heeft niet de vorm NL en 12 cijfers."',
    );
  });
});
