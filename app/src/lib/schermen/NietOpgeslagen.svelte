<!-- Shown next to the save button while the form holds input that is not saved (DM-046). -->
<script lang="ts">
  let { gewijzigd }: { gewijzigd: boolean } = $props();
</script>

{#if gewijzigd}
  <span class="niet-opgeslagen"><span aria-hidden="true">●</span> Nog niet opgeslagen</span>
{/if}

<style>
  .niet-opgeslagen {
    align-self: center;
    color: var(--app-waarschuwing);
    font-weight: var(--basis-text-font-weight-bold);
  }
</style>
