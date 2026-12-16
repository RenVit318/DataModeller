"""Unit tests for tools/pr_poort.py. Run: python -m unittest discover -s tools -p 'test_*.py'"""

import unittest

from pr_poort import ChangedFile, evaluate

OVERDRACHT = """Beschrijving.

## Overdracht
Rol: kernontwikkelaar
Werkpakket: DM-005
Status: {status}
Getoetst: unittests
Open: niets
Voor: tester — review
"""


def body(status="klaar"):
    return OVERDRACHT.format(status=status)


def f(path, status="M", added=10, deleted=0):
    return ChangedFile(path, status, added, deleted)


class Format(unittest.TestCase):
    def test_routine(self):
        r = evaluate("DM-005: parser", body(), [], "RenVit318", [f("app/src/parser.ts")])
        self.assertEqual(r.outcome, "routine")

    def test_missing_overdracht(self):
        r = evaluate("DM-005: parser", "Geen blok", [], "RenVit318", [f("app/src/a.ts")])
        self.assertEqual(r.outcome, "fout")

    def test_missing_werkpakket(self):
        b = body().replace("Werkpakket: DM-005", "Werkpakket: geen")
        self.assertEqual(evaluate("t", b, [], "x", [f("a.ts")]).outcome, "fout")

    def test_two_werkpakketten(self):
        b = body().replace("DM-005", "DM-005, DM-006")
        self.assertEqual(evaluate("t", b, [], "x", [f("a.ts")]).outcome, "fout")

    def test_status_deels_is_routine(self):
        self.assertEqual(evaluate("t", body("deels"), [], "x", [f("a.ts")]).outcome, "routine")

    def test_status_geblokkeerd_needs_review(self):
        self.assertEqual(evaluate("t", body("geblokkeerd"), [], "x", [f("a.ts")]).outcome,
                         "review")

    def test_unknown_status(self):
        self.assertEqual(evaluate("t", body("bijna"), [], "x", [f("a.ts")]).outcome, "fout")

    def test_bot_needs_no_overdracht(self):
        r = evaluate("Bump x", "", [], "dependabot[bot]", [f("app/src/a.ts")])
        self.assertEqual(r.outcome, "routine")

    def test_bot_version_bumps_are_routine(self):
        r = evaluate("Bump actions", "", [], "dependabot[bot]",
                     [f(".github/workflows/app.yml"), f("requirements.txt")])
        self.assertEqual(r.outcome, "routine")


class Spec(unittest.TestCase):
    def test_voorstel_needs_review(self):
        r = evaluate("Voorstel: B30", body(), [], "x", [f("docs/PSA.md")])
        self.assertEqual(r.outcome, "review")

    def test_spec_without_voorstel_title(self):
        r = evaluate("DM-016: iri's", body(), [], "x", [f("docs/Vocabulaire.md")])
        self.assertEqual(r.outcome, "fout")

    def test_spec_with_code(self):
        r = evaluate("Voorstel: x", body(), [APPROVAL], "x",
                     [f("docs/PSA.md"), f("app/src/a.ts")])
        self.assertEqual(r.outcome, "fout")

    def test_spec_with_label(self):
        r = evaluate("Voorstel: x", body(), [APPROVAL], "x", [f("docs/PSA.md")])
        self.assertEqual(r.outcome, "akkoord")


class Risk(unittest.TestCase):
    def test_sensitive_paths(self):
        for p in [".github/workflows/x.yml", "CLAUDE.md", ".claude/agents/tester.md",
                  "tools/conformiteit.py", "voorbeelden/diertransport/shapes.ttl",
                  "waardelijsten/x.ttl", "requirements.txt"]:
            with self.subTest(p):
                self.assertEqual(evaluate("t", body(), [], "x", [f(p)]).outcome, "review")

    def test_adr_and_backlog_are_routine(self):
        r = evaluate("t", body(), [], "x", [f("docs/adr/0003-x.md"), f("docs/BACKLOG.md")])
        self.assertEqual(r.outcome, "routine")

    def test_app_dependencies_and_deletions_are_routine(self):
        r = evaluate("t", body(), [], "x",
                     [f("app/package.json"), f("app/src/old.ts", "D", 0, 5)])
        self.assertEqual(r.outcome, "routine")

    def test_size_limit(self):
        r = evaluate("t", body(), [], "x", [f("app/src/a.ts", added=3001)])
        self.assertEqual(r.outcome, "review")
        r = evaluate("t", body(), [], "x", [f("app/src/a.ts", added=2000)])
        self.assertEqual(r.outcome, "routine")
        r = evaluate("t", body(), [], "x", [f("app/src/a.ts", added=3001)])
        self.assertEqual(r.outcome, "review")

    def test_lockfile_not_counted(self):
        r = evaluate("t", body(), [], "x",
                     [f("spikes/x/package-lock.json", "A", 6000), f("spikes/x/a.ts", "A", 50)])
        self.assertEqual(r.outcome, "routine")

    def test_label_approves_risk_not_errors(self):
        self.assertEqual(evaluate("t", body(), [APPROVAL], "x", [f("CLAUDE.md")]).outcome,
                         "akkoord")
        self.assertEqual(evaluate("t", "", [APPROVAL], "x", [f("a.ts")]).outcome, "fout")


APPROVAL = "akkoord-rens"

if __name__ == "__main__":
    unittest.main()
