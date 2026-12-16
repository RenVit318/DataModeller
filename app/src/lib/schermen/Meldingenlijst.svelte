<!-- The messages about a part, with "Ga naar" where they point elsewhere (PSA 8.1, 8.7). -->
<script lang="ts">
  import type { Melding } from '../diensten';
  import OordeelLabel from './OordeelLabel.svelte';

  let { meldingen, kop = 'Meldingen' }: { meldingen: Melding[]; kop?: string } = $props();
</script>

{#if meldingen.length}
  <section class="meldingen" aria-label={kop}>
    <h3>{kop}</h3>
    <ul class="kaal">
      {#each meldingen as m (m.sleutel)}
        <li>
          <OordeelLabel oordeel={m.oordeel} />: {m.tekst}{#if m.blokkeertExport}<span class="blokkeert">(houdt de export tegen)</span>{/if}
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
  .meldingen h3 {
    margin: 0 0 var(--app-ruimte-xs);
    font-size: var(--basis-text-font-size-md);
  }
  .meldingen li + li {
    margin-top: var(--app-ruimte-xs);
  }
  .blokkeert {
    margin-left: var(--app-ruimte-xs);
    font-style: italic;
  }
</style>
