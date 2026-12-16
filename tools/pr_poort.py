"""PR gate: decides whether a pull request may merge without the product owner.

Outcomes:
  routine  - format is fine and nothing needs the product owner; auto-merge may proceed
  akkoord  - needs the product owner, and the label 'akkoord-rens' is present
  review   - needs the product owner (exit code 2)
  fout     - the PR breaks a working agreement and must be fixed (exit code 1)

The rules mirror CLAUDE.md and docs/adr/0002-mergeregels.md. Messages are Dutch (UI text).

Usage in CI: python tools/pr_poort.py --event "$GITHUB_EVENT_PATH" --base BASE --head HEAD
"""

from __future__ import annotations

import argparse
import fnmatch
import json
import os
import re
import subprocess
import sys
from dataclasses import dataclass, field

APPROVAL_LABEL = "akkoord-rens"
BOT_AUTHORS = {"dependabot[bot]"}
MAX_CHANGED_LINES = 1000

SPEC_DOCS = {"docs/PSA.md", "docs/Vocabulaire.md"}

# Paths whose change always needs the product owner, with the reason shown in the check.
SENSITIVE_PATHS = [
    ("docs/PSA.md", "wijzigt de PSA"),
    ("docs/Vocabulaire.md", "wijzigt het Vocabulaire"),
    ("CLAUDE.md", "wijzigt de werkafspraken (CLAUDE.md)"),
    (".claude/*", "wijzigt een rolbeschrijving of agentinstelling"),
    (".github/*", "wijzigt CI, mergeregels of repo-instellingen"),
    ("tools/conformiteit.py", "wijzigt de referentie-engine"),
    ("tools/pr_poort.py", "wijzigt de PR-poort zelf"),
    ("requirements.txt", "wijzigt de versies van de referentie-engine"),
    ("voorbeelden/*", "wijzigt het referentievoorbeeld"),
    ("waardelijsten/*", "wijzigt een gepubliceerde waardelijst"),
    ("app/package.json", "wijzigt afhankelijkheden van de app"),
]

# Generated files that do not count towards the size limit.
IGNORED_FOR_SIZE = ["*package-lock.json", "*pnpm-lock.yaml", "*yarn.lock"]


@dataclass
class ChangedFile:
    path: str
    status: str  # A, M, D, R...
    added: int = 0
    deleted: int = 0


@dataclass
class Result:
    errors: list[str] = field(default_factory=list)
    reasons: list[str] = field(default_factory=list)
    approved: bool = False

    @property
    def outcome(self) -> str:
        if self.errors:
            return "fout"
        if self.reasons:
            return "akkoord" if self.approved else "review"
        return "routine"


def _match(path: str, pattern: str) -> bool:
    return path == pattern or fnmatch.fnmatch(path, pattern)


def evaluate(title: str, body: str, labels: list[str], author: str,
             files: list[ChangedFile]) -> Result:
    res = Result(approved=APPROVAL_LABEL in labels)
    body = body or ""
    title = title or ""
    is_bot = author in BOT_AUTHORS
    is_voorstel = title.strip().lower().startswith("voorstel:")
    paths = [f.path for f in files]

    # 1. Handover block (CLAUDE.md, "Pull requests").
    if not is_bot:
        if not re.search(r"^##\s+Overdracht\s*$", body, re.M):
            res.errors.append("De beschrijving mist het blok '## Overdracht' (zie CLAUDE.md).")
        else:
            block = body[re.search(r"^##\s+Overdracht\s*$", body, re.M).end():]
            wp = re.search(r"^Werkpakket:\s*(.+)$", block, re.M)
            status = re.search(r"^Status:\s*(\S+)", block, re.M)
            if not wp or not re.search(r"DM-\d{3}", wp.group(1)):
                res.errors.append("Het overdrachtsblok noemt geen werkpakket (Werkpakket: DM-nnn).")
            elif len(set(re.findall(r"DM-\d{3}", wp.group(1)))) > 1:
                res.errors.append("Eén werkpakket per pull request: het overdrachtsblok noemt er meer.")
            if not status:
                res.errors.append("Het overdrachtsblok mist 'Status: klaar | deels | geblokkeerd'.")
            elif status.group(1).lower() not in {"klaar", "deels", "geblokkeerd"}:
                res.errors.append(f"Onbekende status '{status.group(1)}' in het overdrachtsblok.")
            elif status.group(1).lower() != "klaar":
                res.reasons.append(f"Status is '{status.group(1).lower()}', niet 'klaar'.")

    # 2. Specification documents only in their own 'Voorstel:' PR, never with code.
    spec_changed = [p for p in paths if p in SPEC_DOCS]
    if spec_changed:
        if not is_voorstel:
            res.errors.append("PSA of Vocabulaire gewijzigd: de titel moet beginnen met 'Voorstel:'.")
        others = [p for p in paths if not p.startswith("docs/")]
        if others:
            res.errors.append("PSA of Vocabulaire gewijzigd samen met bestanden buiten docs/: "
                              + ", ".join(sorted(others)[:5]))
    if is_voorstel:
        res.reasons.append("Voorstel aan de producteigenaar.")

    # 3. Sensitive paths.
    for pattern, reason in SENSITIVE_PATHS:
        hits = [p for p in paths if _match(p, pattern)]
        if hits and reason not in res.reasons:
            res.reasons.append(f"{reason[0].upper()}{reason[1:]}: {', '.join(sorted(hits)[:3])}"
                               + (" ..." if len(hits) > 3 else ""))

    # 4. Deletions.
    deleted = [f.path for f in files if f.status.startswith("D")]
    if deleted:
        res.reasons.append("Verwijdert bestanden: " + ", ".join(sorted(deleted)[:3])
                           + (" ..." if len(deleted) > 3 else ""))

    # 5. Size.
    size = sum(f.added + f.deleted for f in files
               if not any(_match(f.path, p) for p in IGNORED_FOR_SIZE))
    if size > MAX_CHANGED_LINES:
        res.reasons.append(f"Groot: {size} gewijzigde regels (grens {MAX_CHANGED_LINES}, "
                           "lockbestanden niet meegeteld).")

    return res


def changed_files(base: str, head: str) -> list[ChangedFile]:
    def git(*args: str) -> str:
        return subprocess.run(["git", *args], check=True, capture_output=True, text=True).stdout

    files: dict[str, ChangedFile] = {}
    for line in git("diff", "--name-status", "--no-renames", f"{base}...{head}").splitlines():
        status, path = line.split("\t", 1)
        files[path] = ChangedFile(path, status)
    for line in git("diff", "--numstat", "--no-renames", f"{base}...{head}").splitlines():
        added, deleted, path = line.split("\t", 2)
        if path in files and added != "-":
            files[path].added, files[path].deleted = int(added), int(deleted)
    return list(files.values())


def report(res: Result) -> str:
    head = {
        "routine": "Routine: mag automatisch mergen zodra de andere controles groen zijn.",
        "akkoord": f"Vraagt de producteigenaar, en het label '{APPROVAL_LABEL}' staat erop.",
        "review": f"Wacht op Rens. Bekijk de pull request en zet het label '{APPROVAL_LABEL}' "
                  "erop om te mergen, of merge zelf.",
        "fout": "Voldoet niet aan de werkafspraken. Herstel de pull request.",
    }[res.outcome]
    lines = ["## PR-poort", "", f"**{head}**", ""]
    if res.errors:
        lines += ["Te herstellen:", *[f"- {e}" for e in res.errors], ""]
    if res.reasons:
        lines += ["Waarom Rens kijkt:", *[f"- {r}" for r in res.reasons], ""]
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--event", required=True, help="path to the GitHub pull_request event JSON")
    ap.add_argument("--base", required=True)
    ap.add_argument("--head", required=True)
    args = ap.parse_args(argv)

    with open(args.event, encoding="utf-8") as fh:
        pr = json.load(fh)["pull_request"]
    res = evaluate(pr.get("title", ""), pr.get("body") or "",
                   [lb["name"] for lb in pr.get("labels", [])],
                   pr.get("user", {}).get("login", ""),
                   changed_files(args.base, args.head))

    text = report(res)
    print(text)
    for var, content in (("GITHUB_STEP_SUMMARY", text + "\n"),
                         ("GITHUB_OUTPUT", f"uitkomst={res.outcome}\n")):
        if os.environ.get(var):
            with open(os.environ[var], "a", encoding="utf-8") as fh:
                fh.write(content)
    return {"routine": 0, "akkoord": 0, "review": 2, "fout": 1}[res.outcome]


if __name__ == "__main__":
    sys.exit(main())
