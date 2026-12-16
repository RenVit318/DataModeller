<script lang="ts">
  import type { Rol } from '../diensten';
  import { ROL_ICOON } from './labels';

  let { rol }: { rol: Rol } = $props();
</script>

<span class="rol"><span aria-hidden="true">{ROL_ICOON[rol]}</span> {rol}</span>

<style>
  .rol {
    display: inline-block;
    padding: 0 var(--app-ruimte-s);
    border: var(--app-rand) solid var(--app-accent-lijn);
    border-radius: var(--basis-border-radius-round);
    background: var(--app-accent-heel-zacht);
    color: var(--basis-color-accent-1-color-document);
    font-size: var(--basis-text-font-size-sm);
    font-weight: var(--basis-text-font-weight-bold);
    white-space: nowrap;
  }
</style>
