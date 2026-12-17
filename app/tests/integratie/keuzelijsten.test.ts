// Integration test for DM-035: the choice lists of the services layer (docs/API.md 3.4, 3.5)
// cover what the catalogue and the example Diertransport use, and a value list on an
// attribute gives sh:in and dct:source (PSA 4.1) that survive writing and reading.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DataFactory, Parser, Store } from "n3";
import { describe, expect, it } from "vitest";
import {
  type Bestanden,
  geheugenOpslag,
  maakDiensten,
  specificatieVan,
} from "../../src/lib/diensten";
import { leesCatalogus } from "../../src/lib/diensten/catalogus";
import { momentopname } from "../../src/lib/diensten/momentopname";
import { leesLijst } from "../../src/lib/diensten/schrijven";
import { leesMap } from "../bestanden";

const wortel = new URL("../../../voorbeelden/diertransport/", import.meta.url);
const alles = leesMap(fileURLToPath(wortel));
const pakket: Bestanden = Object.fromEntries(
  Object.entries(alles).filter(([p]) => !p.startsWith("app/")),
);

const QK = "http://qudt.org/vocab/quantitykind/";
const UNIT = "http://qudt.org/vocab/unit/";
const NORA = "http://www.noraonline.nl/wiki/";
const STROOM = "https://w3id.org/datamodeller/stroomtype#";
const SH = "http://www.w3.org/ns/shacl#";
const DCT = "http://purl.org/dc/terms/";
const DQV = "http://www.w3.org/ns/dqv#";
const QUDT = "http://qudt.org/schema/qudt/";

const store = (tekst: string) => new Store(new Parser().parse(tekst));
const objecten = (s: Store, p: string) =>
  s.getQuads(null, p, null, null).map((q) => q.object.value);
const voorbeeld = store(Object.values(pakket).join("\n"));

describe("keuzelijsten (DM-035)", () => {
  const d = maakDiensten({ opslag: geheugenOpslag() });

  it("de dimensies zijn het volledige NORA-raamwerk (O1, ADR 0013)", async () => {
    const groepen = await d.dimensies();
    expect(groepen.map((g) => g.hoofddimensie.naam)).toEqual([
      "Actualiteit",
      "Begrijpelijkheid",
      "Compleetheid",
      "Consistentie",
      "Juistheid",
      "Plausibiliteit",
      "Precisie",
      "Traceerbaarheid",
      "Validiteit",
    ]);
    expect(groepen.map((g) => g.kwaliteitsattributen.length)).toEqual([
      2, 1, 7, 4, 4, 5, 3, 3, 3,
    ]);
    const juistheid = groepen.find(
      (g) => g.hoofddimensie.id === NORA + "Juistheid",
    );
    expect(juistheid?.kwaliteitsattributen.map((k) => k.naam)).toEqual([
      "Classificatie juistheid",
      "Kwantitatieve juistheid",
      "Positionele juistheid",
      "Thematische juistheid",
    ]);
    const consistentie = groepen.find(
      (g) => g.hoofddimensie.id === NORA + "Consistentie",
    );
    expect(consistentie?.kwaliteitsattributen.map((k) => k.id)).toContain(
      NORA + "Referenti%C3%ABleIntegriteit",
    );
    for (const g of groepen) {
      expect(g.hoofddimensie.id.startsWith(NORA)).toBe(true);
      expect(g.hoofddimensie.uitleg).toBeTruthy();
      for (const k of g.kwaliteitsattributen)
        expect(k.uitleg, k.id).toBeTruthy();
    }
  });

  it("catalogus en voorbeelden verwijzen alleen naar een kwaliteitsattribuut (B25, B32)", async () => {
    const groepen = await d.dimensies();
    const attributen = new Set(
      groepen.flatMap((g) => g.kwaliteitsattributen.map((k) => k.id)),
    );
    const soorten = store(
      Object.values(
        leesMap(
          fileURLToPath(
            new URL("../../../voorbeelden/soorten-controle/", import.meta.url),
          ),
        ),
      ).join("\n"),
    );
    const nodig = new Set([
      ...leesCatalogus().flatMap((k) => k.dimensies),
      ...objecten(voorbeeld, DQV + "inDimension"),
      ...objecten(soorten, DQV + "inDimension"),
    ]);
    expect(nodig.size).toBeGreaterThan(5);
    for (const n of nodig) expect(attributen, n).toContain(n);
  });

  it("grootheden en eenheden dekken het voorbeeld; eenheden per grootheid", async () => {
    const grootheden = (await d.grootheden()).map((g) => g.id);
    for (const g of objecten(voorbeeld, QUDT + "hasQuantityKind"))
      expect(grootheden).toContain(g);
    for (const e of objecten(voorbeeld, QUDT + "unit"))
      expect(
        (await d.eenheden({ grootheid: QK + "Mass" })).map((x) => x.id),
      ).toContain(e);
    expect(
      (await d.eenheden({ grootheid: QK + "Currency" })).map((e) => e.id),
    ).toEqual([UNIT + "CCY_EUR"]);
    expect(await d.eenheden({ grootheid: QK + "Onbekend" })).toEqual([]);
    const alle = await d.eenheden({});
    expect(alle.length).toBeGreaterThan(10);
    expect(alle.find((e) => e.id === UNIT + "KiloGM")?.naam).toBe(
      "kilogram (kg)",
    );
  });

  it("elke eenheid heeft een symbool voor de zinnen (zinnen.ttl)", async () => {
    const zinnen = store(
      readFileSync(
        new URL("../../configuratie/zinnen.ttl", import.meta.url),
        "utf8",
      ),
    );
    for (const e of await d.eenheden({})) {
      expect(
        zinnen.getQuads(
          e.id,
          "http://www.w3.org/2000/01/rdf-schema#label",
          null,
          null,
        ).length,
        e.id,
      ).toBe(1);
    }
  });

  it("waardelijsten komen uit waardelijsten/", async () => {
    const lijsten = await d.waardelijsten();
    expect(lijsten.find((l) => l.id === STROOM)?.naam).toBe("Stroomtype");
  });

  it("een attribuut met een waardelijst krijgt sh:in en dct:source, ook na opnieuw inlezen", async () => {
    const m = maakDiensten({ opslag: geheugenOpslag() });
    await m.nieuweSpecificatie({
      naam: "Proef",
      namespace: "https://example.org/proef#",
    });
    const gv = (
      await m.maakGegevensverzameling({
        naam: "Levering",
        definitie: "Een levering.",
      })
    ).id;
    const id = (
      await m.maakAttribuut({
        naam: "Herkomst",
        definitie: "Langs welke weg het gegeven binnenkomt.",
        gegevensverzameling: gv,
        datatype: "waardelijst",
        waardelijst: STROOM,
        verplicht: true,
        meerdereWaarden: false,
        oordeelBijFout: "Blokkade",
      })
    ).id;
    const spec = specificatieVan(m);
    if (!spec) throw new Error("geen specificatie");
    const def = spec.spec.getSubjects(SH + "path", id, null)[0];
    const begrippen = leesLijst(
      spec.spec,
      spec.spec.getObjects(def ?? null, SH + "in", null)[0],
    ).map((b) => b.value);
    expect(begrippen).toEqual([
      STROOM + "Bericht",
      STROOM + "Deskundigenbeoordeling",
      STROOM + "Opvraging",
    ]);
    expect(
      spec.spec
        .getObjects(def ?? null, DCT + "source", null)
        .map((o) => o.value),
    ).toEqual([STROOM]);

    const terug = await m.leesAttribuut(id);
    expect(terug.invoer.datatype).toBe("waardelijst");
    expect(terug.invoer.waardelijst).toBe(STROOM);

    // Write the package and read it again: same list.
    const n = maakDiensten({ opslag: geheugenOpslag() });
    const kopie = momentopname(spec);
    await n.openPakket(kopie.pakket, kopie.werkbestand);
    const opnieuw = await n.leesAttribuut(id);
    expect(opnieuw.invoer.datatype).toBe("waardelijst");
    expect(opnieuw.invoer.waardelijst).toBe(STROOM);

    // A list the app does not know keeps its concepts when the attribute changes, and is offered.
    const vreemd = "https://example.org/lijst/kleur";
    const s2 = specificatieVan(n);
    if (!s2) throw new Error("geen specificatie");
    const def2 = s2.spec.getSubjects(SH + "path", id, null)[0];
    if (!def2) throw new Error("geen definitie");
    s2.spec.removeQuads(s2.spec.getQuads(def2, DCT + "source", null, null));
    s2.spec.addQuad(
      def2,
      DataFactory.namedNode(DCT + "source"),
      DataFactory.namedNode(vreemd),
    );
    expect((await n.waardelijsten()).map((l) => l.id)).toContain(vreemd);
    await n.wijzigAttribuut(id, {
      ...opnieuw.invoer,
      waardelijst: vreemd,
      naam: "Herkomst van de levering",
    });
    const s3 = specificatieVan(n);
    if (!s3) throw new Error("geen specificatie");
    const def3 = s3.spec.getSubjects(SH + "path", id, null)[0];
    expect(
      leesLijst(s3.spec, s3.spec.getObjects(def3 ?? null, SH + "in", null)[0])
        .length,
    ).toBe(3);
    expect(
      s3.spec
        .getObjects(def3 ?? null, DCT + "source", null)
        .map((o) => o.value),
    ).toEqual([vreemd]);
  });
});
