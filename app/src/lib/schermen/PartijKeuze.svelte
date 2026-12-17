<!--
  A choice of party with "Nieuwe partij" beside it (DM-049): the user adds a party without
  leaving the form, and the new party is chosen at once. A name typed but not yet added
  counts as unsaved input (DM-046).
-->
<script lang="ts">
  import { tick } from 'svelte';
  import type { Id, Keuze, Melding } from '../diensten';
  import { foutTekst, omgeving } from './context';
  import { veldId } from './formulier.svelte';
  import Keuzelijst from './Keuzelijst.svelte';

  let {
    label,
    waarde = $bindable(),
    keuzes,
    vorm,
    veld,
    meldingen = [],
    uitleg = '',
  }: {
    label: string;
    waarde: Id | null;
    keuzes: Keuze[];
    vorm: string;
    veld: string;
    meldingen?: Melding[];
    uitleg?: string;
  } = $props();

  const o = omgeving();
  const id = $derived(`${veldId(vorm, veld)}-nieuw`);
  let open = $state(false);
  let naam = $state('');
  let bezig = $state(false);
  let veldEl = $state<HTMLInputElement>();
  let knopEl = $state<HTMLButtonElement>();

  async function openen() {
    open = true;
    await tick();
    veldEl?.focus();
  }
  async function sluiten() {
    open = false;
    naam = '';
    await tick();
    knopEl?.focus();
  }
  /** Add the typed party and choose it; false if that did not succeed. */
  async function toevoegen(): Promise<boolean> {
    const n = naam.trim();
    if (!n) {
      o.meld('Typ eerst de naam van de partij.');
      veldEl?.focus();
      return false;
    }
    if (bezig) return false;
    bezig = true;
    try {
      // The same name twice is one party: choose the one that is there.
      const bestaand = keuzes.find((k) => k.naam.toLocaleLowerCase('nl') === n.toLocaleLowerCase('nl'));
      if (bestaand) {
        waarde = bestaand.id;
        o.meld(`Partij ${bestaand.naam} bestond al en is gekozen als ${label.toLowerCase()}.`);
      } else {
        const r = await o.diensten.maakPartij({ naam: n });
        waarde = r.id;
        o.meld(`Partij ${n} toegevoegd en gekozen als ${label.toLowerCase()}.`);
      }
      await sluiten();
      return true;
    } catch (fout) {
      o.meld(foutTekst(fout));
      return false;
    } finally {
      bezig = false;
    }
  }

  $effect(() =>
    o.bewaak({
      wat: () => `de nieuwe partij ${naam.trim()}`,
      gewijzigd: () => open && naam.trim() !== '',
      bewaar: toevoegen,
      eerst: true,
      weggooien: () => {
        open = false;
        naam = '';
      },
    }),
  );
</script>

<div class="partijkeuze">
  <Keuzelijst {label} bind:waarde {keuzes} {vorm} {veld} {meldingen} {uitleg} />
  {#if open}
    <div class="nieuw">
      <label for={id}>Naam van de nieuwe partij ({label.toLowerCase()})</label>
      <input
        {id}
        type="text"
        bind:this={veldEl}
        bind:value={naam}
        onkeydown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            void toevoegen();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            void sluiten();
          }
        }}
      />
      <div class="knoppen">
        <button type="button" class="hoofd" aria-disabled={bezig} onclick={toevoegen}>Partij toevoegen</button>
        <button type="button" onclick={sluiten}>Annuleren</button>
      </div>
    </div>
  {:else}
    <button type="button" class="open" bind:this={knopEl} onclick={openen} aria-label="Nieuwe partij als {label.toLowerCase()}">Nieuwe partij</button>
  {/if}
</div>

<style>
  .partijkeuze {
    margin-bottom: var(--app-ruimte-m);
  }
  .partijkeuze :global(.veld) {
    margin-bottom: var(--app-ruimte-s);
  }
  .nieuw {
    border-left: var(--app-rand-accent) solid var(--app-accent-lijn);
    padding-left: var(--app-ruimte-m);
  }
  .nieuw label {
    display: block;
    font-weight: 600;
  }
</style>
