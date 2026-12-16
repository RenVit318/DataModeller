"""Check the app configuration (DM-004, ADR 0004) against the reference example.

Usage:  python tools/configuratie.py

Three checks, all must pass:
1. Metashapes: the cases in app/configuratie/tests/manifest.ttl (W3C SHACL test manifest
   format). Data graph = the specification plus the analysis facts (dm:leest, dm:berekent)
   that this script derives from the SPARQL of requirements and rules. Expected reports are
   compared like tools/conformiteit.py does.
2. Templates: the Mustache templates in sjablonen.ttl, filled with the values of the example,
   give exactly the SPARQL literals in voorbeelden/diertransport.
3. Catalogue: every requirement in the example is recognised as exactly one kind of check.

Output is Dutch, like tools/conformiteit.py.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

from pyshacl import validate
from rdflib import Graph, Namespace, URIRef, Variable
from rdflib.collection import Collection
from rdflib.namespace import RDF
from rdflib.plugins.sparql import prepareQuery

sys.path.insert(0, str(Path(__file__).resolve().parent))
from conformiteit import MF, SHT, laad, normaliseer, sleutels  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
CONFIG = ROOT / "app" / "configuratie"
VOORBEELD = ROOT / "voorbeelden" / "diertransport"

SH = Namespace("http://www.w3.org/ns/shacl#")
DM = Namespace("https://w3id.org/datamodeller#")
DQV = Namespace("http://www.w3.org/ns/dqv#")
DCT = Namespace("http://purl.org/dc/terms/")
SKOS = Namespace("http://www.w3.org/2004/02/skos/core#")
SOORT = Namespace("https://w3id.org/datamodeller/soort-controle#")
SJABLOON = Namespace("https://w3id.org/datamodeller/sjabloon#")
THIS = Variable("this")


# --- 1. Analysis facts ---------------------------------------------------------------------

def _prefixes(g: Graph, node) -> dict[str, str]:
    ns = {}
    for decl_node in g.objects(node, SH.prefixes):
        for decl in g.objects(decl_node, SH.declare):
            ns[str(g.value(decl, SH.prefix))] = str(g.value(decl, SH.namespace))
    return ns


def _triples(algebra) -> list[tuple]:
    """All triple patterns in a query algebra, including those inside (NOT) EXISTS."""
    found = []
    if isinstance(algebra, dict):
        if "triples" in algebra and isinstance(algebra["triples"], list):
            found.extend(algebra["triples"])
        for value in algebra.values():
            found.extend(_triples(value))
    elif isinstance(algebra, (list, tuple)) and not (
            len(algebra) == 3 and all(not isinstance(x, (dict, list, tuple)) for x in algebra)):
        for value in algebra:
            found.extend(_triples(value))
    return found


def _on_this(triples) -> set[URIRef]:
    return {p for s, p, o in triples if s == THIS and isinstance(p, URIRef)}


def analyse(g: Graph) -> Graph:
    """Derive dm:leest and dm:berekent from sh:select and sh:construct (PSA B7)."""
    facts = Graph()
    for shape, constraint in g.subject_objects(SH.sparql):
        text = g.value(constraint, SH.select)
        if text is None:
            continue
        q = prepareQuery(str(text), initNs=_prefixes(g, constraint))
        for p in _on_this(_triples(q.algebra)):
            facts.add((shape, DM.leest, p))
    for rule in g.subjects(RDF.type, SH.SPARQLRule):
        text = g.value(rule, SH.construct)
        q = prepareQuery(str(text), initNs=_prefixes(g, rule))
        for p in _on_this(q.algebra["template"]):
            facts.add((rule, DM.berekent, p))
        for p in _on_this(_triples(q.algebra["p"])):
            facts.add((rule, DM.leest, p))
    return facts


def metashapes() -> int:
    manifest_path = CONFIG / "tests" / "manifest.ttl"
    m = Graph()
    m.parse(manifest_path, format="turtle", publicID=manifest_path.as_uri())
    root = next(m.subjects(RDF.type, MF.Manifest))
    entries = list(Collection(m, m.value(root, MF.entries)))
    errors = 0
    for test in entries:
        action = m.value(test, MF.action)
        data = laad(m.value(action, SHT.dataGraph))
        data += analyse(data)
        shapes = laad(m.value(action, SHT.shapesGraph))
        expected = m.value(test, MF.result)
        conforms, report, _ = validate(data, shacl_graph=shapes, allow_warnings=False)
        rroot = next(report.subjects(RDF.type, SH.ValidationReport))
        want, got = normaliseer(sleutels(m, expected)), normaliseer(sleutels(report, rroot))
        ok = bool(m.value(expected, SH.conforms).toPython()) == bool(conforms) and want == got
        print(f"{'OK  ' if ok else 'FOUT'} {str(test).split('#')[-1]}")
        if not ok:
            errors += 1
            for t in sorted(want - got, key=str):
                print("     ontbreekt:", t)
            for t in sorted(got - want, key=str):
                print("     extra:    ", t)
    print(f"{len(entries) - errors} van {len(entries)} metashape-testgevallen zoals verwacht\n")
    return errors


# --- 2. Templates ----------------------------------------------------------------------------

_STANDALONE = re.compile(r"^[ \t]*(\{\{[#^/][^}]+\}\})[ \t]*\n", re.M)
_TAG = re.compile(r"\{\{([#^/]?)\s*([\w.]+)\s*\}\}")


def render(template: str, context: dict) -> str:
    """Render the Mustache subset of ADR 0004: variables (no escaping), sections, inverted."""
    template = _STANDALONE.sub(r"\1", template)

    def lookup(stack, name):
        for ctx in reversed(stack):
            if isinstance(ctx, dict) and name in ctx:
                return ctx[name]
        raise KeyError(f"onbekende sjabloonwaarde: {name}")

    def run(text: str, stack: list) -> str:
        out, pos = [], 0
        while (m := _TAG.search(text, pos)):
            out.append(text[pos:m.start()])
            kind, name = m.group(1), m.group(2)
            if kind == "":
                out.append(str(lookup(stack, name)))
                pos = m.end()
                continue
            if kind == "/":
                raise ValueError(f"losse sluittag: {name}")
            depth, scan = 1, m.end()
            while depth:
                inner = _TAG.search(text, scan)
                if inner is None:
                    raise ValueError(f"sectie niet gesloten: {name}")
                if inner.group(2) == name and inner.group(1) in "#^" and inner.group(1):
                    depth += 1
                elif inner.group(2) == name and inner.group(1) == "/":
                    depth -= 1
                scan = inner.end()
            body = text[m.end():inner.start()]
            value = lookup(stack, name)
            items = value if isinstance(value, list) else ([value] if value else [])
            if kind == "#":
                for item in items:
                    out.append(run(body, stack + [item]))
            elif not items:
                out.append(run(body, stack))
            pos = scan
        out.append(text[pos:])
        return "".join(out)

    return run(template, [context])


def _items(*pairs):
    return [{"iri": iri, "variabele": var, "eerste": i == 0, "laatste": i == len(pairs) - 1}
            for i, (iri, var) in enumerate(pairs)]


# Values the generator would pass for the example (formula translation per Vocabulaire 4.2).
# A file name without a folder is in the reference example; soorten-controle/... is the test
# suite of DM-015, used for a condition on the tested attribute itself (DM-030).
TEMPLATE_CASES = [
    ("consistentiecontrole", "shapes.ttl", "eis-gewicht-per-dier", {
        "getoetst": False,
        "gebruikt": _items(("ex:gemiddeld_gewicht_per_dier", "gemiddeld_gewicht_per_dier")),
        "voorwaarde": "?gemiddeld_gewicht_per_dier <= 1000"}),
    ("consistentiecontrole", "soorten-controle/shapes.ttl", "eis-aantallen-sluiten", {
        "getoetst": "aantal_dieren",
        "gebruikt": _items(("ex:aantal_gezond", "aantal_gezond"), ("ex:aantal_ziek", "aantal_ziek")),
        "voorwaarde": "?aantal_gezond + ?aantal_ziek = ?aantal_dieren"}),
    ("referentiecontrole", "shapes-extern.ttl", "eis-diernummer-bestaat", {
        "opgevraagd": "ex:dier_bestaat_in_register"}),
    ("afleidingsregel", "shapes.ttl", "afl-gemiddeld-gewicht", {
        "berekend_iri": "ex:gemiddeld_gewicht_per_dier",
        "berekend_variabele": "gemiddeld_gewicht_per_dier",
        "gelezen": _items(("ex:totaalgewicht", "totaalgewicht"),
                          ("ex:aantal_dieren", "aantal_dieren")),
        "formule": "?totaalgewicht / ?aantal_dieren"}),
]


# Known differences between template and literal, with the work package that removes them.
# DM-033 puts the condition in FILTER (!COALESCE(..., false)) (Vocabulaire 3.1, DM-029) in the
# template and in the reference example; then this must be empty.
KNOWN_DIFFERENCES = {"eis-aantallen-sluiten": "DM-033: FILTER zonder COALESCE in het sjabloon"}


def templates() -> int:
    sj = Graph().parse(CONFIG / "sjablonen.ttl")
    errors = 0
    for name, file, subject, values in TEMPLATE_CASES:
        folder, _, base = file.rpartition("/")
        root = VOORBEELD.parent / folder if folder else VOORBEELD
        ex = Namespace(f"https://example.org/{root.name}#")
        g = Graph().parse(root / base)
        node = ex[subject]
        literal = g.value(node, SH.construct) or g.value(g.value(node, SH.sparql), SH.select)
        out = render(str(sj.value(SJABLOON[name], RDF.value)), values)
        ok = out == str(literal)
        if not ok and subject in KNOWN_DIFFERENCES:
            print(f"BEKEND sjabloon {name} geeft {file} {subject}: {KNOWN_DIFFERENCES[subject]}")
            continue
        if ok and subject in KNOWN_DIFFERENCES:
            errors += 1
            print(f"FOUT sjabloon {name} geeft {file} {subject}, maar staat nog bij KNOWN_DIFFERENCES")
            continue
        print(f"{'OK  ' if ok else 'FOUT'} sjabloon {name} geeft {file} {subject}")
        if not ok:
            errors += 1
            print("     verwacht:", repr(str(literal)))
            print("     gekregen:", repr(out))
    print(f"{len(TEMPLATE_CASES) - errors} van {len(TEMPLATE_CASES)} sjablonen zoals verwacht\n")
    return errors


# --- 3. Catalogue ----------------------------------------------------------------------------

EXPECTED_KIND = {
    "eis-aantal-dieren": SOORT.Bereikcontrole,
    "eis-gewicht-per-dier": SOORT.Consistentiecontrole,
    "eis-diernummer-bestaat": SOORT.Referentiecontrole,
}


def recognise(spec: Graph, cat: Graph, eis) -> set:
    """Kinds of check that fit a requirement: by constraint and by the type of its stream."""
    stream_types = {spec.value(stroom, DCT.type)
                    for stroom, shape in spec.subject_objects(DCT.conformsTo)
                    if (shape, SH.property, eis) in spec}
    has_sparql = (eis, SH.sparql, None) in spec
    params = set(spec.predicates(eis, None))
    kinds = set()
    for kind in cat.objects(SOORT.PoC, SKOS.member):
        if not stream_types & set(cat.objects(kind, DM.stroomtype)):
            continue
        components = set(cat.objects(kind, DM.constraintComponent))
        if has_sparql:
            if SH.SPARQLConstraintComponent in components:
                kinds.add(kind)
        elif params & {cat.value(p, SH.path) for p in cat.objects(kind, SH.parameter)}:
            kinds.add(kind)
    return kinds


def catalogue() -> int:
    cat = Graph().parse(CONFIG / "soorten-controle.ttl")
    spec = laad((CONFIG / "tests" / "diertransport.ttl").as_uri())
    errors = 0
    eisen = sorted(spec.subjects(RDF.type, DQV.Metric))
    for eis in eisen:
        name = str(eis).split("#")[-1]
        kinds = recognise(spec, cat, eis)
        ok = kinds == {EXPECTED_KIND.get(name)}
        label = ", ".join(str(cat.value(k, SKOS.prefLabel)) for k in kinds) or "geen"
        print(f"{'OK  ' if ok else 'FOUT'} {name}: {label}")
        errors += not ok
    for kind in cat.objects(SOORT.PoC, SKOS.member):
        missing = [str(p).split("#")[-1] for p in (SKOS.prefLabel, SKOS.definition,
                                                   DM.constraintComponent, DM.standaardDimensie)
                   if cat.value(kind, p) is None]
        if missing:
            errors += 1
            print(f"FOUT {str(kind).split('#')[-1]} mist {', '.join(missing)}")
    print(f"{len(eisen)} eisen herkend, catalogus {'compleet' if not errors else 'onvolledig'}\n")
    return errors


def main() -> int:
    errors = metashapes() + templates() + catalogue()
    print("Alles zoals verwacht" if not errors else f"{errors} fout(en)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
