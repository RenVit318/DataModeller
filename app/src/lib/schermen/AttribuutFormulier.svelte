<!--
  The screen of an attribute, the hub of the work (PSA 8.1, 8.3, API 3.4): the definition by the
  Raamwerk Attribuutdefinitie, the derived role with its reason, the stream it comes in through,
  the requirements that test or use it, its derivation rule and its test cases. From here the
  user adds a requirement or a derivation rule (N3).
-->
<script lang="ts">
  import { tick } from 'svelte';
  import type { Attribuut, AttribuutInvoer, DatatypeKeuze, Id, Keuze, Melding, Oordeel } from '../diensten';
  import Afgeleid from './Afgeleid.svelte';
  import ConceptMelding from './ConceptMelding.svelte';
  import { foutTekst, omgeving, type Navigatie } from './context';
  import { algemeen, bekijkBij, beschrevenDoor, bewaakInvoer, geraakteVelden, samen, veldId } from './formulier.svelte';
  import Keuzelijst from './Keuzelijst.svelte';
  import { KANAAL, OORDELEN } from './labels';
  import { laadBij } from './laden.svelte';
  import Lijstkeuze from './Lijstkeuze.svelte';
  import Meldingenlijst from './Meldingenlijst.svelte';
  import NietOpgeslagen from './NietOpgeslagen.svelte';
  import OpnemenInStroom from './OpnemenInStroom.svelte';
  import OordeelLabel from './OordeelLabel.svelte';
  import RolLabel from './RolLabel.svelte';
  import Tekstveld from './Tekstveld.svelte';
  import VeldMeldingen from './VeldMeldingen.svelte';
  import Verwijderen from './Verwijderen.svelte';
  import TestgevalRegels from './TestgevalRegels.svelte';
  import Verwijzingen from './Verwijzingen.svelte';
  import Zin from './Zin.svelte';

  let { plek }: { plek: Navigatie } = $props();
  const o = omgeving();
  const d = o.diensten;
  const V = 'attribuut';
  // svelte-ignore state_referenced_locally
  const id = plek.id;
  // svelte-ignore state_referenced_locally
  const vooraf = plek.nieuw?.vooraf ?? {};

  const boom = laadBij(
    (l) => d.opWijziging(l),
    () => d.boomGegevens(),
  );
  let datatypen = $state<DatatypeKeuze[]>([]);
  $effect(() => {
    void d.datatypen().then((x) => (datatypen = x));
  });
  const verzamelingen = $derived<Keuze[]>((boom.waarde ?? []).map((g) => ({ id: g.gegevensverzameling.id, naam: g.gegevensverzameling.naam })));

  let invoer = $state<AttribuutInvoer>({
    naam: '',
    definitie: '',
    gegevensverzameling: vooraf.gegevensverzameling ?? '',
    datatype: 'tekst',
    verplicht: true,
    meerdereWaarden: false,
    oordeelBijFout: 'Blokkade',
  });
  let attribuut = $state<Attribuut | null>(null);
  let opgeslagen = $state<Melding[]>([]);
  let variabelenaam = $state('');
  async function laad(eerste: boolean) {
    if (!id) return;
    attribuut = await d.leesAttribuut(id);
    opgeslagen = attribuut.meldingen;
    if (eerste) {
      invoer = attribuut.invoer;
      variabelenaam = attribuut.variabelenaam;
    }
  }
  $effect(() => {
    void laad(true);
  });
  // The outcomes of the test cases follow every test run (DM-048).
  $effect(() => o.opTestRun(() => void laad(false)));

  /** Only the fields that belong to the chosen datatype (PSA 4.1). */
  function schoon(v: AttribuutInvoer): AttribuutInvoer {
    const uit: AttribuutInvoer = { ...v };
    if (uit.datatype !== 'tekst') delete uit.eenTeken;
    if (uit.datatype !== 'hoeveelheid') delete uit.grootheid;
    if (uit.datatype !== 'hoeveelheid' && uit.datatype !== 'bedrag') delete uit.eenheid;
    if (uit.datatype !== 'waardelijst') delete uit.waardelijst;
    if (uit.datatype !== 'verwijzing') delete uit.verwijstNaar;
    if (!uit.grootheid) delete uit.grootheid;
    if (!uit.eenheid) delete uit.eenheid;
    if (!uit.waardelijst) delete uit.waardelijst;
    if (!uit.verwijstNaar) delete uit.verwijstNaar;
    return uit;
  }

  const voorbeeld = bekijkBij(
    () => invoer,
    (v) => d.bekijkAttribuut(schoon(v), id),
  );
  let naamMeldingen = $state<Melding[]>([]);
  // DM-050: on a new form, messages show once their field was touched or the user saved.
  const raak = geraakteVelden(() => !id);
  const meldingen = $derived(raak.filter(samen(voorbeeld.waarde?.meldingen, naamMeldingen, opgeslagen)));

  /** Save the input; the id of the attribute, or null if it did not succeed. */
  async function bewaar(): Promise<Id | null> {
    raak.alles();
    try {
      const v = schoon($state.snapshot(invoer));
      const r = id ? await d.wijzigAttribuut(id, v) : await d.maakAttribuut(v);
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
  async function opslaan(e: SubmitEvent) {
    e.preventDefault();
    const nieuw = await bewaar();
    if (nieuw && !id) o.gaNaar({ scherm: 'gegevens', soort: 'attribuut', id: nieuw });
  }

  /** Rename the variable; its (possibly new) id, or null if the name was not changed. */
  async function hernoem(): Promise<Id | null> {
    if (!id) return null;
    try {
      const check = await d.bekijkVariabelenaam(id, variabelenaam);
      naamMeldingen = check.meldingen;
      if (!check.geldig) {
        o.meld('De variabelenaam is niet gewijzigd.');
        return null;
      }
      const r = await d.wijzigVariabelenaam(id, variabelenaam);
      o.meld(r.aangepast.length ? `${r.samenvatting}. Aangepast: ${r.aangepast.map((a) => a.naam).join(', ')}.` : r.samenvatting);
      return r.id;
    } catch (fout) {
      o.meld(foutTekst(fout));
      return null;
    }
  }
  async function naamWijzigen() {
    // Saves the other fields too: the screen opens anew under the attribute's new id.
    if (wacht.gewijzigd && !(await bewaar())) return;
    const nieuw = await hernoem();
    // The id may follow the variable name: show the attribute under its new id.
    if (nieuw) {
      wacht.opgeslagen();
      o.gaNaar({ scherm: 'gegevens', soort: 'attribuut', id: nieuw });
    }
  }
  const wacht = bewaakInvoer(o, {
    wat: () => (id ? `attribuut ${attribuut?.invoer.naam ?? ''}` : 'het nieuwe attribuut'),
    invoer: () => ({ invoer, variabelenaam }),
    // A changed variable name is renamed too, as with the button next to it.
    bewaar: async () => (await bewaar()) !== null && (!attribuut || variabelenaam === attribuut.variabelenaam || (await hernoem()) !== null),
    sleutel: `attribuut:${id ?? 'nieuw'}`,
    // svelte-ignore state_referenced_locally
    plek: plek,
    herstel: (v) => {
      const c = v as { invoer: AttribuutInvoer; variabelenaam: string };
      invoer = c.invoer;
      variabelenaam = c.variabelenaam;
    },
  });

  /** After the attribute joined a stream: reload, then put focus on the button that adds a requirement (N3). */
  let eisKnop = $state<HTMLButtonElement | null>(null);
  async function naOpnemen() {
    await laad(false);
    await tick();
    eisKnop?.focus();
  }

  async function verwijder() {
    if (!id) return;
    const r = await d.verwijderAttribuut(id);
    wacht.opgeslagen();
    o.meld(r.samenvatting);
    o.gaNaar({ scherm: 'gegevens' });
  }

  const gekozenType = $derived(datatypen.find((x) => x.code === invoer.datatype));
  const VELDEN = ['naam', 'definitie', 'gegevensverzameling', 'datatype', 'verplicht', 'meerdereWaarden', 'eenTeken', 'grootheid', 'eenheid', 'waardelijst', 'verwijstNaar', 'oordeelBijFout', 'variabelenaam'];
  const grootheden = () => d.grootheden();
  const eenheden = $derived.by(() => {
    const g = invoer.datatype === 'hoeveelheid' ? invoer.grootheid : undefined;
    return () => d.eenheden(g ? { grootheid: g } : {});
  });
  const waardelijsten = () => d.waardelijsten();
  const oordeelNaam = (x: Oordeel) => x;
</script>

<section aria-labelledby="attribuut-kop" {@attach wacht.volg} {@attach raak.volg}>
  <h2 id="attribuut-kop" tabindex="-1">{id ? `Attribuut ${attribuut?.invoer.naam ?? ''}` : 'Nieuw attribuut'}</h2>
  <ConceptMelding {wacht} />
  <p><a href="#gegevens" onclick={(e) => { e.preventDefault(); o.gaNaar({ scherm: 'gegevens' }); }}>Alle gegevens</a></p>
  {#if attribuut}
    <p class="rol">Rol: <RolLabel rol={attribuut.rol.waarde} /> <span class="uitleg">{attribuut.rol.waarom}</span></p>
  {/if}
  <div class="twee">
    <form onsubmit={opslaan} aria-labelledby="attribuut-kop">
      <Tekstveld label="Naam" bind:waarde={invoer.naam} vorm={V} veld="naam" {meldingen} />
      <Tekstveld label="Definitie" bind:waarde={invoer.definitie} vorm={V} veld="definitie" regels={3} {meldingen} uitleg="Wat het attribuut betekent, in gewone woorden (Raamwerk Attribuutdefinitie)." />
      <Keuzelijst label="Gegevensverzameling" bind:waarde={() => invoer.gegevensverzameling || null, (v) => (invoer.gegevensverzameling = v ?? '')} keuzes={verzamelingen} vorm={V} veld="gegevensverzameling" {meldingen} />

      <div class="veld">
        <label for={veldId(V, 'datatype')}>Datatype</label>
        <select id={veldId(V, 'datatype')} data-veld="datatype" bind:value={invoer.datatype} aria-describedby={beschrevenDoor(meldingen, V, 'datatype', `${veldId(V, 'datatype')}-uitleg`)}>
          {#each datatypen as t (t.code)}<option value={t.code}>{t.naam}</option>{/each}
        </select>
        <span class="uitleg" id="{veldId(V, 'datatype')}-uitleg">{gekozenType?.uitleg ?? ''}</span>
        <VeldMeldingen {meldingen} vorm={V} veld="datatype" />
      </div>

      {#if invoer.datatype === 'tekst'}
        <div class="veld"><label><input type="checkbox" data-veld="eenTeken" bind:checked={invoer.eenTeken} /> Eén teken</label></div>
      {:else if invoer.datatype === 'hoeveelheid'}
        <Lijstkeuze label="Grootheid" bind:waarde={() => invoer.grootheid ?? null, (v) => (invoer.grootheid = v ?? undefined)} laad={grootheden} vorm={V} veld="grootheid" {meldingen} />
        <Lijstkeuze label="Eenheid" bind:waarde={() => invoer.eenheid ?? null, (v) => (invoer.eenheid = v ?? undefined)} laad={eenheden} vorm={V} veld="eenheid" {meldingen} />
      {:else if invoer.datatype === 'bedrag'}
        <Lijstkeuze label="Valuta" bind:waarde={() => invoer.eenheid ?? null, (v) => (invoer.eenheid = v ?? undefined)} laad={eenheden} vorm={V} veld="eenheid" {meldingen} />
      {:else if invoer.datatype === 'waardelijst'}
        <Lijstkeuze label="Waardelijst" bind:waarde={() => invoer.waardelijst ?? null, (v) => (invoer.waardelijst = v ?? undefined)} laad={waardelijsten} vorm={V} veld="waardelijst" {meldingen} />
      {:else if invoer.datatype === 'verwijzing'}
        <Keuzelijst label="Verwijst naar" bind:waarde={() => invoer.verwijstNaar ?? null, (v) => (invoer.verwijstNaar = v ?? undefined)} keuzes={verzamelingen} vorm={V} veld="verwijstNaar" {meldingen} uitleg="De gegevensverzameling waarnaar dit attribuut verwijst." />
      {/if}

      <div class="veld">
        <label><input type="checkbox" data-veld="verplicht" bind:checked={invoer.verplicht} /> Verplicht</label>
        <VeldMeldingen {meldingen} vorm={V} veld="verplicht" />
      </div>
      <div class="veld">
        <label><input type="checkbox" data-veld="meerdereWaarden" bind:checked={invoer.meerdereWaarden} /> Meer dan één waarde mogelijk</label>
        <VeldMeldingen {meldingen} vorm={V} veld="meerdereWaarden" />
      </div>
      <fieldset data-veld="oordeelBijFout">
        <legend>Oordeel als de waarde niet aan de definitie voldoet</legend>
        {#each OORDELEN as x (x)}
          <label class="keuze"><input type="radio" name="oordeelBijFout" value={x} bind:group={invoer.oordeelBijFout} /> {oordeelNaam(x)}</label>
        {/each}
      </fieldset>

      <Zin zin={voorbeeld.waarde?.zin || attribuut?.zin} />
      <Meldingenlijst meldingen={algemeen(meldingen, VELDEN)} />
      <div class="knoppen">
        <button type="submit" class="hoofd">Opslaan</button>
        <NietOpgeslagen gewijzigd={wacht.gewijzigd} />
        {#if id}<Verwijderen wat="Attribuut" {verwijder} />{/if}
      </div>

      <div class="veld">
        {#if id}
          <label for={veldId(V, 'variabelenaam')}>Variabelenaam</label>
          <span class="uitleg" id="{veldId(V, 'variabelenaam')}-uitleg">De naam waarmee je het attribuut in formules gebruikt.</span>
          <input id={veldId(V, 'variabelenaam')} data-veld="variabelenaam" type="text" bind:value={variabelenaam} aria-describedby={beschrevenDoor(meldingen, V, 'variabelenaam', `${veldId(V, 'variabelenaam')}-uitleg`)} />
          <VeldMeldingen {meldingen} vorm={V} veld="variabelenaam" />
          <button type="button" onclick={naamWijzigen}>Variabelenaam wijzigen</button>
        {:else}
          <span class="label">Variabelenaam</span>
          <span>{voorbeeld.waarde?.variabelenaam || '…'}</span>
          <span class="uitleg">De app maakt de naam uit de naam van het attribuut; na het opslaan is hij te wijzigen.</span>
        {/if}
      </div>
    </form>

    {#if attribuut}
      <div>
        <h3>Afgeleid</h3>
        <dl>
          <Afgeleid naam="Komt binnen via" waarom={attribuut.komtBinnenVia.waarom}>
            {#if attribuut.komtBinnenVia.waarde}<Verwijzingen lijst={[attribuut.komtBinnenVia.waarde]} />{#if attribuut.kanaal} ({KANAAL[attribuut.kanaal]}){/if}{:else}Geen stroom{/if}
          </Afgeleid>
          <Afgeleid naam="Gaat naar de afnemer" waarom="">{attribuut.gaatNaarAfnemer ? 'Ja' : 'Nee'}</Afgeleid>
        </dl>

        <h3>Eisen die dit attribuut toetsen</h3>
        <Verwijzingen lijst={attribuut.eisenDieToetsen} leeg="Nog geen eisen." />
        {#if attribuut.komtBinnenVia.waarde}
          <div class="knoppen">
            <button type="button" bind:this={eisKnop} onclick={() => o.gaNaar({ scherm: 'eisen', nieuw: { soort: 'eis', vooraf: { getoetstAttribuut: attribuut?.id ?? '' } } })}>Eis toevoegen</button>
          </div>
        {:else if attribuut.afleidingsregel}
          <p class="uitleg">
            Een eis toetst een waarde die binnenkomt. Dit attribuut berekent de app zelf, met de afleidingsregel. Je controleert de berekening met testgevallen van de regel, en een eis kan het attribuut wel gebruiken in een voorwaarde.
          </p>
        {:else}
          <OpnemenInStroom attribuut={attribuut.id} opgenomen={naOpnemen} />
        {/if}
        <h3>Eisen die dit attribuut gebruiken</h3>
        <Verwijzingen lijst={attribuut.eisenDieGebruiken} leeg="Geen." />

        <h3>Afleidingsregel</h3>
        {#if attribuut.afleidingsregel}
          <Verwijzingen lijst={[attribuut.afleidingsregel]} />
        {:else}
          <p>Geen: de waarde komt binnen of wordt niet berekend.</p>
          <button type="button" onclick={() => o.gaNaar({ scherm: 'afleidingsregels', nieuw: { soort: 'afleidingsregel', vooraf: { berekendAttribuut: attribuut?.id ?? '' } } })}>Afleidingsregel toevoegen</button>
        {/if}
        <h3>Regels die dit attribuut lezen</h3>
        <Verwijzingen lijst={attribuut.gelezenDoor} leeg="Geen." />

        <h3>Testgevallen</h3>
        <TestgevalRegels regels={attribuut.testgevallen} leeg="Geen." />
        {#if attribuut.meldingen.some((m) => m.oordeel === 'Blokkade')}<p><OordeelLabel oordeel="Blokkade" /> Dit attribuut houdt de export tegen.</p>{/if}
      </div>
    {/if}
  </div>
</section>

<style>
  .keuze {
    display: block;
  }
  .label {
    display: block;
    font-weight: 600;
  }
  .rol .uitleg {
    display: inline;
  }
</style>
