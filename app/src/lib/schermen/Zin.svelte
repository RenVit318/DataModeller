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
    margin: 1em 0;
    padding: 0.5em 0.8em;
    border-left: 4px solid #1e4f8a;
    background: #f0f5fb;
  }
  .zin h3 {
    margin: 0;
    font-size: 1em;
  }
  .zin p {
    margin: 0.2em 0 0;
  }
</style>
