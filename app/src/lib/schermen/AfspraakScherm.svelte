<!--
  Afspraak (PSA 8.3, API 3.2): the agreement (GDO) between supplier and consumer, the data
  product's metadata, and which attributes the consumer receives (the output, PSA 4.2).
-->
<script lang="ts">
  import type { AfspraakInvoer, Id, Keuze, Verwijzing } from '../diensten';
  import ConceptMelding from './ConceptMelding.svelte';
  import { foutTekst, omgeving } from './context';
  import { algemeen, bekijkBij, bewaakInvoer, samen } from './formulier.svelte';
  import Keuzelijst from './Keuzelijst.svelte';
  import { laadBij } from './laden.svelte';
  import Meldingenlijst from './Meldingenlijst.svelte';
  import NietOpgeslagen from './NietOpgeslagen.svelte';
  import Tekstveld from './Tekstveld.svelte';
  import Zin from './Zin.svelte';

  const o = omgeving();
  const d = o.diensten;
  const V = 'afspraak';

  let invoer = $state<AfspraakInvoer>({ pakketTitel: '', maker: null, leverancier: null, afnemer: null, titel: '', beschrijving: '', uitgever: null });
  let output = $state<Id[]>([]);
  let geladen = $state(false);
  let opgeslagenZin = $state('');
  let opgeslagenMeldingen = $state<Awaited<ReturnType<typeof d.leesAfspraak>>['meldingen']>([]);

  const partijen = laadBij(
    (l) => d.opWijziging(l),
    () => d.partijen(),
  );
  const attributen = laadBij(
    (l) => d.opWijziging(l),
    () => d.attributen({}),
  );

  async function laad() {
    const a = await d.leesAfspraak();
    opgeslagenMeldingen = a.meldingen;
    opgeslagenZin = a.zin;
    if (!geladen) {
      invoer = a.invoer;
      output = a.output.map((v) => v.id);
      geladen = true;
    }
  }
  $effect(() => {
    void laad();
  });

  const voorbeeld = bekijkBij(
    () => invoer,
    (v) => d.bekijkAfspraak(v),
  );
  const meldingen = $derived(samen(voorbeeld.waarde?.meldingen, opgeslagenMeldingen));

  /** Save the agreement and the output; false if it did not succeed. */
  async function bewaar(): Promise<boolean> {
    try {
      // A party typed but not yet added is added first, so it is not lost either.
      if (nieuwePartij.trim() && !(await partijToevoegen())) return false;
      const r = await d.wijzigAfspraak($state.snapshot(invoer));
      const u = await d.zetOutput($state.snapshot(output));
      wacht.opgeslagen();
      opgeslagenMeldingen = samen(r.meldingen, u.meldingen);
      o.meld(u.samenvatting || r.samenvatting);
      await laad();
      return true;
    } catch (fout) {
      o.meld(foutTekst(fout));
      return false;
    }
  }
  async function opslaan(e: SubmitEvent) {
    e.preventDefault();
    await bewaar();
  }

  let nieuwePartij = $state('');
  const wacht = bewaakInvoer(o, {
    wat: () => 'de afspraak',
    invoer: () => ({ invoer, output, nieuwePartij }),
    bewaar,
    sleutel: 'afspraak',
    plek: { scherm: 'afspraak' },
    herstel: (v) => {
      const c = v as { invoer: AfspraakInvoer; output: Id[]; nieuwePartij: string };
      invoer = c.invoer;
      output = c.output;
      nieuwePartij = c.nieuwePartij;
    },
  });
  async function partijToevoegen(): Promise<boolean> {
    const naam = nieuwePartij.trim();
    if (!naam) return true;
    try {
      const r = await d.maakPartij({ naam });
      nieuwePartij = '';
      o.meld(`Partij ${naam} toegevoegd. ${r.samenvatting}`);
      return true;
    } catch (fout) {
      o.meld(foutTekst(fout));
      return false;
    }
  }

  const keuzes = $derived<Keuze[]>(partijen.waarde ?? []);
  const VELDEN = ['pakketTitel', 'maker', 'leverancier', 'afnemer', 'titel', 'beschrijving', 'uitgever'];
  const metNaam = (lijst: Verwijzing[] | null) => lijst ?? [];
</script>

<section aria-labelledby="afspraak-kop" {@attach wacht.volg}>
  <h2 id="afspraak-kop" tabindex="-1">Afspraak</h2>
  <ConceptMelding {wacht} />
  <div class="twee">
    <form onsubmit={opslaan} aria-labelledby="afspraak-kop">
      <Tekstveld label="Naam van de specificatie" bind:waarde={invoer.pakketTitel} vorm={V} veld="pakketTitel" {meldingen} />
      <Keuzelijst label="Opgesteld door" bind:waarde={invoer.maker} {keuzes} vorm={V} veld="maker" {meldingen} />

      <fieldset>
        <legend>Gegevensleveringsovereenkomst</legend>
        <Keuzelijst label="Leverancier" bind:waarde={invoer.leverancier} {keuzes} vorm={V} veld="leverancier" {meldingen} />
        <Keuzelijst label="Afnemer" bind:waarde={invoer.afnemer} {keuzes} vorm={V} veld="afnemer" {meldingen} />
      </fieldset>

      <fieldset>
        <legend>Dataproduct</legend>
        <Tekstveld label="Titel" bind:waarde={invoer.titel} vorm={V} veld="titel" {meldingen} />
        <Tekstveld label="Beschrijving" bind:waarde={invoer.beschrijving} vorm={V} veld="beschrijving" regels={3} {meldingen} />
        <Keuzelijst label="Uitgever" bind:waarde={invoer.uitgever} {keuzes} vorm={V} veld="uitgever" {meldingen} />
      </fieldset>

      <fieldset>
        <legend>Wat de afnemer ontvangt</legend>
        <span class="uitleg">De attributen in het dataproduct. Hieruit en uit de stromen leidt de app de rol van elk attribuut af.</span>
        {#if metNaam(attributen.waarde).length}
          <ul class="kaal">
            {#each metNaam(attributen.waarde) as a (a.id)}
              <li>
                <label><input type="checkbox" value={a.id} bind:group={output} /> {a.naam}</label>
              </li>
            {/each}
          </ul>
        {:else}
          <p>Nog geen attributen. Leg ze vast onder Gegevens.</p>
        {/if}
      </fieldset>

      <Zin zin={voorbeeld.waarde?.zin || opgeslagenZin} />
      <Meldingenlijst meldingen={algemeen(meldingen, VELDEN)} />
      <div class="knoppen"><button type="submit" class="hoofd">Opslaan</button><NietOpgeslagen gewijzigd={wacht.gewijzigd} /></div>
    </form>

    <section aria-labelledby="partijen-kop">
      <h3 id="partijen-kop">Partijen</h3>
      {#if keuzes.length}
        <ul>
          {#each keuzes as p (p.id)}<li>{p.naam}</li>{/each}
        </ul>
      {:else}
        <p>Nog geen partijen.</p>
      {/if}
      <div class="veld">
        <label for="nieuwe-partij">Nieuwe partij</label>
        <input
          id="nieuwe-partij"
          type="text"
          bind:value={nieuwePartij}
          onkeydown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void partijToevoegen();
            }
          }}
        />
      </div>
      <button type="button" onclick={partijToevoegen}>Partij toevoegen</button>
    </section>
  </div>
</section>
