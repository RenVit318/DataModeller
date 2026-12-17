// DM-087: the runner keeps the manifest, shapes graphs and SPARQL rows between runs. Each run
// must still see the files as they are now: changed shapes, data or expectations count.
import { describe, expect, it } from 'vitest';
import { draaiManifest } from './manifest';

const VOORVOEGSELS = `@prefix sh: <http://www.w3.org/ns/shacl#> . @prefix ex: <https://example.org/#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> . @prefix mf: <http://www.w3.org/2001/sw/DataAccess/tests/test-manifest#> .
@prefix sht: <http://www.w3.org/ns/shacl-test#> . @prefix owl: <http://www.w3.org/2002/07/owl#> .`;

const shapes = (grens: number) => `${VOORVOEGSELS}
ex:vorm a owl:Ontology ; sh:declare [ sh:prefix "ex" ; sh:namespace "https://example.org/#"^^xsd:anyURI ] .
ex:Eis a sh:NodeShape ; sh:targetClass ex:Ding ;
  sh:sparql [ sh:prefixes ex:vorm ; sh:message "Te klein" ;
    sh:select "SELECT $this ?value WHERE { $this ex:getal ?value . FILTER (?value < ${grens}) }" ] .`;
const data = (getal: number) => `${VOORVOEGSELS} ex:d a ex:Ding ; ex:getal ${getal} .`;
const manifest = (conforms: boolean) => `${VOORVOEGSELS}
<> a mf:Manifest ; mf:entries ( <#t> ) .
<#t> a sht:Validate ; mf:action [ sht:dataGraph <data.ttl> ; sht:shapesGraph <shapes.ttl> ] ;
  mf:result [ a sh:ValidationReport ; sh:conforms ${conforms} ${conforms ? '' : '; sh:result [ sh:focusNode ex:d ; sh:resultSeverity sh:Violation ; sh:sourceShape ex:Eis ; sh:sourceConstraintComponent sh:SPARQLConstraintComponent ; sh:value 5 ]'} ] .`;

const draai = async (bestanden: Record<string, string>) => {
  const [u] = await draaiManifest(bestanden, 'manifest.ttl');
  return { geslaagd: u?.geslaagd, conforms: u?.gekregen?.conforms, fout: u?.fout };
};

describe('bewaarde shapes, manifest en SPARQL-uitkomsten (DM-087)', () => {
  it('volgen elke wijziging van shapes, testgegevens en verwachting', async () => {
    expect(await draai({ 'manifest.ttl': manifest(false), 'shapes.ttl': shapes(10), 'data.ttl': data(5) })).toEqual({ geslaagd: true, conforms: false, fout: undefined });
    // The same files again: kept results, same outcome.
    expect(await draai({ 'manifest.ttl': manifest(false), 'shapes.ttl': shapes(10), 'data.ttl': data(5) })).toEqual({ geslaagd: true, conforms: false, fout: undefined });
    // Other bound: the requirement holds now.
    expect(await draai({ 'manifest.ttl': manifest(false), 'shapes.ttl': shapes(3), 'data.ttl': data(5) })).toEqual({ geslaagd: false, conforms: true, fout: undefined });
    // Other data under the same path.
    expect(await draai({ 'manifest.ttl': manifest(false), 'shapes.ttl': shapes(10), 'data.ttl': data(50) })).toEqual({ geslaagd: false, conforms: true, fout: undefined });
    // Other expectation in the manifest.
    expect(await draai({ 'manifest.ttl': manifest(true), 'shapes.ttl': shapes(10), 'data.ttl': data(50) })).toEqual({ geslaagd: true, conforms: true, fout: undefined });
    expect(await draai({ 'manifest.ttl': manifest(true), 'shapes.ttl': shapes(10), 'data.ttl': data(5) })).toEqual({ geslaagd: false, conforms: false, fout: undefined });
  });
});
