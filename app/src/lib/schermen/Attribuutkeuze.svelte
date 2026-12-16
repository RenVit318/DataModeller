<!-- Choose attributes, grouped by data collection (PSA 8.4: which attributes a stream holds). -->
<script lang="ts">
  import type { Id } from '../diensten';
  import { omgeving } from './context';
  import { laadBij } from './laden.svelte';

  let { gekozen = $bindable(), legend, uitleg = '' }: { gekozen: Id[]; legend: string; uitleg?: string } = $props();
  const o = omgeving();
  const boom = laadBij(
    (l) => o.diensten.opWijziging(l),
    () => o.diensten.boomGegevens(),
  );
</script>

<fieldset data-veld="attributen">
  <legend>{legend}</legend>
  {#if uitleg}<span class="uitleg">{uitleg}</span>{/if}
  {#if boom.waarde?.length}
    {#each boom.waarde as g (g.gegevensverzameling.id)}
      <fieldset class="groep">
        <legend>{g.gegevensverzameling.naam}</legend>
        {#if g.attributen.length}
          <ul class="kaal">
            {#each g.attributen as a (a.attribuut.id)}
              <li><label><input type="checkbox" value={a.attribuut.id} bind:group={gekozen} /> {a.attribuut.naam}</label></li>
            {/each}
          </ul>
        {:else}
          <p>Geen attributen.</p>
        {/if}
      </fieldset>
    {/each}
  {:else}
    <p>Nog geen attributen. Leg ze vast onder Gegevens.</p>
  {/if}
</fieldset>

<style>
  .groep {
    border: 0;
    padding: 0 0 0 var(--app-ruimte-s);
    margin: var(--app-ruimte-xs) 0;
  }
  .groep > legend {
    font-weight: 400;
    font-style: italic;
  }
</style>
