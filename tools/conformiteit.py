"""Referentierunner voor testgevallen in het manifestformaat van de W3C SHACL-testsuite.

Gebruik:  python tools/conformiteit.py voorbeelden/diertransport/tests/manifest.ttl

Werking per testgeval:
1. laad de datagraaf (sht:dataGraph) en de shapesgraaf (sht:shapesGraph), met owl:imports;
2. voer de regels (sh:rule, SHACL-AF) uit en valideer, met pySHACL (advanced=True);
3. vergelijk het rapport met mf:result op sh:conforms en per resultaat op
   focusNode, resultPath, resultSeverity, sourceShape, sourceConstraintComponent en value.

De math:-functies uit XPath worden geregistreerd, zodat formules met machten, wortels en
logaritmen ook in deze referentie-engine werken. Buiten hun domein (wortel of logaritme van een
negatief getal, log(0)) of met een uitkomst die geen eindig getal is, geven ze een SPARQL-fout,
net als delen door nul: de uitdrukking is dan niet uit te rekenen (Vocabulaire 3.1). De app doet
hetzelfde (app/src/lib/kern/sparql.ts).

Resultaten worden vergeleken zoals de app dat doet (app/src/lib/kern/manifest.ts): als lijst,
dus een dubbel resultaat telt mee; getallen op hun exacte decimale waarde (0, "0"^^xsd:integer en
0.0E0 zijn gelijk); elke lege knoop is gelijk aan elke andere.
"""

import json
import math
import re
import sys
from pathlib import Path

from pyshacl import validate
from rdflib import BNode, Graph, Literal, Namespace, URIRef
from rdflib.collection import Collection
from rdflib.namespace import OWL, RDF, XSD
from rdflib.plugins.sparql.operators import register_custom_function
from rdflib.plugins.sparql.sparql import SPARQLError

SH = Namespace("http://www.w3.org/ns/shacl#")
MF = Namespace("http://www.w3.org/2001/sw/DataAccess/tests/test-manifest#")
SHT = Namespace("http://www.w3.org/ns/shacl-test#")
MATH = Namespace("http://www.w3.org/2005/xpath-functions/math#")


# Numeric XSD datatypes, as NUMERIEK in app/src/lib/kern/namen.ts.
NUMERIEK = re.compile(r"^(integer|decimal|double|float|int|long|short|byte|nonNegativeInteger"
                      r"|positiveInteger|nonPositiveInteger|negativeInteger|unsigned\w+)$")


def _numeriek(term):
    return (isinstance(term, Literal) and term.datatype is not None
            and str(term.datatype).startswith(str(XSD))
            and NUMERIEK.match(str(term.datatype)[len(str(XSD)):]) is not None)


def _getal(term):
    if not _numeriek(term):
        raise SPARQLError(f"math: geen getal: {term!r}")
    try:
        return float(str(term))
    except ValueError as fout:
        raise SPARQLError(f"math: geen getal: {term!r}") from fout


def _dbl(fn):
    """A math: function that fails, as a SPARQL error, when the result is not a finite number."""
    def wrapped(*args):
        getallen = [_getal(a) for a in args]
        try:
            uitkomst = fn(*getallen)
        except (ValueError, OverflowError, ZeroDivisionError) as fout:
            raise SPARQLError(f"math: niet uit te rekenen: {fout}") from fout
        if not math.isfinite(uitkomst):
            raise SPARQLError("math: niet uit te rekenen")
        return Literal(uitkomst, datatype=XSD.double)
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
    resultaten = []
    for r in rapport.objects(wortel, SH.result):
        resultaten.append(tuple(rapport.value(r, p) for p in (
            SH.focusNode, SH.resultPath, SH.resultSeverity, SH.sourceShape,
            SH.sourceConstraintComponent, SH.value)))
    return resultaten


GETAL = re.compile(r"^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$")


def getalsleutel(lexicaal):
    """Exact decimal value of a numeric lexical form, as getalSleutel in the app."""
    tekst = lexicaal.strip()
    if tekst in ("INF", "+INF", "-INF", "NaN"):
        return tekst.lstrip("+")
    m = GETAL.match(tekst)
    if not m or not (m.group(2) or m.group(3)):
        return None
    teken, geheel, breuk, exp = m.group(1), m.group(2), m.group(3) or "", m.group(4) or "0"
    cijfers = (geheel + breuk).lstrip("0")
    exponent = int(exp) - len(breuk)
    if not cijfers:
        return "0"
    stripped = cijfers.rstrip("0")
    exponent += len(cijfers) - len(stripped)
    return f"{'-' if teken == '-' else ''}{stripped}e{exponent}"


def termsleutel(term):
    """Key of one field of a result, as normaliseer in app/src/lib/kern/manifest.ts."""
    if term is None:
        return "-"
    if isinstance(term, BNode):
        return "_:"
    if not isinstance(term, Literal):
        return f"<{term}>"
    datatype = str(term.datatype) if term.datatype else (
        str(RDF.langString) if term.language else str(XSD.string))
    if _numeriek(term):
        sleutel = getalsleutel(str(term))
        if sleutel is not None:
            return f"num:{sleutel}"
    if datatype == str(XSD.boolean):
        return f"bool:{str(term) in ('true', '1')}".lower()
    return f"lit:{json.dumps(str(term), ensure_ascii=False)}@{term.language or ''}^^{datatype}"


def normaliseer(resultaten):
    """Results as a sorted list of keys: duplicates count, literals by value."""
    return sorted(" | ".join(termsleutel(x) for x in t) for t in resultaten)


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
