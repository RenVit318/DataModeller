<!--
  The app (PSA 8): the start screen until a specification is open, then the workspace.
  The services come in as a property so a test can pass its own; the app makes them itself.
-->
<script lang="ts">
  import { maakDiensten } from './lib/diensten';
  import Beginscherm from './lib/schermen/Beginscherm.svelte';
  import type { SchermDiensten } from './lib/schermen/context';
  import Werkruimte from './lib/schermen/Werkruimte.svelte';

  let { diensten = maakDiensten() }: { diensten?: SchermDiensten } = $props();
  let open = $state(false);
  let melding = $state('');
</script>

{#if open}
  <Werkruimte {diensten} {melding} sluit={() => (open = false)} />
{:else}
  <Beginscherm
    {diensten}
    geopend={(s) => {
      melding = s;
      open = true;
    }}
  />
{/if}
