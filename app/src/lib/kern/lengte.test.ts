import { Parser, Store } from 'n3';
import { describe, expect, it } from 'vitest';
import { aantalTekens } from './lengte';
import { valideer } from './valideren';

const SH = 'http://www.w3.org/ns/shacl#';
const lees = (ttl: string) => new Store(new Parser().parse(ttl));

const shapes = lees(`
@prefix sh: <${SH}> . @prefix ex: <http://example.org/> .
ex:S a sh:NodeShape ; sh:targetNode ex:a ;
  sh:property [ sh:path ex:kort ; sh:maxLength 3 ] ;
  sh:property [ sh:path ex:lang ; sh:minLength 3 ] .
`);

async function meldingen(data: string): Promise<string[]> {
  const rapport = await valideer(lees(`@prefix ex: <http://example.org/> . ${data}`), shapes);
  return rapport.getObjects(null, `${SH}sourceConstraintComponent`, null).map((t) => t.value.slice(SH.length)).sort();
}

describe('aantalTekens', () => {
  it('telt Unicode-tekens, niet UTF-16-eenheden', () => {
    expect(aantalTekens('abc')).toBe(3);
    expect(aantalTekens('🐄🐖🐑')).toBe(3);
    expect('🐄🐖🐑'.length).toBe(6);
    expect(aantalTekens('')).toBe(0);
  });
});

describe('sh:minLength en sh:maxLength', () => {
  it('drie emoji passen binnen maxLength 3 en halen minLength 3', async () => {
    expect(await meldingen('ex:a ex:kort "🐄🐖🐑" ; ex:lang "🐄🐖🐑" .')).toEqual([]);
  });
  it('vier tekens overschrijden maxLength 3', async () => {
    expect(await meldingen('ex:a ex:kort "🐄🐖🐑🐐" .')).toEqual(['MaxLengthConstraintComponent']);
  });
  it('twee emoji halen minLength 3 niet, ook al zijn het vier UTF-16-eenheden', async () => {
    expect(await meldingen('ex:a ex:lang "🐄🐖" .')).toEqual(['MinLengthConstraintComponent']);
  });
  it('een blanco knoop schendt beide', async () => {
    expect(await meldingen('ex:a ex:kort [] ; ex:lang [] .')).toEqual([
      'MaxLengthConstraintComponent',
      'MinLengthConstraintComponent',
    ]);
  });
});
