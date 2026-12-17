<script lang="ts">
  import type { Oordeel } from '../diensten';
  import { OORDEEL_ICOON } from './labels';

  let { oordeel }: { oordeel: Oordeel } = $props();
</script>

<span class="oordeel {oordeel.toLowerCase()}"><span aria-hidden="true">{OORDEEL_ICOON[oordeel]}</span> {oordeel}</span>

<style>
  .oordeel {
    font-weight: var(--basis-text-font-weight-bold);
    white-space: nowrap;
  }
  /* Text colours of the theme's negative, warning and info sets: at least 4.5:1 on every surface of the app (PSA 8.9). */
  .blokkade {
    color: var(--app-blokkade);
  }
  .waarschuwing {
    color: var(--app-waarschuwing);
  }
  .informatie {
    color: var(--app-informatie);
  }
</style>
