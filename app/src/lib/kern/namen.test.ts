import { describe, expect, it } from 'vitest';
import { getalSleutel } from './namen';

describe('getalSleutel (DM-039, zoals getalsleutel in tools/conformiteit.py)', () => {
  it.each([
    ['0', '0'],
    ['-0.0', '0'],
    ['0.0E0', '0'],
    ['1000', '1e3'],
    ['1000.00', '1e3'],
    ['1.0E3', '1e3'],
    ['+3', '3e0'],
    ['0.50', '5e-1'],
    ['5e-1', '5e-1'],
    ['-4.0E0', '-4e0'],
    ['INF', 'INF'],
    ['+INF', 'INF'],
    ['-INF', '-INF'],
    ['NaN', 'NaN'],
  ])('%s geeft %s', (lexicaal, sleutel) => {
    expect(getalSleutel(lexicaal)).toBe(sleutel);
  });

  it('is exact boven 2^53 en bij lange decimalen', () => {
    expect(getalSleutel('9007199254740993')).not.toBe(getalSleutel('9007199254740992'));
    expect(getalSleutel('0.10000000000000000001')).not.toBe(getalSleutel('0.1'));
  });

  it.each(['abc', '.', '', '1.2.3', '1e'])('%j is geen getal', (lexicaal) => {
    expect(getalSleutel(lexicaal)).toBeNull();
  });
});
