<!-- Something the app derived, read-only, with the reason (PSA 8.1, API 1 point 7). -->
<script lang="ts">
  import type { Snippet } from 'svelte';

  let { naam, waarom, children }: { naam: string; waarom: string; children: Snippet } = $props();
</script>

<div class="afgeleid">
  <dt>{naam}</dt>
  <dd>
    {@render children()}
    {#if waarom}<span class="waarom">{waarom}</span>{/if}
  </dd>
</div>

<style>
  .afgeleid dt {
    font-weight: 600;
  }
  .afgeleid dd {
    margin: 0 0 var(--app-ruimte-s);
  }
  .waarom {
    display: block;
    color: var(--app-tekst-zacht);
    font-size: 0.95em;
  }
</style>
