import { describe, expect, it } from 'vitest';
import { decimaalTekst, helft, leesDecimaal, plus, verschil } from './decimaal';

const d = (s: string) => {
  const x = leesDecimaal(s);
  if (!x) throw new Error(s);
  return x;
};

describe('exacte decimalen (DM-073)', () => {
  it('rekent 0,392 ± 0,0005 zonder afrondingsruis', () => {
    expect(decimaalTekst(verschil(d('0,392'), d('0,0005')))).toBe('0.3915');
    expect(decimaalTekst(plus(d('0,392'), d('0,0005')))).toBe('0.3925');
  });
  it('leest grenzen terug zoals ingevoerd', () => {
    const lo = d('0.3915');
    const hi = d('0.3925');
    expect(decimaalTekst(helft(plus(lo, hi)), ',')).toBe('0,392');
    expect(decimaalTekst(helft(verschil(hi, lo)), ',')).toBe('0,0005');
    expect(decimaalTekst(helft(verschil(d('300'), d('300'))), ',')).toBe('0');
    expect(decimaalTekst(helft(plus(d('25'), d('26'))), ',')).toBe('25,5');
  });
  it('kent negatieve getallen en weigert wat geen decimaal is', () => {
    expect(decimaalTekst(verschil(d('-2'), d('0,5')))).toBe('-2.5');
    expect(decimaalTekst(d('-0,05'))).toBe('-0.05');
    expect(leesDecimaal('1e3')).toBeNull();
    expect(leesDecimaal('')).toBeNull();
    expect(leesDecimaal(',5')).toEqual({ n: 5n, schaal: 1 });
  });
});
