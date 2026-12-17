<!--
  Stromen (PSA 8.3, 8.4, API 3.3): the list of input streams and the table of streams and
  attributes; or the form of one stream: type, publisher, description and its attributes.
-->
<script lang="ts">
  import type { Id, Kanaal, Melding, Stroom, StroomInvoer } from '../diensten';
  import Attribuutkeuze from './Attribuutkeuze.svelte';
  import ConceptMelding from './ConceptMelding.svelte';
  import { foutTekst, omgeving, type Navigatie } from './context';
  import { algemeen, bekijkBij, bewaakInvoer, geraakteVelden, samen } from './formulier.svelte';
  import { KANAAL } from './labels';
  import { laadBij } from './laden.svelte';
  import Meldingenlijst from './Meldingenlijst.svelte';
  import NietOpgeslagen from './NietOpgeslagen.svelte';
  import PartijKeuze from './PartijKeuze.svelte';
  import OordeelLabel from './OordeelLabel.svelte';
  import TabelStromenEnAttributen from './TabelStromenEnAttributen.svelte';
  import Tekstveld from './Tekstveld.svelte';
  import Verwijderen from './Verwijderen.svelte';
  import Verwijzingen from './Verwijzingen.svelte';
  import Zin from './Zin.svelte';

  let { plek }: { plek: Navigatie } = $props();
  const o = omgeving();
  const d = o.diensten;
  const V = 'stroom';
  // svelte-ignore state_referenced_locally
  const id = plek.id;
  // svelte-ignore state_referenced_locally
  const formulier = Boolean(plek.id || plek.nieuw);
  // svelte-ignore state_referenced_locally
  const vooraf = plek.nieuw?.vooraf ?? {};
  /** Started from an attribute that does not come in yet: back to it after saving (DM-045). */
  const terug = vooraf.terug || null;

  const lijst = laadBij(
    (l) => d.opWijziging(l),
    () => d.lijstStromen(),
  );
  const partijen = laadBij(
    (l) => d.opWijziging(l),
    () => d.partijen(),
  );

  let invoer = $state<StroomInvoer>({ naam: '', type: 'Bericht', uitgever: null, beschrijving: '', attributen: vooraf.attribuut ? [vooraf.attribuut] : [] });
  let stroom = $state<Stroom | null>(null);
  let opgeslagen = $state<Melding[]>([]);
  async function laad(eerste: boolean) {
    if (!id) return;
    stroom = await d.leesStroom(id);
    opgeslagen = stroom.meldingen;
    if (eerste) invoer = stroom.invoer;
  }
  $effect(() => {
    void laad(true);
  });

  const voorbeeld = bekijkBij(
    () => invoer,
    (v) => d.bekijkStroom(v, id),
  );
  // DM-050: on a new form, messages show once their field was touched or the user saved.
  const raak = geraakteVelden(() => !id);
  const meldingen = $derived(raak.filter(samen(voorbeeld.waarde?.meldingen, opgeslagen)));

  /** Save the input; the id of the stream, or null if it did not succeed. */
  async function bewaar(): Promise<Id | null> {
    raak.alles();
    try {
      const v = $state.snapshot(invoer);
      const r = id ? await d.wijzigStroom(id, v) : await d.maakStroom(v);
      wacht.opgeslagen();
      o.meld(r.samenvatting);
      if (id) {
        opgeslagen = r.meldingen;
        await laad(false);
      } else if (terug) o.meld(`${r.samenvatting.replace(/\.$/, '')}. Je kunt nu een eis toevoegen.`);
      return r.id;
    } catch (fout) {
      o.meld(foutTekst(fout));
      return null;
    }
  }
  const wacht = bewaakInvoer(o, {
    wat: () => (id ? `stroom ${stroom?.invoer.naam ?? ''}` : 'de nieuwe stroom'),
    invoer: () => invoer,
    bewaar: async () => (await bewaar()) !== null,
    sleutel: `stroom:${id ?? 'nieuw'}`,
    // svelte-ignore state_referenced_locally
    plek: plek,
    herstel: (v) => (invoer = v as StroomInvoer),
  });
  async function opslaan(e: SubmitEvent) {
    e.preventDefault();
    const nieuw = await bewaar();
    if (nieuw && !id) o.gaNaar(terug ? { scherm: 'gegevens', soort: 'attribuut', id: terug } : { scherm: 'stromen', soort: 'stroom', id: nieuw });
  }
  async function verwijder() {
    if (!id) return;
    const r = await d.verwijderStroom(id);
    wacht.opgeslagen();
    o.meld(r.samenvatting);
    o.gaNaar({ scherm: 'stromen' });
  }
  const TYPEN: { type: Kanaal; uitleg: string }[] = [
    { type: 'Bericht', uitleg: 'De leverancier stuurt de gegevens in een bericht.' },
    { type: 'Opvraging', uitleg: 'De gegevens worden opgevraagd bij een register of andere bron.' },
    { type: 'Deskundigenbeoordeling', uitleg: 'Een deskundige beoordeelt en levert het oordeel.' },
  ];
</script>

{#if !formulier}
  <section aria-labelledby="stromen-kop">
    <h2 id="stromen-kop" tabindex="-1">Stromen</h2>
    <p>De stromen waarlangs gegevens binnenkomen. Leg per stroom vast welke attributen erin zitten; de app leidt daaruit de rol van elk attribuut af.</p>
    <div class="knoppen"><button type="button" class="hoofd" onclick={() => o.gaNaar({ scherm: 'stromen', nieuw: { soort: 'stroom' } })}>Stroom toevoegen</button></div>
    {#if lijst.waarde?.length}
      <ul class="kaal kaarten stromen">
        {#each lijst.waarde as s (s.stroom.id)}
          <li>
            <a href="#stromen" onclick={(e) => { e.preventDefault(); o.gaNaar({ scherm: 'stromen', soort: 'stroom', id: s.stroom.id }); }}>{s.stroom.naam}</a>
            ({KANAAL[s.type]}{s.extern ? ', extern' : ''})
            {#if s.meldingen.Blokkade}<OordeelLabel oordeel="Blokkade" /> {s.meldingen.Blokkade}{/if}
            {#if s.meldingen.Waarschuwing}<OordeelLabel oordeel="Waarschuwing" /> {s.meldingen.Waarschuwing}{/if}
            {#if s.zin}<br /><span class="uitleg">{s.zin}</span>{/if}
          </li>
        {/each}
      </ul>
    {:else if lijst.waarde}
      <p>Nog geen stromen.</p>
    {/if}
  </section>
  <TabelStromenEnAttributen diensten={d} gaNaar={o.gaNaarPlek} />
{:else}
  <section aria-labelledby="stroom-kop" {@attach wacht.volg} {@attach raak.volg}>
    <h2 id="stroom-kop" tabindex="-1">{id ? `Stroom ${stroom?.invoer.naam ?? ''}` : 'Nieuwe stroom'}</h2>
    <ConceptMelding {wacht} />
    <p><a href="#stromen" onclick={(e) => { e.preventDefault(); o.gaNaar({ scherm: 'stromen' }); }}>Alle stromen</a></p>
    <div class="twee">
      <form onsubmit={opslaan} aria-labelledby="stroom-kop">
        <Tekstveld label="Naam" bind:waarde={invoer.naam} vorm={V} veld="naam" {meldingen} />
        <fieldset data-veld="type">
          <legend>Type</legend>
          {#each TYPEN as t (t.type)}
            <label class="keuze"><input type="radio" name="stroomtype" value={t.type} bind:group={invoer.type} /> {KANAAL[t.type]}: <span class="uitleg-inline">{t.uitleg}</span></label>
          {/each}
        </fieldset>
        <PartijKeuze label="Uitgever" bind:waarde={invoer.uitgever} keuzes={partijen.waarde ?? []} vorm={V} veld="uitgever" {meldingen} uitleg="De partij die de gegevens van deze stroom levert." />
        <Tekstveld label="Beschrijving" bind:waarde={invoer.beschrijving} vorm={V} veld="beschrijving" regels={3} {meldingen} />
        <Attribuutkeuze bind:gekozen={invoer.attributen} legend="Attributen in deze stroom" />
        <Zin zin={voorbeeld.waarde?.zin || stroom?.zin} />
        <Meldingenlijst meldingen={algemeen(meldingen, ['naam', 'type', 'uitgever', 'beschrijving'])} />
        <div class="knoppen">
          <button type="submit" class="hoofd">Opslaan</button>
          <NietOpgeslagen gewijzigd={wacht.gewijzigd} />
          {#if id}<Verwijderen wat="Stroom" {verwijder} />{/if}
        </div>
      </form>
      {#if stroom}
        <dl aria-label="Afgeleid">
          <dt>Extern</dt>
          <dd>{stroom.extern ? 'Ja: eisen op deze stroom worden buiten het bericht uitgevoerd.' : 'Nee: eisen op deze stroom worden met het bericht uitgevoerd.'}</dd>
          <dt>Eisen op deze stroom</dt>
          <dd><Verwijzingen lijst={stroom.eisen} /></dd>
        </dl>
      {/if}
    </div>
  </section>
{/if}

<style>
  .stromen li {
    margin-bottom: var(--app-ruimte-s);
  }
  .keuze {
    display: block;
  }
  .uitleg-inline {
    color: var(--app-tekst-zacht);
  }
  dt {
    font-weight: 600;
  }
  dd {
    margin: 0 0 var(--app-ruimte-s);
  }
</style>
