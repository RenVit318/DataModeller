<!--
  One node of test data (PSA 8.6): a field per attribute of its data collection, of the right
  kind. Nodes that belong to this node, such as a Dier of a Diertransport, are added under it.
  Computed attributes are greyed out; a value from an external stream says where it would
  have been requested.
-->
<script lang="ts">
  import type { Id, Knoop, TestFormulier, TestgegevensInvoer, TestVeld, Waarde } from '../diensten';
  import TestKnoop from './TestKnoop.svelte';

  let {
    invoer = $bindable(),
    sleutel,
    formulier,
    vorm,
    verwijder,
  }: {
    invoer: TestgegevensInvoer;
    sleutel: string;
    formulier: TestFormulier;
    vorm: string;
    verwijder?: () => void;
  } = $props();

  const knoop = $derived(invoer.knopen.find((k) => k.sleutel === sleutel));
  const groep = $derived(formulier.perGegevensverzameling.find((g) => g.gegevensverzameling.id === knoop?.gegevensverzameling));
  const naamVan = (gv: Id | undefined) => formulier.perGegevensverzameling.find((g) => g.gegevensverzameling.id === gv)?.gegevensverzameling.naam ?? 'Knoop';
  const id = (veld: string) => `${vorm}-${sleutel}-${veld}`.replace(/[^A-Za-z0-9-]/g, '-');

  function waarden(attribuut: Id): Waarde[] {
    return knoop?.waarden.find((w) => w.attribuut === attribuut)?.waarden ?? [];
  }
  function zet(attribuut: Id, lijst: Waarde[]) {
    const k = invoer.knopen.find((x) => x.sleutel === sleutel);
    if (!k) return;
    const rest = k.waarden.filter((w) => w.attribuut !== attribuut);
    k.waarden = lijst.length ? [...rest, { attribuut, waarden: lijst }].sort((a, b) => volgorde(a.attribuut) - volgorde(b.attribuut)) : rest;
  }
  const volgorde = (a: Id) => groep?.velden.findIndex((v) => v.attribuut.id === a) ?? 0;

  function tekstVan(w: Waarde | undefined): string {
    return w && w.soort === 'tekst' ? w.waarde : '';
  }
  function zetTekst(v: TestVeld, i: number, tekst: string) {
    const lijst = [...waarden(v.attribuut.id)];
    lijst[i] = { soort: 'tekst', waarde: tekst };
    zet(v.attribuut.id, lijst.filter((w) => !(w.soort === 'tekst' && w.waarde === '')));
  }
  function zetJaNee(v: TestVeld, keuze: string) {
    zet(v.attribuut.id, keuze === '' ? [] : [{ soort: 'janee', waarde: keuze === 'ja' }]);
  }
  function zetBegrip(v: TestVeld, begrip: string) {
    zet(v.attribuut.id, begrip ? [{ soort: 'begrip', waarde: begrip }] : []);
  }

  /** A free local name such as "d2" for a new node of a data collection. */
  function vrijeSleutel(knopen: Knoop[], naam: string): string {
    const begin = (naam.match(/[a-z]/i)?.[0] ?? 'k').toLowerCase();
    let n = 1;
    while (knopen.some((k) => k.sleutel === `${begin}${n}`)) n++;
    return `${begin}${n}`;
  }
  function kindToevoegen(v: TestVeld) {
    if (!v.kindGegevensverzameling) return;
    const nieuw = vrijeSleutel(invoer.knopen, naamVan(v.kindGegevensverzameling));
    invoer.knopen.push({ sleutel: nieuw, gegevensverzameling: v.kindGegevensverzameling, waarden: [] });
    zet(v.attribuut.id, [...waarden(v.attribuut.id), { soort: 'knoop', waarde: nieuw }]);
  }
  function kindVerwijderen(v: TestVeld, kind: string) {
    zet(
      v.attribuut.id,
      waarden(v.attribuut.id).filter((w) => !(w.soort === 'knoop' && w.waarde === kind)),
    );
    invoer.knopen = invoer.knopen.filter((k) => k.sleutel !== kind);
  }
  function hernoem(nieuw: string) {
    const schoon = nieuw.trim();
    if (!schoon || invoer.knopen.some((k) => k.sleutel === schoon)) return;
    for (const k of invoer.knopen)
      for (const w of k.waarden) w.waarden = w.waarden.map((x) => (x.soort === 'knoop' && x.waarde === sleutel ? { soort: 'knoop', waarde: schoon } : x));
    const k = invoer.knopen.find((x) => x.sleutel === sleutel);
    if (k) k.sleutel = schoon;
  }
</script>

{#if knoop}
  <fieldset class="knoop">
    <legend>{naamVan(knoop.gegevensverzameling)} {sleutel}</legend>
    <div class="veld">
      <label for={id('sleutel')}>Naam van de knoop</label>
      <span class="uitleg" id="{id('sleutel')}-uitleg">Kort en uniek, zoals t1; een verwachte melding noemt deze naam.</span>
      <input id={id('sleutel')} type="text" value={sleutel} aria-describedby="{id('sleutel')}-uitleg" onchange={(e) => hernoem(e.currentTarget.value)} />
    </div>
    {#each groep?.velden ?? [] as v (v.attribuut.id)}
      {@const vid = id(v.attribuut.id)}
      {@const lijst = waarden(v.attribuut.id)}
      {#if v.wordtBerekend}
        <div class="veld berekend">
          <span class="label">{v.attribuut.naam}</span>
          <span>wordt berekend</span>
        </div>
      {:else if v.soort === 'knoop'}
        <div class="kinderen" role="group" aria-label={v.attribuut.naam}>
          <span class="label">{v.attribuut.naam}{v.verplicht ? '' : ' (niet verplicht)'}</span>
          {#each lijst as w (w.waarde)}
            {#if w.soort === 'knoop'}
              <TestKnoop bind:invoer sleutel={w.waarde} {formulier} {vorm} verwijder={() => kindVerwijderen(v, w.waarde)} />
            {/if}
          {/each}
          {#if v.meerdereWaarden || !lijst.length}
            <button type="button" onclick={() => kindToevoegen(v)}>{naamVan(v.kindGegevensverzameling)} toevoegen<span class="sr"> bij {sleutel}</span></button>
          {/if}
        </div>
      {:else}
        <div class="veld">
          <label for={vid}>
            {v.attribuut.naam}{v.eenheid ? ` (${v.eenheid})` : ''}{v.verplicht ? '' : ' (niet verplicht)'}
          </label>
          {#if v.alsofOpgevraagdBij}<span class="uitleg" id="{vid}-extern">alsof opgevraagd bij {v.alsofOpgevraagdBij.naam}</span>{/if}
          {#if v.soort === 'janee'}
            {@const w = lijst[0]}
            <select id={vid} aria-describedby={v.alsofOpgevraagdBij ? `${vid}-extern` : undefined} value={w?.soort === 'janee' ? (w.waarde ? 'ja' : 'nee') : ''} onchange={(e) => zetJaNee(v, e.currentTarget.value)}>
              <option value="">Leeg</option>
              <option value="ja">Ja</option>
              <option value="nee">Nee</option>
            </select>
          {:else if v.keuzes}
            {@const w = lijst[0]}
            <select id={vid} aria-describedby={v.alsofOpgevraagdBij ? `${vid}-extern` : undefined} value={w?.soort === 'begrip' ? w.waarde : ''} onchange={(e) => zetBegrip(v, e.currentTarget.value)}>
              <option value="">Leeg</option>
              {#each v.keuzes as k (k.id)}<option value={k.id}>{k.naam}</option>{/each}
            </select>
          {:else}
            {#each v.meerdereWaarden ? [...lijst, undefined] : [lijst[0]] as w, i (i)}
              <input
                id={i === 0 ? vid : `${vid}-${i}`}
                aria-label={i === 0 ? undefined : `${v.attribuut.naam}, waarde ${i + 1}`}
                aria-describedby={v.alsofOpgevraagdBij ? `${vid}-extern` : undefined}
                type="text"
                inputmode={['geheelGetal', 'decimaal', 'hoeveelheid', 'bedrag'].includes(v.soort) ? 'decimal' : 'text'}
                value={tekstVan(w)}
                oninput={(e) => zetTekst(v, i, e.currentTarget.value)}
              />
            {/each}
          {/if}
        </div>
      {/if}
    {/each}
    {#if verwijder}<button type="button" onclick={verwijder}>Knoop {sleutel} verwijderen</button>{/if}
  </fieldset>
{/if}

<style>
  .knoop {
    margin: var(--app-ruimte-s) 0;
  }
  .kinderen {
    margin: 0 0 var(--app-ruimte-m);
    padding-left: var(--app-ruimte-m);
    border-left: var(--app-rand-accent) solid var(--app-lijn);
  }
  .label {
    display: block;
    font-weight: 600;
  }
  .berekend {
    color: var(--app-tekst-zacht);
  }
</style>
