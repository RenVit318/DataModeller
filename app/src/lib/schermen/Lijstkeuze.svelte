<!--
  A choice from a list that comes from the app's configuration: quantity kinds, units, value
  lists (DM-035). A current value that is not in the list stays visible.
-->
<script lang="ts">
  import type { Id, Keuze, Melding } from '../diensten';
  import Keuzelijst from './Keuzelijst.svelte';

  let {
    label,
    waarde = $bindable(),
    laad,
    vorm,
    veld,
    meldingen = [],
    uitleg = '',
  }: {
    label: string;
    waarde: Id | null;
    laad: () => Promise<Keuze[]>;
    vorm: string;
    veld: string;
    meldingen?: Melding[];
    uitleg?: string;
  } = $props();

  let keuzes = $state<Keuze[]>([]);
  $effect(() => {
    void laad().then((k) => (keuzes = k));
  });
  const metHuidige = $derived(
    waarde && !keuzes.some((k) => k.id === waarde) ? [...keuzes, { id: waarde, naam: 'Huidige keuze (niet in de lijst)' }] : keuzes,
  );
</script>

<Keuzelijst {label} bind:waarde keuzes={metHuidige} {vorm} {veld} {meldingen} {uitleg} />
