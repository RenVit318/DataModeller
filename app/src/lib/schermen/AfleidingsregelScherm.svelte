<!--
  Afleidingsregels (PSA 8.3, 8.5, API 3.7): the rules in order of execution, or the form of one
  rule: the computed attribute, the formula in calculator notation and the read-back sentence.
  The conditions under which it runs and its position come as derived data.
-->
<script lang="ts">
  import type { Afleidingsregel, AfleidingsregelInvoer, Id, Melding } from '../diensten';
  import Afgeleid from './Afgeleid.svelte';
  import ConceptMelding from './ConceptMelding.svelte';
  import { foutTekst, omgeving, type Navigatie } from './context';
  import FormuleVeld from './FormuleVeld.svelte';
  import { algemeen, bekijkBij, bewaakInvoer, geraakteVelden, samen } from './formulier.svelte';
  import Keuzelijst from './Keuzelijst.svelte';
  import { laadBij } from './laden.svelte';
  import Meldingenlijst from './Meldingenlijst.svelte';
  import NietOpgeslagen from './NietOpgeslagen.svelte';
  import OordeelLabel from './OordeelLabel.svelte';
  import Tekstveld from './Tekstveld.svelte';
  import Verwijderen from './Verwijderen.svelte';
  import TestgevalRegels from './TestgevalRegels.svelte';
  import Verwijzingen from './Verwijzingen.svelte';
  import Zin from './Zin.svelte';

  let { plek }: { plek: Navigatie } = $props();
  const o = omgeving();
  const d = o.diensten;
  const V = 'afleidingsregel';
  // svelte-ignore state_referenced_locally
  const id = plek.id;
  // svelte-ignore state_referenced_locally
  const formulier = Boolean(plek.id || plek.nieuw);
  // svelte-ignore state_referenced_locally
  const vooraf = plek.nieuw?.vooraf ?? {};

  const lijst = laadBij(
    (l) => d.opWijziging(l),
    () => d.lijstAfleidingsregels(),
  );
  const attributen = laadBij(
    (l) => d.opWijziging(l),
    () => d.attributen({}),
  );

  let invoer = $state<AfleidingsregelInvoer>({ berekendAttribuut: vooraf.berekendAttribuut || null, formule: '', naam: '' });
  let regel = $state<Afleidingsregel | null>(null);
  let opgeslagen = $state<Melding[]>([]);
  async function laad(eerste: boolean) {
    if (!id) return;
    regel = await d.leesAfleidingsregel(id);
    opgeslagen = regel.meldingen;
    if (eerste) invoer = regel.invoer;
  }
  $effect(() => {
    void laad(true);
  });
  // The outcomes of the test cases follow every test run (DM-048).
  $effect(() => o.opTestRun(() => void laad(false)));
  const voorbeeld = bekijkBij(
    () => invoer,
    (v) => d.bekijkAfleidingsregel(v, id),
  );
  // DM-050: on a new form, messages show once their field was touched or the user saved.
  const raak = geraakteVelden(() => !id);
  const meldingen = $derived(raak.filter(samen(voorbeeld.waarde?.meldingen, opgeslagen)));
  // Until the preview of the form is there, the stored derived data.
  const bron = $derived(voorbeeld.waarde ?? regel);

  /** Save the input; the id of the rule, or null if it did not succeed. */
  async function bewaar(): Promise<Id | null> {
    raak.alles();
    try {
      const v = $state.snapshot(invoer);
      const r = id ? await d.wijzigAfleidingsregel(id, v) : await d.maakAfleidingsregel(v);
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
    wat: () => (id ? `afleidingsregel ${regel?.invoer.naam ?? ''}` : 'de nieuwe afleidingsregel'),
    invoer: () => invoer,
    bewaar: async () => (await bewaar()) !== null,
    sleutel: `afleidingsregel:${id ?? 'nieuw'}`,
    // svelte-ignore state_referenced_locally
    plek: plek,
    herstel: (v) => (invoer = v as AfleidingsregelInvoer),
  });
  async function opslaan(e: SubmitEvent) {
    e.preventDefault();
    const nieuw = await bewaar();
    if (nieuw && !id) o.gaNaar({ scherm: 'afleidingsregels', soort: 'afleidingsregel', id: nieuw });
  }
  async function verwijder() {
    if (!id) return;
    const r = await d.verwijderAfleidingsregel(id);
    wacht.opgeslagen();
    o.meld(r.samenvatting);
    o.gaNaar({ scherm: 'afleidingsregels' });
  }
</script>

{#if !formulier}
  <section aria-labelledby="regels-kop">
    <h2 id="regels-kop" tabindex="-1">Afleidingsregels</h2>
    <p>De regels in de volgorde waarin ze worden uitgevoerd. Een regel voeg je meestal toe vanaf het attribuut dat hij berekent.</p>
    <div class="knoppen"><button type="button" class="hoofd" onclick={() => o.gaNaar({ scherm: 'afleidingsregels', nieuw: { soort: 'afleidingsregel' } })}>Afleidingsregel toevoegen</button></div>
    {#if lijst.waarde?.length}
      <ol class="kaal kaarten regels">
        {#each lijst.waarde as r (r.regel.id)}
          <li>
            <a href="#afleidingsregels" onclick={(e) => { e.preventDefault(); o.gaNaar({ scherm: 'afleidingsregels', soort: 'afleidingsregel', id: r.regel.id }); }}>{r.regel.naam}</a>
            {#if r.berekendAttribuut}, berekent {r.berekendAttribuut.naam}{/if}
            {#if r.meldingen.Blokkade}<OordeelLabel oordeel="Blokkade" /> {r.meldingen.Blokkade}{/if}
            {#if r.meldingen.Waarschuwing}<OordeelLabel oordeel="Waarschuwing" /> {r.meldingen.Waarschuwing}{/if}
          </li>
        {/each}
      </ol>
    {:else if lijst.waarde}
      <p>Nog geen afleidingsregels.</p>
    {/if}
  </section>
{:else}
  <section aria-labelledby="regel-kop" {@attach wacht.volg} {@attach raak.volg}>
    <h2 id="regel-kop" tabindex="-1">{id ? `Afleidingsregel ${regel ? regel.invoer.naam || 'zonder naam' : ''}` : 'Nieuwe afleidingsregel'}</h2>
    <ConceptMelding {wacht} />
    <p><a href="#afleidingsregels" onclick={(e) => { e.preventDefault(); o.gaNaar({ scherm: 'afleidingsregels' }); }}>Alle afleidingsregels</a></p>
    <div class="twee">
      <form onsubmit={opslaan} aria-labelledby="regel-kop">
        <Keuzelijst label="Berekend attribuut" bind:waarde={invoer.berekendAttribuut} keuzes={attributen.waarde ?? []} vorm={V} veld="berekendAttribuut" {meldingen} />
        <FormuleVeld
          label="Formule"
          bind:waarde={invoer.formule}
          soort="formule"
          context={{ attribuut: invoer.berekendAttribuut }}
          vorm={V}
          veld="formule"
          {meldingen}
          uitleg="In rekenmachine-notatie met variabelenamen, zoals totaalgewicht / aantal_dieren."
        />
        <Tekstveld label="Naam" bind:waarde={invoer.naam} vorm={V} veld="naam" {meldingen} />
        <Zin zin={voorbeeld.waarde?.zin || regel?.zin} />
        <Meldingenlijst meldingen={algemeen(meldingen, ['berekendAttribuut', 'formule', 'naam'])} />
        <div class="knoppen">
          <button type="submit" class="hoofd">Opslaan</button>
          <NietOpgeslagen gewijzigd={wacht.gewijzigd} />
          {#if id}<Verwijderen wat="Afleidingsregel" {verwijder} />{/if}
        </div>
      </form>
      <div>
        {#if bron}
          {@const a = bron.afgeleid}
          <h3>Afgeleid</h3>
          <dl>
            <Afgeleid naam="Gelezen attributen" waarom={a.gelezenAttributen.waarom}><Verwijzingen lijst={a.gelezenAttributen.waarde} /></Afgeleid>
            <Afgeleid naam="Draait alleen als deze geslaagd zijn" waarom={a.voorwaarden.waarom}><Verwijzingen lijst={a.voorwaarden.waarde} /></Afgeleid>
            <Afgeleid naam="Volgorde" waarom={a.volgorde.waarom}>{a.volgorde.waarde}</Afgeleid>
          </dl>
        {/if}
        {#if id && regel}
          <h3>Testgevallen</h3>
          <TestgevalRegels regels={regel.testgevallen} nodig={['uitkomst']} />
          <button type="button" onclick={() => o.gaNaar({ scherm: 'testgevallen', nieuw: { soort: 'testgeval', vooraf: { onderwerp: id ?? '' } } })}>Testgeval toevoegen</button>
        {/if}
      </div>
    </div>
  </section>
{/if}
