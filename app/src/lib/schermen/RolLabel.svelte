<script lang="ts">
  import type { Rol } from '../diensten';
  import { ROL_ICOON } from './labels';

  let { rol }: { rol: Rol } = $props();
</script>

<span class="rol"><span aria-hidden="true">{ROL_ICOON[rol]}</span> {rol}</span>

<style>
  .rol {
    display: inline-block;
    padding: 0 0.4em;
    border: 1px solid #555;
    border-radius: 0.25em;
    white-space: nowrap;
  }
</style>
