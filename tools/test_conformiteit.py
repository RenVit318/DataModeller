"""Unit tests for the parts of tools/conformiteit.py that must match the app (DM-039).

Needs rdflib and pyshacl (requirements.txt). The pr-poort job runs the tests in tools/
without them, so there the tests are skipped.
"""

import unittest

try:
    from rdflib import BNode, Graph, Literal, URIRef
    from rdflib.namespace import XSD

    import conformiteit as c
except ImportError as fout:  # pragma: no cover
    raise unittest.SkipTest(f"rdflib of pyshacl ontbreekt: {fout}")

PREFIX = "PREFIX math: <http://www.w3.org/2005/xpath-functions/math#>\n"


def bind(expr):
    rijen = list(Graph().query(PREFIX + f"SELECT ?x WHERE {{ BIND ({expr} AS ?x) }}"))
    return rijen[0][0] if rijen else None


class Rekenfouten(unittest.TestCase):
    def test_niet_uit_te_rekenen_geeft_geen_waarde(self):
        for expr in ["math:sqrt(-1)", "math:log(-1)", "math:log(0)", "math:log10(0)",
                     "math:pow(-8, 0.5)", "math:pow(0, -1)", "math:exp(1000)",
                     'math:sqrt("4")', "math:sqrt(true)", "1.0E0 / 0", "0.0E0 / 0", "1 / 0"]:
            with self.subTest(expr=expr):
                self.assertIsNone(bind(expr))

    def test_coalesce_geeft_de_terugvalwaarde(self):
        for voorwaarde in ["!(math:sqrt(-1) > 10)", "math:sqrt(-1) != 5", "1.0E0 / 0 >= 0"]:
            with self.subTest(voorwaarde=voorwaarde):
                self.assertEqual(bind(f"COALESCE({voorwaarde}, false)"), Literal(False))

    def test_binnen_het_domein_een_double(self):
        self.assertEqual(bind("math:sqrt(4)"), Literal(2.0, datatype=XSD.double))
        self.assertEqual(bind("math:sqrt(0)"), Literal(0.0, datatype=XSD.double))


class Vergelijken(unittest.TestCase):
    def test_getalsleutel(self):
        for lexicaal, sleutel in [("0", "0"), ("-0.0", "0"), ("0.0E0", "0"), ("1000.00", "1e3"),
                                  ("1.0E3", "1e3"), ("+3", "3e0"), ("0.50", "5e-1"),
                                  ("-4.0E0", "-4e0"), ("+INF", "INF"), ("NaN", "NaN"),
                                  ("abc", None), (".", None)]:
            with self.subTest(lexicaal=lexicaal):
                self.assertEqual(c.getalsleutel(lexicaal), sleutel)
        self.assertNotEqual(c.getalsleutel("9007199254740993"), c.getalsleutel("9007199254740992"))

    def test_dubbelen_tellen_mee(self):
        r = (URIRef("https://example.org/#n"), None, None, None, None, Literal(1))
        self.assertNotEqual(c.normaliseer([r, r]), c.normaliseer([r]))

    def test_lege_knopen_zijn_gelijk(self):
        self.assertEqual(c.normaliseer([(BNode(), Literal(1))]), c.normaliseer([(BNode(), Literal(1))]))

    def test_getallen_op_waarde(self):
        self.assertEqual(c.termsleutel(Literal("1000.0", datatype=XSD.decimal)),
                         c.termsleutel(Literal("1E3", datatype=XSD.double)))
        self.assertNotEqual(c.termsleutel(Literal("1")), c.termsleutel(Literal(1)))


if __name__ == "__main__":
    unittest.main()
