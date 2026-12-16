<!-- Remove a part in two steps, without a browser dialog (PSA 8.9). -->
<script lang="ts">
  let { wat, verwijder }: { wat: string; verwijder: () => Promise<void> } = $props();
  let vragen = $state(false);
  let bezig = $state(false);
  let jaKnop = $state<HTMLButtonElement>();

  async function ja() {
    bezig = true;
    try {
      await verwijder();
    } finally {
      bezig = false;
      vragen = false;
    }
  }
  $effect(() => {
    if (vragen) jaKnop?.focus();
  });
</script>

{#if vragen}
  <span role="group" aria-label="{wat} verwijderen">
    {wat} verwijderen?
    <button type="button" bind:this={jaKnop} aria-disabled={bezig} onclick={ja}>Ja, verwijderen</button>
    <button type="button" onclick={() => (vragen = false)}>Annuleren</button>
  </span>
{:else}
  <button type="button" onclick={() => (vragen = true)}>Verwijderen</button>
{/if}
