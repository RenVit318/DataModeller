<!--
  A draft from earlier, kept when the tab was closed or reloaded before saving (DM-064): the
  user restores it on the form or throws it away. No browser dialog (PSA 8.9).
-->
<script lang="ts">
  import { wanneer } from './concepten';
  import type { Invoerwacht } from './formulier.svelte';

  let { wacht }: { wacht: Invoerwacht } = $props();
</script>

{#if wacht.concept}
  <div class="concept" role="region" aria-label="Niet-opgeslagen concept">
    <p>Er zijn wijzigingen van {wanneer(wacht.concept.tijd)} die niet zijn opgeslagen.</p>
    <div class="knoppen">
      <button type="button" class="hoofd" onclick={() => wacht.herstel()}>Wijzigingen herstellen</button>
      <button type="button" onclick={() => wacht.weggooien()}>Weggooien</button>
    </div>
  </div>
{/if}

<style>
  .concept {
    margin: var(--app-ruimte-s) 0 var(--app-ruimte-l);
    padding: var(--app-ruimte-xs) var(--app-ruimte-l) var(--app-ruimte-s);
    border-left: var(--app-rand-accent) solid var(--app-waarschuwing-lijn);
    border-radius: 0 var(--app-hoek) var(--app-hoek) 0;
    background: var(--app-waarschuwing-vlak);
    max-width: var(--app-veldbreedte);
    box-sizing: border-box;
  }
  .concept p {
    margin: var(--app-ruimte-xs) 0;
  }
</style>
