<!-- A labelled choice from a list, with "nog niet gekozen" and the field's messages (PSA 8.9). -->
<script lang="ts">
  import type { Id, Keuze, Melding } from '../diensten';
  import { beschrevenDoor, veldId } from './formulier.svelte';
  import VeldMeldingen from './VeldMeldingen.svelte';

  let {
    label,
    waarde = $bindable(),
    keuzes,
    vorm,
    veld,
    meldingen = [],
    uitleg = '',
    leeg = 'Kies…',
  }: {
    label: string;
    waarde: Id | null;
    keuzes: Keuze[];
    vorm: string;
    veld: string;
    meldingen?: Melding[];
    uitleg?: string;
    leeg?: string;
  } = $props();
  const id = $derived(veldId(vorm, veld));
</script>

<div class="veld">
  <label for={id}>{label}</label>
  {#if uitleg}<span class="uitleg" id="{id}-uitleg">{uitleg}</span>{/if}
  <select
    {id}
    data-veld={veld}
    aria-describedby={beschrevenDoor(meldingen, vorm, veld, uitleg ? `${id}-uitleg` : undefined)}
    value={waarde ?? ''}
    onchange={(e) => (waarde = e.currentTarget.value || null)}
  >
    <option value="">{leeg}</option>
    {#each keuzes as k (k.id)}
      <option value={k.id}>{k.naam}</option>
    {/each}
  </select>
  <VeldMeldingen {meldingen} {vorm} {veld} />
</div>
