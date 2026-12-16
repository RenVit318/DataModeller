<!-- The read-back sentence under a form (PSA 8.1, chapter 7). Always text, never HTML (API 1 point 6). -->
<script lang="ts">
  let { zin, kop = 'In gewone taal' }: { zin: string | null | undefined; kop?: string } = $props();
</script>

<section class="zin" aria-label={kop}>
  <h3>{kop}</h3>
  <p>{zin || 'Vul het formulier in; de zin verschijnt hier.'}</p>
</section>

<style>
  .zin {
    margin: var(--app-ruimte-l) 0;
    padding: var(--app-ruimte-m) var(--app-ruimte-l);
    border-left: var(--app-rand-accent) solid var(--app-informatie-lijn);
    border-radius: 0 var(--app-hoek) var(--app-hoek) 0;
    background: var(--app-informatie-vlak);
    max-width: var(--app-veldbreedte);
    box-sizing: border-box;
  }
  .zin h3 {
    margin: 0;
    font-size: var(--basis-text-font-size-sm);
    color: var(--basis-color-info-color-document);
    text-transform: none;
  }
  .zin p {
    margin: var(--app-ruimte-xs) 0 0;
    font-size: var(--basis-text-font-size-md);
  }
</style>
