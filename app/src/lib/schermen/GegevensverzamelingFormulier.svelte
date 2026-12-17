<!-- Form of a data collection (API 3.4): name and definition, with its attributes. -->
<script lang="ts">
  import type { Gegevensverzameling, GegevensverzamelingInvoer, Id, Melding } from '../diensten';
  import ConceptMelding from './ConceptMelding.svelte';
  import { foutTekst, omgeving, type Navigatie } from './context';
  import { algemeen, bekijkBij, bewaakInvoer, geraakteVelden, samen } from './formulier.svelte';
  import Meldingenlijst from './Meldingenlijst.svelte';
  import NietOpgeslagen from './NietOpgeslagen.svelte';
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
  // DM-050: on a new form, messages show once their field was touched or the user saved.
  const raak = geraakteVelden(() => !id);
  const meldingen = $derived(raak.filter(samen(voorbeeld.waarde?.meldingen, opgeslagen)));

  /** Save the input; the id of the data collection, or null if it did not succeed. */
  async function bewaar(): Promise<Id | null> {
    raak.alles();
    try {
      const v = $state.snapshot(invoer);
      const r = id ? await d.wijzigGegevensverzameling(id, v) : await d.maakGegevensverzameling(v);
      wacht.opgeslagen();
      o.meld(r.samenvatting);
      if (id) {
        opgeslagen = r.meldingen;
        await laad(false);
      }
      return r.id;
    } catch (fout) {
      o.meld(foutTekst(fout));
      return null;
    }
  }
  const wacht = bewaakInvoer(o, {
    wat: () => (id ? `gegevensverzameling ${gv?.invoer.naam ?? ''}` : 'de nieuwe gegevensverzameling'),
    invoer: () => invoer,
    bewaar: async () => (await bewaar()) !== null,
    sleutel: `gegevensverzameling:${id ?? 'nieuw'}`,
    // svelte-ignore state_referenced_locally
    plek: plek,
    herstel: (v) => (invoer = v as GegevensverzamelingInvoer),
  });
  async function opslaan(e: SubmitEvent) {
    e.preventDefault();
    const nieuw = await bewaar();
    if (nieuw && !id) o.gaNaar({ scherm: 'gegevens', soort: 'gegevensverzameling', id: nieuw });
  }
  async function verwijder() {
    if (!id) return;
    const r = await d.verwijderGegevensverzameling(id);
    wacht.opgeslagen();
    o.meld(r.samenvatting);
    o.gaNaar({ scherm: 'gegevens' });
  }
</script>

<section aria-labelledby="gv-kop" {@attach wacht.volg} {@attach raak.volg}>
  <h2 id="gv-kop" tabindex="-1">{id ? `Gegevensverzameling ${gv?.invoer.naam ?? ''}` : 'Nieuwe gegevensverzameling'}</h2>
  <ConceptMelding {wacht} />
  <p><a href="#gegevens" onclick={(e) => { e.preventDefault(); o.gaNaar({ scherm: 'gegevens' }); }}>Alle gegevens</a></p>
  <form onsubmit={opslaan} aria-labelledby="gv-kop">
    <Tekstveld label="Naam" bind:waarde={invoer.naam} vorm={V} veld="naam" {meldingen} />
    <Tekstveld label="Definitie" bind:waarde={invoer.definitie} vorm={V} veld="definitie" regels={3} {meldingen} uitleg="Wat één exemplaar is, in gewone woorden." />
    <Zin zin={voorbeeld.waarde?.zin || gv?.zin} />
    <Meldingenlijst meldingen={algemeen(meldingen, ['naam', 'definitie'])} />
    <div class="knoppen">
      <button type="submit" class="hoofd">Opslaan</button>
      <NietOpgeslagen gewijzigd={wacht.gewijzigd} />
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
