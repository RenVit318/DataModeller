<!--
  The test cases of an attribute, requirement or derivation rule with the outcome of the last
  run, written the same way as the list on Testgevallen (DM-048).
-->
<script lang="ts">
  import type { TestgevalRegel } from '../diensten';
  import { UITKOMST_ICOON, VERWACHTING } from './labels';
  import Verwijzingen from './Verwijzingen.svelte';

  let { regels, leeg = 'Nog geen testgevallen.' }: { regels: TestgevalRegel[]; leeg?: string } = $props();
</script>

{#if regels.length}
  <ul class="kaal">
    {#each regels as t (t.testgeval.id)}
      <li>
        <Verwijzingen lijst={[t.testgeval]} />: {VERWACHTING[t.verwachting]}, <span aria-hidden="true">{UITKOMST_ICOON[t.uitkomst]}</span>
        {t.uitkomst}{t.verouderd ? ' (van vóór de laatste wijziging)' : ''}
      </li>
    {/each}
  </ul>
{:else}
  <p>{leeg}</p>
{/if}
