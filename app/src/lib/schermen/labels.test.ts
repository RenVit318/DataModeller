import { describe, expect, it } from 'vitest';
import { nogTeDoen } from './labels';

describe('nogTeDoen (DM-050)', () => {
  it('scheidt wat nog ontbreekt van wat niet klopt', () => {
    expect(nogTeDoen({ sleutel: 'meta-overbodig-aantal', tekst: 'Het attribuut is overbodig.' })).toBe(true);
    expect(nogTeDoen({ sleutel: 'meta-eis-testgeval-slaagt-eis-a', tekst: 'De eis heeft geen testgeval dat moet slagen.' })).toBe(true);
    expect(nogTeDoen({ sleutel: 'formule-r-0', tekst: 'De formule is leeg.' })).toBe(true);
    expect(nogTeDoen({ sleutel: 'meta-eis-grenzen-volgorde-eis-a', tekst: 'De ondergrens ligt niet onder de bovengrens.' })).toBe(false);
    expect(nogTeDoen({ sleutel: 'formule-r-0', tekst: 'Er is geen attribuut met de variabelenaam x.' })).toBe(false);
    expect(nogTeDoen({ sleutel: 'kringloop-r', tekst: 'Deze regels rekenen op elkaar.' })).toBe(false);
  });
});
