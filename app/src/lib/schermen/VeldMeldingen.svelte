<!-- Messages about one field, next to it and linked with aria-describedby (PSA 8.9). -->
<script lang="ts">
  import type { Melding } from '../diensten';
  import { vanVeld, veldId } from './formulier.svelte';
  import OordeelLabel from './OordeelLabel.svelte';

  let { meldingen, vorm, veld }: { meldingen: Melding[]; vorm: string; veld: string } = $props();
  const lijst = $derived(vanVeld(meldingen, veld));
</script>

{#if lijst.length}
  <ul class="kaal veldmeldingen" id="{veldId(vorm, veld)}-meldingen">
    {#each lijst as m (m.sleutel)}
      <li><OordeelLabel oordeel={m.oordeel} />: {m.tekstBijVeld}</li>
    {/each}
  </ul>
{/if}

<style>
  .veldmeldingen {
    margin: var(--app-ruimte-xs) 0 0;
    font-size: 0.95em;
  }
</style>
