<!--
  Testgevallen (PSA 8.3, 8.6, API 3.8): the test cases per requirement and derivation rule
  with their outcome, or the form of one test case: what it tests, the expectation and the
  test data, entered as a form per node.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import type { Id, Keuze, Melding, Testgeval, TestFormulier, TestgegevensInvoer, TestgevalInvoer, VerwachteMelding, Verwachting } from '../diensten';
  import ConceptMelding from './ConceptMelding.svelte';
  import { foutTekst, naWijzigingOfTestRun, omgeving, type Navigatie } from './context';
  import { algemeen, bekijkBij, bewaakInvoer, geraakteVelden, samen, veldId } from './formulier.svelte';
  import Keuzelijst from './Keuzelijst.svelte';
  import { UITKOMST_ICOON, VERWACHTING } from './labels';
  import { laadBij } from './laden.svelte';
  import Meldingenlijst from './Meldingenlijst.svelte';
  import NietOpgeslagen from './NietOpgeslagen.svelte';
  import OordeelLabel from './OordeelLabel.svelte';
  import Tekstveld from './Tekstveld.svelte';
  import { beginWaarden, knoopNaam, vrijeSleutel, type BezetteKnoop } from './knopen';
  import TestKnoop from './TestKnoop.svelte';
  import VeldMeldingen from './VeldMeldingen.svelte';
  import Verwijderen from './Verwijderen.svelte';
  import Verwijzingen from './Verwijzingen.svelte';
  import Zin from './Zin.svelte';

  let { plek }: { plek: Navigatie } = $props();
  const o = omgeving();
  const d = o.diensten;
  const V = 'testgeval';
  // svelte-ignore state_referenced_locally
  const id = plek.soort === 'testgeval' ? plek.id : undefined;
  // svelte-ignore state_referenced_locally
  const alleenGegevens = plek.soort === 'testgegevens' ? plek.id : undefined;
  // svelte-ignore state_referenced_locally
  const formulier = Boolean(plek.id || plek.nieuw);
  // svelte-ignore state_referenced_locally
  const vooraf = plek.nieuw?.vooraf ?? {};

  const groepen = laadBij(
    naWijzigingOfTestRun(o),
    () => d.lijstTestgevallen(),
  );
  const onderwerpen = laadBij(
    (l) => d.opWijziging(l),
    async (): Promise<Keuze[]> => [
      ...(await d.lijstEisen()).flatMap((g) => g.eisen.map((e) => ({ id: e.eis.id, naam: `Eis: ${e.eis.naam}` }))),
      ...(await d.lijstAfleidingsregels()).map((r) => ({ id: r.regel.id, naam: `Afleidingsregel: ${r.regel.naam}` })),
    ],
  );
  const alleTestgegevens = laadBij(
    (l) => d.opWijziging(l),
    () => d.lijstTestgegevens(),
  );

  // --- the test case ---------------------------------------------------------------------
  let invoer = $state<TestgevalInvoer>({ naam: '', onderwerp: vooraf.onderwerp ?? '', testgegevens: '', verwachting: { soort: 'slaagt' }, toelichting: '' });
  let testgeval = $state<Testgeval | null>(null);
  let opgeslagen = $state<Melding[]>([]);
  async function laad(eerste: boolean) {
    if (!id) return;
    testgeval = await d.leesTestgeval(id);
    opgeslagen = testgeval.meldingen;
    if (eerste) {
      invoer = testgeval.invoer;
      await kiesGegevens(invoer.testgegevens);
    }
  }
  $effect(() => {
    void laad(true);
  });
  // The outcomes of the test cases follow every test run (DM-048).
  $effect(() => o.opTestRun(() => void laad(false)));
  const voorbeeld = bekijkBij(
    () => invoer,
    (v) => d.bekijkTestgeval(v, id),
  );
  // DM-050: on a new form, messages show once their field was touched or the user saved.
  const raak = geraakteVelden(() => !id);
  const meldingen = $derived(raak.filter(samen(voorbeeld.waarde?.meldingen, opgeslagen)));
  const isRegel = $derived((onderwerpen.waarde ?? []).find((k) => k.id === invoer.onderwerp)?.naam.startsWith('Afleidingsregel') ?? false);

  // --- the form of the test data ------------------------------------------------------------
  let testFormulier = $state<TestFormulier | null>(null);
  $effect(() => {
    const onderwerp = invoer.onderwerp || vooraf.onderwerp;
    if (!onderwerp) {
      testFormulier = null;
      return;
    }
    void d.testgegevensFormulier(onderwerp).then((f) => (testFormulier = f));
  });
  let gegevens = $state<TestgegevensInvoer>({ naam: '', knopen: [] });
  let gegevensId = $state<Id | null>(null);
  let gebruiktDoor = $state<{ id: Id; naam: string; soort: 'testgeval' }[]>([]);
  async function kiesGegevens(nieuw: Id | null) {
    gegevensId = nieuw || null;
    invoer.testgegevens = nieuw ?? '';
    if (!nieuw) {
      gegevens = { naam: '', knopen: [] };
      gebruiktDoor = [];
      return;
    }
    const t = await d.leesTestgegevens(nieuw);
    gegevens = t.invoer;
    gebruiktDoor = t.gebruiktDoor.map((v) => ({ id: v.id, naam: v.naam, soort: 'testgeval' as const }));
  }
  $effect(() => {
    if (alleenGegevens) void kiesGegevens(alleenGegevens);
  });
  // Standalone test data: its form comes from the first test case that uses it.
  $effect(() => {
    const eerste = gebruiktDoor[0];
    if (alleenGegevens && eerste && !invoer.onderwerp) void d.leesTestgeval(eerste.id).then((t) => (invoer.onderwerp = t.invoer.onderwerp));
  });

  const kindSleutels = $derived(new Set(gegevens.knopen.flatMap((k) => k.waarden.flatMap((w) => w.waarden.filter((x) => x.soort === 'knoop').map((x) => x.waarde)))));
  const wortels = $derived(gegevens.knopen.filter((k) => !kindSleutels.has(k.sleutel)));
  let nieuweWortel = $state<Id | null>(null);
  // Node names in the other test data of the specification: a new node gets the next free
  // number, so names stay unique over all test data (DM-053).
  const bezet = laadBij(
    (l) => d.opWijziging(l),
    async () => {
      const lijst = await d.lijstTestgegevens();
      const alle = await Promise.all(lijst.map((t) => d.leesTestgegevens(t.id)));
      return alle.map((t) => ({ id: t.id, knopen: t.invoer.knopen.map((k) => ({ sleutel: k.sleutel, gegevensverzameling: k.gegevensverzameling })) }));
    },
  );
  const bezetNu = $derived((bezet.waarde ?? []).filter((t) => t.id !== gegevensId).flatMap((t) => t.knopen));
  function knoopToevoegen() {
    const gv = nieuweWortel ?? testFormulier?.startGegevensverzameling;
    if (!gv || !testFormulier) return;
    const naam = testFormulier.perGegevensverzameling.find((g) => g.gegevensverzameling.id === gv)?.gegevensverzameling.naam ?? 'k';
    const sleutel = vrijeSleutel([...bezetNu, ...gegevens.knopen], gv, naam);
    gegevens.knopen.push({ sleutel, gegevensverzameling: gv, waarden: beginWaarden(testFormulier, gv) });
  }
  // DM-069: a copy of the chosen test data becomes new test data; the original stays as it is.
  function kopieNaam(naam: string): string {
    const bestaand = new Set((alleTestgegevens.waarde ?? []).map((t) => t.naam));
    let n = 1;
    let uit = `${naam} (kopie)`;
    while (bestaand.has(uit)) uit = `${naam} (kopie ${++n})`;
    return uit;
  }
  async function kopieer() {
    const kopie: TestgegevensInvoer = { ...$state.snapshot(gegevens), naam: kopieNaam(gegevens.naam) };
    // The copy gets node names of its own (DM-053), so each name stays unique over all test data.
    const gebruikt: BezetteKnoop[] = (bezet.waarde ?? []).flatMap((t) => t.knopen);
    const hernoemd: Record<string, string> = {};
    for (const k of kopie.knopen) {
      const sleutel = vrijeSleutel(gebruikt, k.gegevensverzameling, gvNaam(k.gegevensverzameling));
      hernoemd[k.sleutel] = sleutel;
      gebruikt.push({ sleutel, gegevensverzameling: k.gegevensverzameling });
    }
    const nieuw = { get: (s: string): string | undefined => hernoemd[s] };
    kopie.knopen = kopie.knopen.map((k) => ({
      ...k,
      sleutel: nieuw.get(k.sleutel) ?? k.sleutel,
      waarden: k.waarden.map((w) => ({ ...w, waarden: w.waarden.map((x) => (x.soort === 'knoop' ? { ...x, waarde: nieuw.get(x.waarde) ?? x.waarde } : x)) })),
    }));
    // Expectations of the test case follow the new names.
    const v = invoer.verwachting;
    if (v.soort === 'faalt') v.meldingen = v.meldingen.map((m) => ({ ...m, knoop: nieuw.get(m.knoop) ?? m.knoop }));
    else if (v.soort === 'nietVastgesteld') v.gefaald = v.gefaald.map((m) => ({ ...m, knoop: nieuw.get(m.knoop) ?? m.knoop }));
    else if (v.soort === 'uitkomst') v.knoop = nieuw.get(v.knoop) ?? v.knoop;
    gegevensId = null;
    invoer.testgegevens = '';
    gebruiktDoor = [];
    gegevens = kopie;
    o.meld(`Kopie ${kopie.naam}: pas de waarden aan. Bij Opslaan worden het nieuwe testgegevens.`);
    await tick();
    document.getElementById(veldId(V, 'gegevens-naam'))?.focus();
  }
  async function bewaarGegevens(): Promise<Id> {
    const v = $state.snapshot(gegevens);
    const r = gegevensId ? await d.wijzigTestgegevens(gegevensId, v) : await d.maakTestgegevens(v);
    gegevensId = r.id;
    invoer.testgegevens = r.id;
    return r.id;
  }
  async function gegevensOpslaan(): Promise<boolean> {
    try {
      await bewaarGegevens();
      wacht.opgeslagen();
      o.meld('Testgegevens opgeslagen.');
      return true;
    } catch (fout) {
      o.meld(foutTekst(fout));
      return false;
    }
  }

  // --- expectation ----------------------------------------------------------------------------
  function kiesVerwachting(soort: Verwachting['soort']) {
    if (soort === invoer.verwachting.soort) return;
    if (soort === 'slaagt') invoer.verwachting = { soort };
    else if (soort === 'faalt') invoer.verwachting = { soort, meldingen: [{ eis: invoer.onderwerp, knoop: wortels[0]?.sleutel ?? '' }] };
    else if (soort === 'nietVastgesteld') invoer.verwachting = { soort, gefaald: [{ eis: '', knoop: wortels[0]?.sleutel ?? '' }] };
    else invoer.verwachting = { soort, knoop: wortels[0]?.sleutel ?? '', waarde: '', tolerantie: '0' };
  }
  const regels = $derived.by((): VerwachteMelding[] | null => {
    const v = invoer.verwachting;
    return v.soort === 'faalt' ? v.meldingen : v.soort === 'nietVastgesteld' ? v.gefaald : null;
  });
  const gvNaam = (gv: Id) => testFormulier?.perGegevensverzameling.find((g) => g.gegevensverzameling.id === gv)?.gegevensverzameling.naam ?? 'Knoop';
  const knoopKeuzes = $derived<Keuze[]>(gegevens.knopen.map((k) => ({ id: k.sleutel, naam: knoopNaam(gvNaam(k.gegevensverzameling), k.sleutel) })));
  const eisKeuzes = $derived<Keuze[]>((testFormulier?.eisen ?? []).map((e) => ({ id: e.id, naam: e.naam })));

  /** Save the test data and the test case; the id of the test case, or null if it did not succeed. */
  // DM-086: the node of an expected outcome must be one of the test data. With one to choose
  // from, the outcome is about that one; after choosing other test data, the user chooses again.
  const uitkomstZonderKnoop = $derived(
    invoer.verwachting.soort === 'uitkomst' && (!invoer.verwachting.knoop || (gegevens.knopen.length > 0 && !gegevens.knopen.some((k) => invoer.verwachting.soort === 'uitkomst' && k.sleutel === invoer.verwachting.knoop))),
  );
  $effect(() => {
    const v = invoer.verwachting;
    if (v.soort !== 'uitkomst' || !gegevens.knopen.length || gegevens.knopen.some((k) => k.sleutel === v.knoop)) return;
    v.knoop = wortels.length === 1 ? (wortels[0]?.sleutel ?? '') : '';
  });
  async function bewaar(): Promise<Id | null> {
    raak.alles();
    // DM-086: an expected outcome without its node cannot pass; do not save it like that.
    if (uitkomstZonderKnoop) {
      if (invoer.verwachting.soort === 'uitkomst') invoer.verwachting.knoop = '';
      o.meld('Niet opgeslagen: kies bij welk gegeven de uitkomst hoort.');
      await tick();
      document.getElementById(veldId(V, 'verwachting-knoop'))?.focus();
      return null;
    }
    try {
      if (gegevens.knopen.length || gegevens.naam.trim()) await bewaarGegevens();
      const v = $state.snapshot(invoer);
      const r = id ? await d.wijzigTestgeval(id, v) : await d.maakTestgeval(v);
      wacht.opgeslagen();
      o.meld(r.samenvatting);
      if (id) {
        opgeslagen = r.meldingen;
        await laad(false);
      }
      return r.id;
    } catch (fout) {
      o.meld(foutTekst(fout));
      return null;
    }
  }
  const wacht = bewaakInvoer(o, {
    wat: () => (alleenGegevens ? `testgegevens ${gegevens.naam}` : id ? `testgeval ${testgeval?.invoer.naam ?? ''}` : 'het nieuwe testgeval'),
    invoer: () => ({ invoer, gegevens }),
    bewaar: async () => (alleenGegevens ? gegevensOpslaan() : (await bewaar()) !== null),
    sleutel: alleenGegevens ? `testgegevens:${alleenGegevens}` : `testgeval:${id ?? 'nieuw'}`,
    // svelte-ignore state_referenced_locally
    plek: plek,
    herstel: (v) => {
      const c = v as { invoer: TestgevalInvoer; gegevens: TestgegevensInvoer };
      invoer = c.invoer;
      gegevens = c.gegevens;
      gegevensId = c.invoer.testgegevens || alleenGegevens || null;
    },
  });
  async function opslaan(e: SubmitEvent) {
    e.preventDefault();
    const nieuw = await bewaar();
    if (nieuw && !id) o.gaNaar({ scherm: 'testgevallen', soort: 'testgeval', id: nieuw });
  }
  async function verwijder() {
    if (!id) return;
    const r = await d.verwijderTestgeval(id);
    wacht.opgeslagen();
    o.meld(r.samenvatting);
    o.gaNaar({ scherm: 'testgevallen' });
  }
  async function verwijderGegevens() {
    if (!alleenGegevens) return;
    const r = await d.verwijderTestgegevens(alleenGegevens);
    wacht.opgeslagen();
    o.meld(r.samenvatting);
    o.gaNaar({ scherm: 'testgevallen' });
  }

  let draait = $state(false);
  async function draai(keuze: { testgevallen?: Id[] }) {
    if (draait) return;
    draait = true;
    o.meld('De testgevallen draaien…');
    try {
      const run = await d.draaiTestgevallen(keuze);
      o.meld(run.samenvatting);
      await groepen.opnieuw();
      if (id) await laad(false);
    } catch (fout) {
      o.meld(foutTekst(fout));
    } finally {
      draait = false;
    }
  }
  const VERWACHTINGEN = $derived<Verwachting['soort'][]>(isRegel ? ['uitkomst'] : ['slaagt', 'faalt', 'nietVastgesteld']);
  $effect(() => {
    if (isRegel && invoer.verwachting.soort !== 'uitkomst') kiesVerwachting('uitkomst');
  });
</script>

{#if !formulier}
  <section aria-labelledby="testgevallen-kop">
    <h2 id="testgevallen-kop" tabindex="-1">Testgevallen</h2>
    <p>Per eis en afleidingsregel de testgevallen met hun uitkomst. Een testgeval voeg je meestal toe vanaf de eis of regel die het test.</p>
    <div class="knoppen">
      <button type="button" class="hoofd" onclick={() => o.gaNaar({ scherm: 'testgevallen', nieuw: { soort: 'testgeval' } })}>Testgeval toevoegen</button>
      <button type="button" aria-disabled={draait} onclick={() => draai({})}>Alle testgevallen draaien</button>
    </div>
    {#if groepen.waarde?.length}
      {#each groepen.waarde as g (g.onderwerp.id)}
        <h3>{g.onderwerp.naam}</h3>
        <Meldingenlijst meldingen={g.meldingen} />
        <ul class="kaal kaarten testgevallen">
          {#each g.testgevallen as t (t.testgeval.id)}
            <li>
              <a href="#testgevallen" onclick={(e) => { e.preventDefault(); o.gaNaar({ scherm: 'testgevallen', soort: 'testgeval', id: t.testgeval.id }); }}>{t.testgeval.naam}</a>:
              {VERWACHTING[t.verwachting]}, <span aria-hidden="true">{UITKOMST_ICOON[t.uitkomst]}</span> {t.uitkomst}{t.verouderd ? ' (van vóór de laatste wijziging)' : ''}
            </li>
          {/each}
        </ul>
        <button type="button" onclick={() => o.gaNaar({ scherm: 'testgevallen', nieuw: { soort: 'testgeval', vooraf: { onderwerp: g.onderwerp.id } } })}>Testgeval toevoegen<span class="sr"> voor {g.onderwerp.naam}</span></button>
      {/each}
    {:else if groepen.waarde}
      <p>Nog geen testgevallen.</p>
    {/if}
    <h3>Testgegevens</h3>
    {#if alleTestgegevens.waarde?.length}
      <ul class="kaal">
        {#each alleTestgegevens.waarde as t (t.id)}
          <li><a href="#testgevallen" onclick={(e) => { e.preventDefault(); o.gaNaar({ scherm: 'testgevallen', soort: 'testgegevens', id: t.id }); }}>{t.naam}</a></li>
        {/each}
      </ul>
    {:else}
      <p>Nog geen testgegevens.</p>
    {/if}
  </section>
{:else}
  <section aria-labelledby="testgeval-kop" {@attach wacht.volg} {@attach raak.volg}>
    <h2 id="testgeval-kop" tabindex="-1">
      {alleenGegevens ? `Testgegevens ${gegevens.naam}` : id ? `Testgeval ${testgeval?.invoer.naam ?? ''}` : 'Nieuw testgeval'}
    </h2>
    <ConceptMelding {wacht} />
    <p><a href="#testgevallen" onclick={(e) => { e.preventDefault(); o.gaNaar({ scherm: 'testgevallen' }); }}>Alle testgevallen</a></p>
    <form onsubmit={alleenGegevens ? (e) => { e.preventDefault(); void gegevensOpslaan(); } : opslaan} aria-labelledby="testgeval-kop">
      {#if !alleenGegevens}
        <Tekstveld label="Naam" bind:waarde={invoer.naam} vorm={V} veld="naam" {meldingen} />
        <Keuzelijst label="Test" bind:waarde={() => invoer.onderwerp || null, (w) => (invoer.onderwerp = w ?? '')} keuzes={onderwerpen.waarde ?? []} vorm={V} veld="onderwerp" {meldingen} uitleg="De eis of afleidingsregel die dit testgeval test." />
        <Keuzelijst
          label="Testgegevens"
          bind:waarde={() => gegevensId, (w) => void kiesGegevens(w)}
          keuzes={alleTestgegevens.waarde ?? []}
          vorm={V}
          veld="testgegevens"
          {meldingen}
          leeg="Nieuwe testgegevens"
          uitleg="Kies bestaande testgegevens of vul hieronder nieuwe in."
        />
      {/if}

      <fieldset class="gegevens">
        <legend>{gegevensId ? `Testgegevens ${gegevens.naam}` : 'Nieuwe testgegevens'}</legend>
        {#if gebruiktDoor.length > (id ? 1 : 0)}
          <p class="uitleg">Ook gebruikt door: {gebruiktDoor.filter((g) => g.id !== id).map((g) => g.naam).join(', ')}. Een wijziging geldt voor al deze testgevallen.</p>
        {/if}
        {#if gegevensId && !alleenGegevens}
          <p class="kopie">
            <button type="button" onclick={kopieer}>Kopiëren als nieuwe testgegevens</button>
            <span class="uitleg">Voor een variant: kopieer en pas één waarde aan. Deze testgegevens blijven dan zoals ze zijn.</span>
          </p>
        {/if}
        <div class="veld">
          <label for={veldId(V, 'gegevens-naam')}>Naam van de testgegevens</label>
          <input id={veldId(V, 'gegevens-naam')} type="text" bind:value={gegevens.naam} />
        </div>
        {#if testFormulier}
          {#each wortels as k (k.sleutel)}
            <TestKnoop bind:invoer={gegevens} sleutel={k.sleutel} formulier={testFormulier} vorm={V} bezet={bezetNu} verwijder={() => (gegevens.knopen = gegevens.knopen.filter((x) => x.sleutel !== k.sleutel))} />
          {/each}
          <div class="veld">
            <label for={veldId(V, 'nieuwe-knoop')}>Nieuw gegeven van</label>
            <select id={veldId(V, 'nieuwe-knoop')} value={nieuweWortel ?? testFormulier.startGegevensverzameling} onchange={(e) => (nieuweWortel = e.currentTarget.value)}>
              {#each testFormulier.perGegevensverzameling as g (g.gegevensverzameling.id)}<option value={g.gegevensverzameling.id}>{g.gegevensverzameling.naam}</option>{/each}
            </select>
          </div>
          <button type="button" onclick={knoopToevoegen}>Gegeven toevoegen</button>
        {:else}
          <p>Kies eerst wat het testgeval test; dan verschijnen de velden.</p>
        {/if}
        {#if alleenGegevens}
          <div class="knoppen">
            <button type="submit" class="hoofd">Testgegevens opslaan</button>
            <NietOpgeslagen gewijzigd={wacht.gewijzigd} />
            <Verwijderen wat="Testgegevens" verwijder={verwijderGegevens} />
          </div>
        {/if}
      </fieldset>

      {#if !alleenGegevens}
        <fieldset data-veld="verwachting">
          <legend>Verwachting</legend>
          {#each VERWACHTINGEN as s (s)}
            <label class="keuze"><input type="radio" name="verwachting" value={s} checked={invoer.verwachting.soort === s} onchange={() => kiesVerwachting(s)} /> {VERWACHTING[s]}</label>
          {/each}
          {#if regels}
            <span class="uitleg">
              {invoer.verwachting.soort === 'faalt' ? 'Welke eisen een melding moeten geven, en bij welk gegeven.' : 'Welke eisen falen, waardoor deze eis niet wordt vastgesteld.'}
            </span>
            {#each regels as r, i (i)}
              <div class="regel" role="group" aria-label="Verwachte melding {i + 1}">
                <Keuzelijst label="Eis" bind:waarde={() => r.eis || null, (w) => (r.eis = w ?? '')} keuzes={eisKeuzes} vorm={V} veld="verwachting-{i}-eis" />
                <Keuzelijst label="Bij gegeven" bind:waarde={() => r.knoop || null, (w) => (r.knoop = w ?? '')} keuzes={knoopKeuzes} vorm={V} veld="verwachting-{i}-knoop" />
                {#if regels.length > 1}<button type="button" onclick={() => regels.splice(i, 1)}>Weghalen</button>{/if}
              </div>
            {/each}
            <button type="button" onclick={() => regels.push({ eis: '', knoop: wortels[0]?.sleutel ?? '' })}>Nog een eis</button>
          {:else if invoer.verwachting.soort === 'uitkomst'}
            {@const u = invoer.verwachting}
            <Keuzelijst label="Bij gegeven" bind:waarde={() => u.knoop || null, (w) => (u.knoop = w ?? '')} keuzes={knoopKeuzes} vorm={V} veld="verwachting-knoop" {meldingen} />
            <Tekstveld label="Verwachte uitkomst" bind:waarde={u.waarde} vorm={V} veld="verwachting-waarde" inputmode="decimal" />
            <Tekstveld label="Tolerantie" bind:waarde={u.tolerantie} vorm={V} veld="verwachting-tolerantie" inputmode="decimal" uitleg="Hoeveel de uitkomst mag afwijken; 0 is precies." />
          {/if}
          <VeldMeldingen {meldingen} vorm={V} veld="verwachting" />
        </fieldset>
        <Tekstveld label="Toelichting" bind:waarde={invoer.toelichting} vorm={V} veld="toelichting" regels={3} {meldingen} />
        <Zin zin={voorbeeld.waarde?.zin || testgeval?.zin} />
        <Meldingenlijst meldingen={algemeen(meldingen, ['naam', 'onderwerp', 'testgegevens', 'verwachting', 'verwachting-knoop', 'toelichting'])} />
        <div class="knoppen">
          <button type="submit" class="hoofd">Opslaan</button>
          <NietOpgeslagen gewijzigd={wacht.gewijzigd} />
          {#if id}
            <button type="button" aria-disabled={draait} onclick={() => draai({ testgevallen: [id ?? ''] })}>Dit testgeval draaien</button>
            <Verwijderen wat="Testgeval" {verwijder} />
          {/if}
        </div>
      {/if}
    </form>

    {#if testgeval?.uitkomst}
      {@const u = testgeval.uitkomst}
      <section aria-label="Uitkomst" class="uitkomst">
        <h3>Uitkomst</h3>
        <p role="status"><span aria-hidden="true">{UITKOMST_ICOON[u.uitkomst]}</span> {u.uitkomst}{testgeval.verouderd ? ' (van vóór de laatste wijziging)' : ''}</p>
        {#if u.fout}<p><OordeelLabel oordeel="Blokkade" /> {u.fout}</p>{/if}
        {#if u.verschil.length}<ul>{#each u.verschil as v, i (i)}<li>{v}</li>{/each}</ul>{/if}
      </section>
    {/if}
    {#if alleenGegevens && gebruiktDoor.length}
      <h3>Gebruikt door</h3>
      <Verwijzingen lijst={gebruiktDoor} />
    {/if}
  </section>
{/if}

<style>
  .kopie .uitleg {
    display: block;
    margin-top: var(--app-ruimte-xs);
  }
  .keuze {
    display: block;
  }
  .regel {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--app-ruimte-l);
    align-items: end;
  }
  .regel > :global(.veld) {
    flex: 1 1 12em;
  }
  .testgevallen li {
    margin-bottom: var(--app-ruimte-xs);
  }
</style>
