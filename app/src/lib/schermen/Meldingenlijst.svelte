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
    margin: 1em 0;
    padding: 0.5em 0.8em;
    border-left: 4px solid #7a4100;
    background: #fff8ee;
  }
  .meldingen h3 {
    margin: 0 0 0.3em;
    font-size: 1em;
  }
  .meldingen li + li {
    margin-top: 0.3em;
  }
  .blokkeert {
    margin-left: 0.3em;
    font-style: italic;
  }
</style>
