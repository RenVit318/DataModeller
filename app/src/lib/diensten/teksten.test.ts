import { describe, expect, it } from 'vitest';
import { samenvattingAfhankelijkheden, samenvattingRollen, waaromBerekend } from './teksten';

describe('samenvattingRollen (PSA 7: elke visualisatie heeft een korte tekst)', () => {
  it('telt de rollen in de volgorde van PSA 4.2 en noemt externe stromen', () => {
    expect(
      samenvattingRollen([
        { rol: 'Doorgeleverd', kanaal: 'Bericht', consistentie: 0 },
        { rol: 'Alleen input', kanaal: 'Opvraging', consistentie: 0 },
        { rol: 'Berekend', kanaal: null, consistentie: 0 },
        { rol: 'Doorgeleverd', kanaal: 'Bericht', consistentie: 0 },
      ]),
    ).toBe('4 attributen: 2 doorgeleverd, 1 alleen input en 1 berekend. 1 attribuut komt binnen via een opvraging.');
  });

  it('meldt attributen met een consistentiemelding, en enkelvoud bij één', () => {
    expect(samenvattingRollen([{ rol: 'Intern berekend', kanaal: null, consistentie: 2 }])).toBe(
      '1 attribuut: 1 intern berekend. 1 attribuut heeft een melding over de consistentie.',
    );
    expect(
      samenvattingRollen([
        { rol: 'Doorgeleverd', kanaal: 'Deskundigenbeoordeling', consistentie: 1 },
        { rol: 'Doorgeleverd', kanaal: 'Deskundigenbeoordeling', consistentie: 1 },
      ]),
    ).toBe('2 attributen: 2 doorgeleverd. 2 attributen komen binnen via een deskundigenbeoordeling. 2 attributen hebben een melding over de consistentie.');
  });

  it('zegt het als er nog geen attributen zijn', () => {
    expect(samenvattingRollen([])).toBe('Er zijn nog geen attributen.');
  });
});

describe('samenvattingAfhankelijkheden (PSA 7, 8.7; DM-044)', () => {
  const rij = (naam: string, soort: string, op: number, erop: number, kringloop = false) => ({
    regel: { soort, naam },
    steuntOp: { waarde: Array.from({ length: op }) },
    steunenErop: Array.from({ length: erop }),
    meldingen: kringloop ? [{ sleutel: 'kringloop-x' }] : [{ sleutel: 'iets-anders' }],
  });

  it('zegt het als er nog niets is', () => {
    expect(samenvattingAfhankelijkheden([])).toBe('Er zijn nog geen eisen of afleidingsregels.');
  });

  it('telt in enkelvoud en noemt geen meest gebruikte als niets ergens op steunt', () => {
    expect(samenvattingAfhankelijkheden([rij('A', 'eis', 0, 0)])).toBe('1 eis. 1 steunt nergens op. Er is geen kringloop.');
  });

  it('noemt gelijke meest gebruikte samen en de kringloop met namen', () => {
    expect(
      samenvattingAfhankelijkheden([rij('R1', 'afleidingsregel', 1, 1, true), rij('R2', 'afleidingsregel', 1, 1, true)]),
    ).toBe('2 afleidingsregels. 2 steunen op een andere eis, definitie of afleidingsregel. Op R1 en R2 steunen de meeste eisen en regels: elk 1. R1 en R2 zitten in een kringloop; dat blokkeert de export.');
  });

  it('waaromBerekend noemt de regel of regels', () => {
    expect(waaromBerekend(['R'])).toBe('Een attribuut dat hij gebruikt, wordt eerst berekend met de afleidingsregel R.');
    expect(waaromBerekend(['R', 'S'])).toBe('Attributen die hij gebruikt, worden eerst berekend met de afleidingsregels R en S.');
  });
});
