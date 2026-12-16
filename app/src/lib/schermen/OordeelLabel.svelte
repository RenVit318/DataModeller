<script lang="ts">
  import type { Oordeel } from '../diensten';
  import { OORDEEL_ICOON } from './labels';

  let { oordeel }: { oordeel: Oordeel } = $props();
</script>

<span class="oordeel {oordeel.toLowerCase()}"><span aria-hidden="true">{OORDEEL_ICOON[oordeel]}</span> {oordeel}</span>

<style>
  .oordeel {
    font-weight: 600;
    white-space: nowrap;
  }
  /* Text colours with a contrast of at least 4.5:1 on white (PSA 8.9). */
  .blokkade {
    color: #9b1c1c;
  }
  .waarschuwing {
    color: #7a4100;
  }
  .informatie {
    color: #1e4f8a;
  }
</style>
