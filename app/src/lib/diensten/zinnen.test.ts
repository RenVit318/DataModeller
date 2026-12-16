import { describe, expect, it } from 'vitest';
import { FUNCTIENAMEN, ontleedFormule, ontleedVoorwaarde, type Knoop } from '../kern/formule';
import { leesCatalogus } from './catalogus';
import { eenheidSymbool, heeftSjabloon, inZin, leesFormule, leesVoorwaarde, lijstTekst, sjabloonnamen, vul } from './zinnen';
import type { DatatypeCode, Oordeel } from './typen';

const v = {
  aantal_dieren: { naam: 'aantal dieren', eenheid: '' },
  totaalgewicht: { naam: 'totaalgewicht', eenheid: 'kg' },
  gewicht: { naam: 'gewicht', eenheid: 'kg' },
  gezond: { naam: 'gezond', eenheid: '' },
  a: { naam: 'a', eenheid: '' },
  b: { naam: 'b', eenheid: '' },
  c: { naam: 'c', eenheid: '' },
};

const boom = (tekst: string, soort: 'formule' | 'voorwaarde'): Knoop => {
  const o = soort === 'formule' ? ontleedFormule(tekst) : ontleedVoorwaarde(tekst);
  if (!o.ok) throw new Error(o.fout.melding);
  return o.boom;
};

describe('zinnen.ttl', () => {
  it('heeft een sjabloon voor elk oordeel, datatype, functie en elke vergelijking', () => {
    const oordelen: Oordeel[] = ['Blokkade', 'Waarschuwing', 'Informatie'];
    const datatypen: DatatypeCode[] = ['janee', 'geheelGetal', 'decimaal', 'hoeveelheid', 'bedrag', 'tekst', 'datum', 'datumTijd', 'duur', 'webadres', 'waardelijst', 'verwijzing'];
    const nodig = [
      ...oordelen.map((o) => `oordeel-${o}`),
      ...datatypen.map((d) => `datatype-${d}`),
      ...FUNCTIENAMEN.map((f) => `functie-${f}`),
      ...['gelijk', 'ongelijk', 'kleiner', 'kleinerGelijk', 'groter', 'groterGelijk'].map((x) => `vergelijking-${x}`),
      'eis', 'attribuut', 'afleidingsregel', 'resultaat', 'formule', 'voorwaarde', 'lijst', 'of-lijst',
    ];
    expect(nodig.filter((n) => !heeftSjabloon(n))).toEqual([]);
  });

  it('heeft een afwijking voor elke soort controle met eisen, en een zin per grensparameter', () => {
    const ontbreekt: string[] = [];
    for (const soort of leesCatalogus()) {
      const naam = soort.id.split('#')[1] ?? '';
      if (naam === 'Definitie') continue;
      if (heeftSjabloon(`afwijking-${naam}`)) continue;
      // The other kinds read their parameters with zin:afwijking-grenzen.
      for (const p of soort.parameters) if (!heeftSjabloon(`parameter-${p.sleutel}`)) ontbreekt.push(`${naam}: ${p.sleutel}`);
    }
    expect(ontbreekt).toEqual([]);
  });

  it('elk sjabloon is in te vullen met de gegevens die het commentaar noemt (geen tikfouten in namen)', () => {
    const leeg = {
      a: 'a', b: '', lijst: [], gegevensverzameling: 'g', afwijking: 'x', oordeel: 'o', melding: '', meldingBij: '', voorliggend: '',
      meervoud: false, extern: false, stroom: '', attribuut: 'x', grenzen: '', patroon: '', opties: '', voorwaardeNiet: '',
      alleenSparql: false, opgevraagd: '', waarde: '', naam: 'n', datatype: '', verplicht: true, meerdere: false, regel: '',
      eenheid: '', eenTeken: false, waardelijst: '', verwijstNaar: '', berekend: '', formule: '', voorwaarden: '', voorwaarde: '',
      knoop: 'k', tekst: '', nietTeBerekenen: false, Attribuut: 'X', eis: '',
      titel: '', leverancier: '', afnemer: '', output: '', type: '', uitgever: '', attributen: '', testgegevens: '',
      verwachting: '', onderwerp: '', knopen: '', gefaald: '', tolerantie: '',
    };
    for (const n of sjabloonnamen()) expect(() => vul(n, leeg), n).not.toThrow();
  });
});

describe('namen en lijsten', () => {
  it('kleine letter in een zin, behalve bij een afkorting', () => {
    expect(inZin('Aantal dieren')).toBe('aantal dieren');
    expect(inZin('BSN')).toBe('BSN');
    expect(inZin('I&R-register')).toBe('I&R-register');
  });

  it('voegt namen samen met komma en "en"', () => {
    expect(lijstTekst(['a'])).toBe('a');
    expect(lijstTekst(['a', 'b'])).toBe('a en b');
    expect(lijstTekst(['a', 'b', 'c'])).toBe('a, b en c');
  });

  it('kent symbolen van eenheden, en valt terug op de lokale naam', () => {
    expect(eenheidSymbool('http://qudt.org/vocab/unit/KiloGM')).toBe('kg');
    expect(eenheidSymbool('http://qudt.org/vocab/unit/FT')).toBe('FT');
    expect(eenheidSymbool(undefined)).toBe('');
  });
});

describe('formules en voorwaarden teruglezen', () => {
  const f = (t: string) => leesFormule(boom(t, 'formule'), v);
  const w = (t: string, ontkend = false) => leesVoorwaarde(boom(t, 'voorwaarde'), v, ontkend);

  it('leest bewerkingen met haakjes waar de volgorde dat vraagt', () => {
    expect(f('totaalgewicht / aantal_dieren')).toBe('totaalgewicht gedeeld door aantal dieren');
    expect(f('(a + b) / c')).toBe('(a plus b) gedeeld door c');
    expect(f('a + b / c')).toBe('a plus b gedeeld door c');
    expect(f('a - (b - c)')).toBe('a min (b min c)');
    expect(f('-a ^ 2')).toBe('min a tot de macht 2');
    expect(f('2,5 * pi')).toBe('2,5 maal pi');
  });

  it('leest functies', () => {
    expect(f('sqrt(a + b)')).toBe('de wortel van (a plus b)');
    expect(f('log(a; 2)')).toBe('de logaritme van a met grondtal 2');
    expect(f('log(a)')).toBe('de logaritme van a');
    expect(f('round(a)')).toBe('a afgerond');
  });

  it('leest een vergelijking als bijzin, met de eenheid bij het getal', () => {
    expect(w('totaalgewicht <= 1000')).toBe('totaalgewicht ten hoogste 1000 kg is');
    expect(w('totaalgewicht <= 1000', true)).toBe('totaalgewicht hoger is dan 1000 kg');
    expect(w('1000 > totaalgewicht')).toBe('1000 kg hoger is dan totaalgewicht');
    expect(w('a <> b', true)).toBe('a gelijk is aan b');
  });

  it('ontkent en/of volgens De Morgan, met haakjes bij gemengd en/of', () => {
    expect(w('a > 1 and b > 2', true)).toBe('a ten hoogste 1 is of b ten hoogste 2 is');
    expect(w('a > 1 or b > 2 and c > 3')).toBe('a hoger is dan 1 of (b hoger is dan 2 en c hoger is dan 3)');
    expect(w('not (a > 1)', true)).toBe('a hoger is dan 1');
  });

  it('leest een ja/nee-attribuut', () => {
    expect(w('gezond')).toBe('gezond ja is');
    expect(w('gezond', true)).toBe('gezond nee is');
    expect(w('not gezond and a = 1')).toBe('gezond nee is en a gelijk is aan 1');
  });

  it('leest de rekenkundige controle uit DM-030 met tolerantie', () => {
    expect(w('abs(gewicht - totaalgewicht) <= 0,5', true)).toBe('de absolute waarde van (gewicht min totaalgewicht) hoger is dan 0,5 kg');
  });
});
