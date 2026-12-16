<!-- A labelled text field (one line or several), with its messages (PSA 8.9). -->
<script lang="ts">
  import type { Melding } from '../diensten';
  import { beschrevenDoor, veldId } from './formulier.svelte';
  import VeldMeldingen from './VeldMeldingen.svelte';

  let {
    label,
    waarde = $bindable(),
    vorm,
    veld,
    meldingen = [],
    uitleg = '',
    regels = 1,
    inputmode,
  }: {
    label: string;
    waarde: string;
    vorm: string;
    veld: string;
    meldingen?: Melding[];
    uitleg?: string;
    regels?: number;
    inputmode?: 'decimal' | 'text';
  } = $props();
  const id = $derived(veldId(vorm, veld));
  const door = $derived(beschrevenDoor(meldingen, vorm, veld, uitleg ? `${id}-uitleg` : undefined));
</script>

<div class="veld">
  <label for={id}>{label}</label>
  {#if uitleg}<span class="uitleg" id="{id}-uitleg">{uitleg}</span>{/if}
  {#if regels > 1}
    <textarea {id} data-veld={veld} rows={regels} aria-describedby={door} bind:value={waarde}></textarea>
  {:else}
    <input {id} data-veld={veld} type="text" {inputmode} aria-describedby={door} bind:value={waarde} />
  {/if}
  <VeldMeldingen {meldingen} {vorm} {veld} />
</div>
