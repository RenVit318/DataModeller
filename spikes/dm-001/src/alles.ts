// All DM-001 checks, shared by the Node and the browser runner.
import { runManifest, selectOne, type CaseResult, type Files, type SparqlMode } from './kern.js';

export interface Run { label: string; expectAllOk: boolean; results: CaseResult[] }
export interface Summary { runs: Run[]; math: { expr: string; got: string; want: number; ok: boolean }[]; ok: boolean }

/** Mutation: the reference example without sh:condition on the derivation rule. */
function withoutCondition(files: Files): Files {
  const path = 'diertransport/shapes.ttl';
  const before = files[path]!;
  const after = before.replace(/\n\s*sh:condition [^;]+;/, '');
  if (after === before) throw new Error('Mutatie niet toegepast');
  return { ...files, [path]: after };
}

/** Reference values computed with Python's math module (tools/conformiteit.py). */
const MATH_CASES: [string, number][] = [
  ['math:pow(2, 10)', 1024],
  ['math:pow(2, 0.5)', 1.4142135623730951],
  ['math:sqrt(5000)', 70.71067811865476],
  ['math:exp(1)', 2.718281828459045],
  ['math:exp10(3)', 1000],
  ['math:log(10)', 2.302585092994046],
  ['math:log10(5000)', 3.6989700043360187],
  ['math:sin(1)', 0.8414709848078965],
  ['math:cos(1)', 0.5403023058681398],
  ['math:tan(1)', 1.5574077246549023],
  ['math:asin(0.5)', 0.5235987755982989],
  ['math:acos(0.5)', 1.0471975511965979],
  ['math:atan(1)', 0.7853981633974483],
  ['math:atan2(1, 2)', 0.4636476090008061],
  ['math:pi()', 3.141592653589793],
];

export async function runAll(voorbeelden: Files, extra: Files): Promise<Summary> {
  const runs: Run[] = [];
  const add = async (label: string, files: Files, manifest: string, mode: SparqlMode, expectAllOk: boolean) =>
    runs.push({ label, expectAllOk, results: await runManifest(files, manifest, mode) });

  for (const mode of ['stock', 'math'] as const) {
    await add(`Diertransport, sh:sparql ${mode}`, voorbeelden, 'diertransport/tests/manifest.ttl', mode, true);
  }
  await add('Diertransport zonder sh:condition (mutatie, moet falen)', withoutCondition(voorbeelden), 'diertransport/tests/manifest.ttl', 'math', false);
  await add('Rekenen, sh:sparql stock (math: in sh:sparql moet falen)', extra, 'rekenen/tests/manifest.ttl', 'stock', false);
  await add('Rekenen, sh:sparql math', extra, 'rekenen/tests/manifest.ttl', 'math', true);

  const math = [];
  for (const [expr, want] of MATH_CASES) {
    const t = await selectOne(`PREFIX math: <http://www.w3.org/2005/xpath-functions/math#> SELECT (${expr} AS ?x) {}`);
    const got = t?.value ?? '(geen)';
    math.push({ expr, got, want, ok: Number(got) === want });
  }

  const ok = runs.every((r) => r.results.every((c) => c.ok) === r.expectAllOk) && math.every((m) => m.ok);
  return { runs, math, ok };
}

export function formatSummary(s: Summary, env: string): string {
  const lines = [`DM-001 technische test - ${env}`];
  for (const r of s.runs) {
    const good = r.results.filter((c) => c.ok).length;
    const pass = (good === r.results.length) === r.expectAllOk;
    lines.push('', `${pass ? 'OK  ' : 'FOUT'} ${r.label}: ${good} van ${r.results.length} testgevallen zoals verwacht`);
    for (const c of r.results) {
      lines.push(`     ${c.ok ? 'OK  ' : 'FOUT'} ${c.name}${c.error ? `  (${c.error})` : ''}`);
      if (!c.ok && !c.error) lines.push(`          verwacht: ${JSON.stringify(c.expected)}`, `          gekregen: ${JSON.stringify(c.actual)}`);
    }
  }
  lines.push('', 'math:-functies tegen Python math:');
  for (const m of s.math) lines.push(`     ${m.ok ? 'OK  ' : 'FOUT'} ${m.expr} = ${m.got}${m.ok ? '' : ` (verwacht ${m.want})`}`);
  lines.push('', s.ok ? 'Alles zoals verwacht' : 'NIET alles zoals verwacht');
  return lines.join('\n');
}
