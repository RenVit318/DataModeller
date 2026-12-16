<!-- Form of a data collection (API 3.4): name and definition, with its attributes. -->
<script lang="ts">
  import type { Gegevensverzameling, GegevensverzamelingInvoer, Melding } from '../diensten';
  import { foutTekst, omgeving, type Navigatie } from './context';
  import { algemeen, bekijkBij, samen } from './formulier.svelte';
  import Meldingenlijst from './Meldingenlijst.svelte';
  import Tekstveld from './Tekstveld.svelte';
  import Verwijderen from './Verwijderen.svelte';
  import Verwijzingen from './Verwijzingen.svelte';
  import Zin from './Zin.svelte';

  let { plek }: { plek: Navigatie } = $props();
  const o = omgeving();
  const d = o.diensten;
  const V = 'gegevensverzameling';
  // svelte-ignore state_referenced_locally
  const id = plek.id;

  let invoer = $state<GegevensverzamelingInvoer>({ naam: '', definitie: '' });
  let gv = $state<Gegevensverzameling | null>(null);
  let opgeslagen = $state<Melding[]>([]);
  async function laad(eerste: boolean) {
    if (!id) return;
    gv = await d.leesGegevensverzameling(id);
    opgeslagen = gv.meldingen;
    if (eerste) invoer = gv.invoer;
  }
  $effect(() => {
    void laad(true);
  });
  const voorbeeld = bekijkBij(
    () => invoer,
    (v) => d.bekijkGegevensverzameling(v, id),
  );
  const meldingen = $derived(samen(voorbeeld.waarde?.meldingen, opgeslagen));

  async function opslaan(e: SubmitEvent) {
    e.preventDefault();
    try {
      const v = $state.snapshot(invoer);
      const r = id ? await d.wijzigGegevensverzameling(id, v) : await d.maakGegevensverzameling(v);
      o.meld(r.samenvatting);
      if (id) {
        opgeslagen = r.meldingen;
        await laad(false);
      } else o.gaNaar({ scherm: 'gegevens', soort: 'gegevensverzameling', id: r.id });
    } catch (fout) {
      o.meld(foutTekst(fout));
    }
  }
  async function verwijder() {
    if (!id) return;
    o.meld((await d.verwijderGegevensverzameling(id)).samenvatting);
    o.gaNaar({ scherm: 'gegevens' });
  }
</script>

<section aria-labelledby="gv-kop">
  <h2 id="gv-kop" tabindex="-1">{id ? `Gegevensverzameling ${gv?.invoer.naam ?? ''}` : 'Nieuwe gegevensverzameling'}</h2>
  <p><a href="#gegevens" onclick={(e) => { e.preventDefault(); o.gaNaar({ scherm: 'gegevens' }); }}>Alle gegevens</a></p>
  <form onsubmit={opslaan} aria-labelledby="gv-kop">
    <Tekstveld label="Naam" bind:waarde={invoer.naam} vorm={V} veld="naam" {meldingen} />
    <Tekstveld label="Definitie" bind:waarde={invoer.definitie} vorm={V} veld="definitie" regels={3} {meldingen} uitleg="Wat één exemplaar is, in gewone woorden." />
    <Zin zin={voorbeeld.waarde?.zin || gv?.zin} />
    <Meldingenlijst meldingen={algemeen(meldingen, ['naam', 'definitie'])} />
    <div class="knoppen">
      <button type="submit" class="hoofd">Opslaan</button>
      {#if id}<Verwijderen wat="Gegevensverzameling" {verwijder} />{/if}
    </div>
  </form>
  {#if gv && id}
    <h3>Attributen</h3>
    <Verwijzingen lijst={gv.attributen} leeg="Nog geen attributen." />
    <div class="knoppen">
      <button type="button" onclick={() => o.gaNaar({ scherm: 'gegevens', nieuw: { soort: 'attribuut', vooraf: { gegevensverzameling: id } } })}>Attribuut toevoegen</button>
    </div>
  {/if}
</section>
