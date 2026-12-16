<!-- A list of parts, each a link to its screen; "geen" when empty. -->
<script lang="ts">
  import type { Verwijzing } from '../diensten';
  import { naarPlek, omgeving } from './context';

  let { lijst, leeg = 'Geen' }: { lijst: Verwijzing[]; leeg?: string } = $props();
  const o = omgeving();
</script>

{#if lijst.length}
  <ul class="kaal verwijzingen">
    {#each lijst as v (v.id)}
      <li><a href="#{v.soort}" onclick={(e) => { e.preventDefault(); o.gaNaar(naarPlek(v)); }}>{v.naam}</a></li>
    {/each}
  </ul>
{:else}
  <span>{leeg}</span>
{/if}

<style>
  /* Inline, separated by commas, so a reference reads as part of the sentence around it. */
  .verwijzingen {
    display: inline;
  }
  .verwijzingen li {
    display: inline;
  }
  .verwijzingen li + li::before {
    content: ', ';
  }
</style>
