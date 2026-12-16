import { describe, expect, it } from 'vitest';
import { samenvattingRollen } from './teksten';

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
