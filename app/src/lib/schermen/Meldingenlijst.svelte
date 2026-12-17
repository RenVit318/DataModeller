<!--
  The messages about a part (PSA 8.1, 8.7). What is wrong comes first; what is still missing
  and goes away by going on with the work stands apart and calmer under "Nog te doen" (DM-050).
-->
<script lang="ts">
  import type { Melding } from '../diensten';
  import { nogTeDoen } from './labels';
  import OordeelLabel from './OordeelLabel.svelte';

  let { meldingen, kop = 'Meldingen' }: { meldingen: Melding[]; kop?: string } = $props();
  const fout = $derived(meldingen.filter((m) => !nogTeDoen(m)));
  const teDoen = $derived(meldingen.filter((m) => nogTeDoen(m)));
</script>

{#if fout.length}
  <section class="meldingen" aria-label={kop}>
    <h3>{kop}</h3>
    <ul class="kaal">
      {#each fout as m (m.sleutel)}
        <li>
          <OordeelLabel oordeel={m.oordeel} />: {m.tekst}{#if m.blokkeertExport}<span class="blokkeert">(houdt de export tegen)</span>{/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}
{#if teDoen.length}
  <section class="meldingen te-doen" aria-label="Nog te doen">
    <h3>Nog te doen</h3>
    <ul class="kaal">
      {#each teDoen as m (m.sleutel)}
        <li>
          <span class="teken" aria-hidden="true">○</span>
          {m.tekst}{#if m.blokkeertExport}<span class="blokkeert">(nodig voor de export)</span>{/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  .meldingen {
    margin: var(--app-ruimte-l) 0;
    padding: var(--app-ruimte-m) var(--app-ruimte-l);
    border-left: var(--app-rand-accent) solid var(--app-waarschuwing-lijn);
    border-radius: 0 var(--app-hoek) var(--app-hoek) 0;
    background: var(--app-waarschuwing-vlak);
    max-width: var(--app-veldbreedte);
    box-sizing: border-box;
  }
  .te-doen {
    border-left-color: var(--app-accent-lijn);
    background: var(--app-vlak-zacht);
  }
  .meldingen h3 {
    margin: 0 0 var(--app-ruimte-xs);
    font-size: var(--basis-text-font-size-md);
  }
  .meldingen li + li {
    margin-top: var(--app-ruimte-xs);
  }
  .teken {
    color: var(--app-tekst-zacht);
    margin-right: var(--app-ruimte-xs);
  }
  .blokkeert {
    margin-left: var(--app-ruimte-xs);
    font-style: italic;
  }
</style>
