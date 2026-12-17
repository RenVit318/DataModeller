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
    margin: 0.5em 0 1em;
    padding: 0.3em 1em 0.6em;
    border-left: 0.4em solid #8a5a00;
    background: #fff8e6;
  }
  .concept p {
    margin: 0.3em 0;
  }
</style>
