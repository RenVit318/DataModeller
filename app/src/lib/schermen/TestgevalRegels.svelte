<!--
  The test cases of an attribute, requirement or derivation rule with the outcome of the last
  run, written the same way as the list on Testgevallen (DM-048).
-->
<script lang="ts">
  import type { TestgevalRegel } from '../diensten';
  import { UITKOMST_ICOON, VERWACHTING } from './labels';
  import Verwijzingen from './Verwijzingen.svelte';

  let {
    regels,
    leeg = 'Nog geen testgevallen.',
    nodig = [],
    gevolg = '',
  }: {
    regels: TestgevalRegel[];
    leeg?: string;
    /** Expectations that must each have a test case (PSA 4.6); a missing one is said here (DM-049). */
    nodig?: TestgevalRegel['verwachting'][];
    /** What follows while one is missing, e.g. that the export cannot. */
    gevolg?: string;
  } = $props();
  const NODIG_TEKST: Partial<Record<TestgevalRegel['verwachting'], string>> = {
    slaagt: 'een testgeval dat slaagt',
    faalt: 'een testgeval dat faalt',
    uitkomst: 'een testgeval met een verwachte uitkomst',
  };
  const ontbreekt = $derived(nodig.filter((v) => !regels.some((r) => r.verwachting === v)).map((v) => NODIG_TEKST[v] ?? v));
</script>

{#if regels.length}
  <ul class="kaal">
    {#each regels as t (t.testgeval.id)}
      <li>
        <Verwijzingen lijst={[t.testgeval]} />: {VERWACHTING[t.verwachting]}, <span aria-hidden="true">{UITKOMST_ICOON[t.uitkomst]}</span>
        {t.uitkomst}{t.verouderd ? ' (van vóór de laatste wijziging)' : ''}
      </li>
    {/each}
  </ul>
{:else}
  <p>{leeg}</p>
{/if}
{#if ontbreekt.length}
  <p class="ontbreekt">Nog nodig: {ontbreekt.join(' en ')}.{gevolg ? ` ${gevolg}` : ''}</p>
{/if}

<style>
  .ontbreekt {
    border-left: var(--app-rand-accent) solid var(--app-waarschuwing-lijn);
    background: var(--app-waarschuwing-vlak);
    padding: var(--app-ruimte-xs) var(--app-ruimte-s);
  }
</style>
