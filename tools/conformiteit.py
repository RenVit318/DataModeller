"""Referentierunner voor testgevallen in het manifestformaat van de W3C SHACL-testsuite.

Gebruik:  python tools/conformiteit.py voorbeelden/diertransport/tests/manifest.ttl

Werking per testgeval:
1. laad de datagraaf (sht:dataGraph) en de shapesgraaf (sht:shapesGraph), met owl:imports;
2. voer de regels (sh:rule, SHACL-AF) uit en valideer, met pySHACL (advanced=True);
3. vergelijk het rapport met mf:result op sh:conforms en per resultaat op
   focusNode, resultPath, resultSeverity, sourceShape, sourceConstraintComponent en value.

De math:-functies uit XPath worden geregistreerd, zodat formules met machten, wortels en
logaritmen ook in deze referentie-engine werken.
"""

import math
import sys
from pathlib import Path

from pyshacl import validate
from rdflib import Graph, Literal, Namespace, URIRef
from rdflib.collection import Collection
from rdflib.namespace import OWL, RDF, XSD
from rdflib.plugins.sparql.operators import register_custom_function

SH = Namespace("http://www.w3.org/ns/shacl#")
MF = Namespace("http://www.w3.org/2001/sw/DataAccess/tests/test-manifest#")
SHT = Namespace("http://www.w3.org/ns/shacl-test#")
MATH = Namespace("http://www.w3.org/2005/xpath-functions/math#")


def _dbl(fn):
    def wrapped(*args):
        return Literal(fn(*[float(a) for a in args]), datatype=XSD.double)
    return wrapped


for naam, fn in {
    "pow": math.pow, "sqrt": math.sqrt, "exp": math.exp, "exp10": lambda x: 10 ** x,
    "log": math.log, "log10": math.log10, "sin": math.sin, "cos": math.cos,
    "tan": math.tan, "asin": math.asin, "acos": math.acos, "atan": math.atan,
    "atan2": math.atan2,
}.items():
    register_custom_function(MATH[naam], _dbl(fn))
register_custom_function(MATH["pi"], lambda: Literal(math.pi, datatype=XSD.double))


def laad(iri, gezien=None):
    """Laad een Turtle-bestand en volg owl:imports (relatieve bestanden)."""
    gezien = gezien if gezien is not None else set()
    pad = Path(str(iri).removeprefix("file://"))
    if pad in gezien:
        return Graph()
    gezien.add(pad)
    g = Graph()
    g.parse(pad, format="turtle", publicID=pad.resolve().as_uri())
    for imp in list(g.objects(None, OWL.imports)):
        g += laad(imp, gezien)
    return g


def sleutels(rapport, wortel):
    resultaten = set()
    for r in rapport.objects(wortel, SH.result):
        resultaten.add(tuple(rapport.value(r, p) for p in (
            SH.focusNode, SH.resultPath, SH.resultSeverity, SH.sourceShape,
            SH.sourceConstraintComponent, SH.value)))
    return resultaten


def normaliseer(resultaten):
    """Vergelijk literals op waarde (0 en "0"^^xsd:integer, 20000.0 en 20000.00)."""
    uit = set()
    for t in resultaten:
        uit.add(tuple(x.toPython() if isinstance(x, Literal) else x for x in t))
    return uit


def main(manifestpad):
    manifestpad = Path(manifestpad).resolve()
    m = Graph()
    m.parse(manifestpad, format="turtle", publicID=manifestpad.as_uri())
    wortel = next(m.subjects(RDF.type, MF.Manifest))
    lijst = Collection(m, m.value(wortel, MF.entries))
    fouten = 0
    for test in lijst:
        actie = m.value(test, MF.action)
        data = laad(m.value(actie, SHT.dataGraph))
        shapes = laad(m.value(actie, SHT.shapesGraph))
        verwacht = m.value(test, MF.result)
        conform, rapport, _ = validate(data, shacl_graph=shapes, advanced=True,
                                       allow_warnings=False)
        rwortel = next(rapport.subjects(RDF.type, SH.ValidationReport))
        ok = (bool(m.value(verwacht, SH.conforms).toPython()) == bool(conform)
              and normaliseer(sleutels(m, verwacht)) == normaliseer(sleutels(rapport, rwortel)))
        naam = str(test).split("#")[-1]
        print(f"{'OK  ' if ok else 'FOUT'} {naam}")
        if not ok:
            fouten += 1
            print("     verwacht:", normaliseer(sleutels(m, verwacht)))
            print("     gekregen:", normaliseer(sleutels(rapport, rwortel)))
    print(f"\n{len(lijst) - fouten} van {len(lijst)} testgevallen zoals verwacht")
    return 1 if fouten else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
