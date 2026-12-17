<!--
  Eisen (PSA 8.3, 8.5, API 3.5): all quality requirements grouped by stream, or the form of
  one requirement in the steps of PSA 8.5. The fields of a kind of check come from the
  catalogue in the app's configuration, not from this screen (PSA 8.1).
-->
<script lang="ts">
  import type { DimensieGroep, Eis, EisInvoer, Id, Kanaal, Keuze, Melding, Oordeel, Parameter, SoortControle, Verwijzing, VoorbereideEis } from '../diensten';
  import Afgeleid from './Afgeleid.svelte';
  import ConceptMelding from './ConceptMelding.svelte';
  import { foutTekst, omgeving, type Navigatie } from './context';
  import FormuleVeld from './FormuleVeld.svelte';
  import { algemeen, bekijkBij, beschrevenDoor, bewaakInvoer, geraakteVelden, samen, veldId } from './formulier.svelte';
  import Keuzelijst from './Keuzelijst.svelte';
  import { OORDELEN } from './labels';
  import { laadBij } from './laden.svelte';
  import { externeHint } from './soorthint';
  import Meldingenlijst from './Meldingenlijst.svelte';
  import NietOpgeslagen from './NietOpgeslagen.svelte';
  import OordeelLabel from './OordeelLabel.svelte';
  import Tekstveld from './Tekstveld.svelte';
  import VeldMeldingen from './VeldMeldingen.svelte';
  import Verwijderen from './Verwijderen.svelte';
  import TestgevalRegels from './TestgevalRegels.svelte';
  import Verwijzingen from './Verwijzingen.svelte';
  import Zin from './Zin.svelte';

  let { plek }: { plek: Navigatie } = $props();
  const o = omgeving();
  const d = o.diensten;
  const V = 'eis';
  // svelte-ignore state_referenced_locally
  const id = plek.id;
  // svelte-ignore state_referenced_locally
  const formulier = Boolean(plek.id || plek.nieuw);
  // svelte-ignore state_referenced_locally
  const vooraf = plek.nieuw?.vooraf ?? {};

  const lijst = laadBij(
    (l) => d.opWijziging(l),
    () => d.lijstEisen(),
  );
  const metInput = laadBij(
    (l) => d.opWijziging(l),
    () => d.attributen({ metInput: true }),
  );
  const alleAttributen = laadBij(
    (l) => d.opWijziging(l),
    () => d.attributen({}),
  );
  let alleSoorten = $state<SoortControle[]>([]);
  let dimensies = $state<DimensieGroep[] | null>(null);
  $effect(() => {
    void d.soortenControle().then((s) => (alleSoorten = s));
    void d.dimensies().then((g) => (dimensies = g));
  });

  let invoer = $state<EisInvoer>({
    getoetstAttribuut: vooraf.getoetstAttribuut || null,
    soort: null,
    parameters: {},
    oordeel: 'Blokkade',
    dimensie: vooraf.dimensie || null,
    naam: '',
    doel: '',
    melding: '',
  });
  /**
   * A prepared requirement from the Kwaliteit screen (DM-065): kind, prefilled fields, judgement,
   * quality attribute, name, goal and message come from it; the user picks the tested attribute
   * and fills in what is between ‹ ›.
   */
  let voorbereideEis = $state<VoorbereideEis | null>(null);
  $effect(() => {
    if (id || !vooraf.voorbereid) return;
    void Promise.all([d.soortenControle(), d.voorbereideEisen()]).then(([soortenLijst, lijstVoorbereid]) => {
      const v = lijstVoorbereid.find((x) => x.id === vooraf.voorbereid);
      if (!v) return;
      voorbereideEis = v;
      const s = soortenLijst.find((x) => x.id === v.soort);
      const parameters: Record<string, string | boolean> = {};
      for (const p of s?.parameters ?? []) if (p.standaard !== undefined) parameters[p.sleutel] = p.soort === 'janee' ? p.standaard === 'true' : p.standaard;
      Object.assign(parameters, v.parameters);
      invoer = { ...invoer, soort: v.soort, parameters, oordeel: v.oordeel ?? invoer.oordeel, dimensie: v.kwaliteitsattribuut, naam: v.naam, doel: v.doel, melding: v.melding };
    });
  });
  function naarKwaliteit(v: VoorbereideEis) {
    const g = (dimensies ?? []).find((x) => x.kwaliteitsattributen.some((k) => k.id === v.kwaliteitsattribuut));
    void o.gaNaar({ scherm: 'kwaliteit', nora: { dimensie: g?.hoofddimensie.id ?? '', kwaliteitsattribuut: v.kwaliteitsattribuut } });
  }
  let eis = $state<Eis | null>(null);
  let opgeslagen = $state<Melding[]>([]);
  async function laad(eerste: boolean) {
    if (!id) return;
    eis = await d.leesEis(id);
    opgeslagen = eis.meldingen;
    if (eerste) invoer = eis.invoer;
  }
  $effect(() => {
    void laad(true);
  });
  // The outcomes of the test cases follow every test run (DM-048).
  $effect(() => o.opTestRun(() => void laad(false)));

  const voorbeeld = bekijkBij(
    () => invoer,
    (v) => d.bekijkEis(v, id),
  );
  // The preview checks every parameter field (DM-047), so for those fields it replaces the stored
  // messages: a corrected bound loses its message while typing, not only after saving.
  // DM-050: on a new form, messages show once their field was touched or the user saved.
  const raak = geraakteVelden(() => !id);
  const meldingen = $derived(
    raak.filter(samen(voorbeeld.waarde?.meldingen, voorbeeld.waarde ? opgeslagen.filter((m) => !m.plek.veld?.startsWith('parameters.')) : opgeslagen)),
  );
  // Until the preview of the form is there, the stored derived data.
  const bron = $derived(voorbeeld.waarde ?? eis);
  /**
   * Only the kinds of check that fit the tested attribute (API 3.5, DM-055): checks on the
   * message for an attribute in the message, the external checks for one from an external
   * stream. Without a tested attribute, all of them. Null while loading.
   */
  let passend = $state<SoortControle[] | null>(null);
  /** The stream the tested attribute comes in through, to explain the list (DM-072). */
  let getoetstStroom = $state<{ naam: string; kanaal: Kanaal | null } | null>(null);
  let soortenTeller = 0;
  $effect(() => {
    const attribuut = invoer.getoetstAttribuut;
    const nr = ++soortenTeller;
    d.soortenControle(attribuut ?? undefined).then(
      (s) => {
        if (nr === soortenTeller) passend = s;
      },
      () => {
        if (nr === soortenTeller) passend = null;
      },
    );
    getoetstStroom = null;
    if (attribuut)
      d.leesAttribuut(attribuut).then(
        (a) => {
          if (nr === soortenTeller) getoetstStroom = a.komtBinnenVia.waarde ? { naam: a.komtBinnenVia.waarde.naam, kanaal: a.kanaal } : null;
        },
        () => {},
      );
  });
  const soorten = $derived(invoer.getoetstAttribuut ? (passend ?? []) : alleSoorten);
  const soort = $derived(alleSoorten.find((s) => s.id === invoer.soort) ?? null);
  /** The chosen kind no longer fits the tested attribute, for instance after changing the attribute. */
  const pastNiet = $derived(Boolean(soort && passend && invoer.getoetstAttribuut && !passend.some((s) => s.id === soort.id)));
  const getoetstNaam = $derived(
    invoer.getoetstAttribuut ? (alleAttributen.waarde?.find((a) => a.id === invoer.getoetstAttribuut)?.naam ?? 'dit attribuut') : '',
  );
  const getoetstZonderStroom = $derived(
    Boolean(invoer.getoetstAttribuut && metInput.waarde && !metInput.waarde.some((k) => k.id === invoer.getoetstAttribuut)),
  );
  /** Why the list of kinds is what it is, in one sentence under the field. */
  const soortUitleg = $derived.by((): string => {
    if (!invoer.getoetstAttribuut) return 'Kies eerst het getoetste attribuut; dan zie je alleen de soorten die erbij passen.';
    if (passend === null) return '';
    if (passend.length === 0)
      return getoetstZonderStroom
        ? `Bij ${getoetstNaam} past nog geen soort controle, omdat het via geen stroom binnenkomt. Neem het eerst op in een stroom.`
        : `Bij ${getoetstNaam} past geen soort controle uit de catalogus.`;
    return externeHint(getoetstNaam, getoetstStroom, passend, alleSoorten) ?? `Alleen de soorten die bij ${getoetstNaam} passen.`;
  });

  /** A new kind of check: its default values and the advice for judgement and dimension (PSA 8.5, step 3). */
  function kiesSoort(nieuw: string | null) {
    invoer.soort = nieuw;
    const s = soorten.find((x) => x.id === nieuw);
    if (!s) return;
    const parameters: Record<string, string | boolean> = {};
    for (const p of s.parameters) if (p.standaard !== undefined) parameters[p.sleutel] = p.soort === 'janee' ? p.standaard === 'true' : p.standaard;
    invoer.parameters = parameters;
    if (s.adviesOordeel) invoer.oordeel = s.adviesOordeel.waarde;
    if (s.adviesDimensie) invoer.dimensie = s.adviesDimensie.waarde;
  }

  const soortGroepen = $derived([
    { naam: 'Uitgevoerd met het bericht', soorten: soorten.filter((s) => s.stroomtypen.includes('Bericht')) },
    { naam: 'Uitgevoerd met een opvraging of beoordeling', soorten: soorten.filter((s) => !s.stroomtypen.includes('Bericht')) },
    // A stored or earlier chosen kind stays visible, so the field shows what the requirement holds.
    { naam: 'Past niet bij dit attribuut', soorten: pastNiet && soort ? [soort] : [] },
  ]);
  const dimensieGroepen = $derived.by((): { naam: string; keuzes: Keuze[] }[] => {
    // Grouped by main dimension; only a quality attribute can be chosen (PSA B25, ADR 0013).
    const groepen = (dimensies ?? []).map((g) => ({ naam: g.hoofddimensie.naam, keuzes: g.kwaliteitsattributen }));
    const bekend = new Set(groepen.flatMap((g) => g.keuzes.map((k) => k.id)));
    if (invoer.dimensie && !bekend.has(invoer.dimensie)) groepen.push({ naam: 'Anders', keuzes: [{ id: invoer.dimensie, naam: 'Huidige keuze (niet in de lijst)' }] });
    return groepen;
  });

  function parameterWaarde(p: Parameter): string {
    const w = invoer.parameters[p.sleutel];
    return typeof w === 'string' ? w : '';
  }
  function zetParameter(p: Parameter, w: string | boolean) {
    invoer.parameters = { ...invoer.parameters, [p.sleutel]: w };
  }

  /** Save the input; the id of the requirement, or null if it did not succeed. */
  async function bewaar(): Promise<Id | null> {
    raak.alles();
    try {
      const v = $state.snapshot(invoer);
      const r = id ? await d.wijzigEis(id, v) : await d.maakEis(v);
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
    wat: () => (id ? `kwaliteitseis ${eis?.invoer.naam ?? ''}` : 'de nieuwe kwaliteitseis'),
    invoer: () => invoer,
    bewaar: async () => (await bewaar()) !== null,
    sleutel: `eis:${id ?? 'nieuw'}`,
    // svelte-ignore state_referenced_locally
    plek: plek,
    herstel: (v) => (invoer = v as EisInvoer),
  });
  async function opslaan(e: SubmitEvent) {
    e.preventDefault();
    const nieuw = await bewaar();
    if (nieuw && !id) o.gaNaar({ scherm: 'eisen', soort: 'eis', id: nieuw });
  }
  async function bevestig(b: boolean) {
    if (!id) return;
    try {
      o.meld((await d.bevestigZin(id, b)).samenvatting);
      await laad(false);
    } catch (fout) {
      o.meld(foutTekst(fout));
    }
  }
  async function verwijder() {
    if (!id) return;
    const r = await d.verwijderEis(id);
    wacht.opgeslagen();
    o.meld(r.samenvatting);
    o.gaNaar({ scherm: 'eisen' });
  }

  const VELDEN = ['getoetstAttribuut', 'soort', 'parameters', 'oordeel', 'dimensie', 'naam', 'doel', 'melding'];
  const lijstOf = (x: Verwijzing[] | null) => x ?? [];
  /**
   * The attributes with input, plus the stored or prefilled one when it has none, so the field
   * always shows the value the requirement holds (DM-045); the requirement then has a message
   * that the attribute does not come in (metashapes, PSA 4.2).
   */
  const getoetstKeuzes = $derived.by((): Keuze[] => {
    const keuzes: Keuze[] = lijstOf(metInput.waarde);
    const huidig = invoer.getoetstAttribuut;
    if (!huidig || !metInput.waarde || keuzes.some((k) => k.id === huidig)) return keuzes;
    const naam = alleAttributen.waarde?.find((a) => a.id === huidig)?.naam ?? 'Onbekend attribuut';
    return [...keuzes, { id: huidig, naam: `${naam} (komt via geen stroom binnen)` }];
  });
</script>

{#if !formulier}
  <section aria-labelledby="eisen-kop">
    <h2 id="eisen-kop" tabindex="-1">Eisen</h2>
    <p>Alle kwaliteitseisen, per stroom. Een eis voeg je meestal toe vanaf het attribuut dat hij toetst.</p>
    <div class="knoppen"><button type="button" class="hoofd" onclick={() => o.gaNaar({ scherm: 'eisen', nieuw: { soort: 'eis' } })}>Eis toevoegen</button></div>
    {#if lijst.waarde?.length}
      {#each lijst.waarde as g (g.stroom.id)}
        <h3>{g.stroom.naam}</h3>
        <ul class="kaal kaarten eisen">
          {#each g.eisen as e (e.eis.id)}
            <li>
              <a href="#eisen" onclick={(ev) => { ev.preventDefault(); o.gaNaar({ scherm: 'eisen', soort: 'eis', id: e.eis.id }); }}>{e.eis.naam}</a>
              {#if e.getoetstAttribuut}, toetst {e.getoetstAttribuut.naam}{/if}, <OordeelLabel oordeel={e.oordeel} />
              {#if e.meldingen.Blokkade + e.meldingen.Waarschuwing}<span class="aantal">({e.meldingen.Blokkade + e.meldingen.Waarschuwing} melding{e.meldingen.Blokkade + e.meldingen.Waarschuwing === 1 ? '' : 'en'})</span>{/if}
            </li>
          {/each}
        </ul>
      {/each}
    {:else if lijst.waarde}
      <p>Nog geen eisen.</p>
    {/if}
  </section>
{:else}
  <section aria-labelledby="eis-kop" {@attach wacht.volg} {@attach raak.volg}>
    <h2 id="eis-kop" tabindex="-1">{id ? `Kwaliteitseis ${eis ? eis.invoer.naam || 'zonder naam' : ''}` : 'Nieuwe kwaliteitseis'}</h2>
    <ConceptMelding {wacht} />
    <p><a href="#eisen" onclick={(e) => { e.preventDefault(); o.gaNaar({ scherm: 'eisen' }); }}>Alle eisen</a></p>
    {#if voorbereideEis}
      {@const v = voorbereideEis}
      <div class="paneel voorbereid" role="note" aria-label="Voorbereide eis {v.code}">
        <p><strong>Voorbereide eis {v.code}:</strong> {v.zin}</p>
        <p class="uitleg">
          Soort controle, oordeel, dimensie, naam, doel en melding zijn al ingevuld. Kies het getoetste attribuut en vul in wat tussen ‹ › staat.
          {#if v.voorbeeld}<strong>Zo:</strong> {v.voorbeeld}{/if}
        </p>
        <p><a href="#kwaliteit" onclick={(e) => { e.preventDefault(); naarKwaliteit(v); }}>Terug naar de voorbeelden</a></p>
      </div>
    {/if}
    <div class="twee">
      <form onsubmit={opslaan} aria-labelledby="eis-kop">
        <Keuzelijst
          label="1. Getoetst attribuut"
          bind:waarde={invoer.getoetstAttribuut}
          keuzes={getoetstKeuzes}
          vorm={V}
          veld="getoetstAttribuut"
          {meldingen}
          uitleg="Alleen attributen die via een stroom binnenkomen."
        />

        <div class="veld">
          <label for={veldId(V, 'soort')}>2. Soort controle</label>
          {#if soortUitleg}<span class="uitleg" id="{veldId(V, 'soort')}-passend">{soortUitleg}</span>{/if}
          <select
            id={veldId(V, 'soort')}
            data-veld="soort"
            value={invoer.soort ?? ''}
            onchange={(e) => kiesSoort(e.currentTarget.value || null)}
            aria-describedby={beschrevenDoor(
              meldingen,
              V,
              'soort',
              [soortUitleg ? `${veldId(V, 'soort')}-passend` : '', soort ? `${veldId(V, 'soort')}-uitleg` : ''].filter(Boolean).join(' ') || undefined,
            )}
          >
            <option value="" selected={!invoer.soort}>Kies…</option>
            {#each soortGroepen as g (g.naam)}
              {#if g.soorten.length}
                <optgroup label={g.naam}>
                  {#each g.soorten as s (s.id)}<option value={s.id} selected={s.id === invoer.soort}>{s.naam}</option>{/each}
                </optgroup>
              {/if}
            {/each}
          </select>
          {#if soort}
            <span class="uitleg" id="{veldId(V, 'soort')}-uitleg">
              {#if pastNiet}<strong>Deze soort past niet bij {getoetstNaam}.</strong> Kies een andere soort of een ander attribuut.{/if}
              {soort.uitleg}
            </span>
          {/if}
          <VeldMeldingen {meldingen} vorm={V} veld="soort" />
        </div>

        {#if soort}
          <fieldset>
            <legend>Gegevens van de {soort.naam.toLowerCase()}</legend>
            {#if soort.minstensEenVan}<span class="uitleg">Vul er minstens één in.</span>{/if}
            {#each soort.parameters as p (p.sleutel)}
              {@const veld = `parameters.${p.sleutel}`}
              {@const pid = veldId(V, veld)}
              {#if p.soort === 'voorwaarde'}
                <FormuleVeld
                  label={p.naam}
                  bind:waarde={() => parameterWaarde(p), (w) => zetParameter(p, w)}
                  soort="voorwaarde"
                  context={{ attribuut: invoer.getoetstAttribuut }}
                  vorm={V}
                  {veld}
                  {meldingen}
                  uitleg={p.uitleg}
                />
              {:else if p.soort === 'janee'}
                <div class="veld">
                  <label><input type="checkbox" data-veld={veld} checked={invoer.parameters[p.sleutel] === true} onchange={(e) => zetParameter(p, e.currentTarget.checked)} /> {p.naam}</label>
                  {#if p.uitleg}<span class="uitleg">{p.uitleg}</span>{/if}
                  <VeldMeldingen {meldingen} vorm={V} {veld} />
                </div>
              {:else if p.soort === 'attribuut' || p.soort === 'keuze'}
                <Keuzelijst
                  label={p.naam}
                  bind:waarde={() => parameterWaarde(p) || null, (w) => zetParameter(p, w ?? '')}
                  keuzes={p.keuzes ?? lijstOf(alleAttributen.waarde)}
                  vorm={V}
                  {veld}
                  {meldingen}
                  uitleg={p.uitleg}
                />
              {:else}
                <div class="veld">
                  <label for={pid}>{p.naam}{p.eenheid ? ` (${p.eenheid})` : ''}{p.verplicht ? '' : ' (niet verplicht)'}</label>
                  {#if p.uitleg}<span class="uitleg" id="{pid}-uitleg">{p.uitleg}</span>{/if}
                  <input
                    id={pid}
                    data-veld={veld}
                    type="text"
                    inputmode={p.soort === 'getal' ? 'decimal' : 'text'}
                    value={parameterWaarde(p)}
                    oninput={(e) => zetParameter(p, e.currentTarget.value)}
                    aria-describedby={beschrevenDoor(meldingen, V, veld, p.uitleg ? `${pid}-uitleg` : undefined)}
                  />
                  <VeldMeldingen {meldingen} vorm={V} {veld} />
                </div>
              {/if}
            {/each}
          </fieldset>
        {/if}

        <fieldset data-veld="oordeel">
          <legend>3. Oordeel</legend>
          {#if soort?.adviesOordeel}<span class="uitleg">{soort.adviesOordeel.waarom}</span>{/if}
          {#each OORDELEN as x (x)}
            <label class="keuze"><input type="radio" name="oordeel" value={x} bind:group={invoer.oordeel} /> <OordeelLabel oordeel={x as Oordeel} /></label>
          {/each}
          <VeldMeldingen {meldingen} vorm={V} veld="oordeel" />
        </fieldset>
        <div class="veld">
          <label for={veldId(V, 'dimensie')}>Dimensie</label>
          <span class="uitleg" id="{veldId(V, 'dimensie')}-uitleg">
            Het NORA-kwaliteitsattribuut waarover de eis gaat.
            {#if soort?.adviesDimensie}{soort.adviesDimensie.waarom}{/if}
          </span>
          <select
            id={veldId(V, 'dimensie')}
            data-veld="dimensie"
            value={invoer.dimensie ?? ''}
            onchange={(e) => (invoer.dimensie = e.currentTarget.value || null)}
            aria-describedby={beschrevenDoor(meldingen, V, 'dimensie', `${veldId(V, 'dimensie')}-uitleg`)}
          >
            <option value="">Kies…</option>
            {#each dimensieGroepen as g (g.naam)}
              <optgroup label={g.naam}>
                {#each g.keuzes as k (k.id)}<option value={k.id}>{k.naam}</option>{/each}
              </optgroup>
            {/each}
          </select>
          <VeldMeldingen {meldingen} vorm={V} veld="dimensie" />
        </div>

        <Tekstveld label="4. Naam" bind:waarde={invoer.naam} vorm={V} veld="naam" {meldingen} />
        <Tekstveld label="Doel" bind:waarde={invoer.doel} vorm={V} veld="doel" regels={2} {meldingen} uitleg="Waarom deze eis er is, in eigen woorden." />
        <Tekstveld label="Melding" bind:waarde={invoer.melding} vorm={V} veld="melding" regels={2} {meldingen} uitleg="De tekst die de leverancier krijgt als de eis faalt." />

        <Meldingenlijst meldingen={algemeen(meldingen, VELDEN)} />
        <div class="knoppen">
          <button type="submit" class="hoofd">Opslaan</button>
          <NietOpgeslagen gewijzigd={wacht.gewijzigd} />
          {#if id}<Verwijderen wat="Eis" {verwijder} />{/if}
        </div>
      </form>

      <div class="zijkolom">
        <!-- The sentence next to the goal (PSA 8.5 step 5), beside the form so it changes visibly while filling in. -->
        <div>
          <Zin zin={voorbeeld.waarde?.zin || eis?.zin} kop="5. In gewone taal" />
          <p class="doel"><span class="kop">Doel in je eigen woorden:</span> {invoer.doel.trim() || 'nog niet ingevuld'}</p>
          {#if id && eis}
            <div class="veld">
              <label>
                <input type="checkbox" checked={eis.zinBevestigd} onchange={(e) => bevestig(e.currentTarget.checked)} />
                Deze zin en het doel zeggen hetzelfde
              </label>
              {#if eis.zinBevestigd && voorbeeld.waarde?.zin && eis.zin && voorbeeld.waarde.zin !== eis.zin}
                <span class="uitleg">De zin is veranderd. Na het opslaan moet je hem opnieuw bevestigen.</span>
              {/if}
            </div>
          {:else}
            <p class="uitleg">Na het opslaan kun je bevestigen dat de zin en het doel hetzelfde zeggen.</p>
          {/if}
        </div>
        {#if bron}
          {@const a = bron.afgeleid}
          <h3>6. Afgeleid</h3>
          <dl>
            <Afgeleid naam="Gebruikte attributen" waarom={a.gebruikteAttributen.waarom}><Verwijzingen lijst={a.gebruikteAttributen.waarde} /></Afgeleid>
            <Afgeleid naam="Voorliggende eisen" waarom={a.voorliggendeEisen.waarom}><Verwijzingen lijst={a.voorliggendeEisen.waarde} /></Afgeleid>
            <Afgeleid naam="Uitvoering" waarom={a.uitvoering.waarom}>{a.uitvoering.waarde === 'bericht' ? 'Met het bericht' : 'Extern'}</Afgeleid>
            <Afgeleid naam="Stroom" waarom={a.stroom.waarom}>
              {#if a.stroom.waarde}<Verwijzingen lijst={[a.stroom.waarde]} />{:else}Geen{/if}
            </Afgeleid>
          </dl>
        {/if}
        {#if id && eis}
          <h3>7. Testgevallen</h3>
          <TestgevalRegels regels={eis.testgevallen} nodig={['slaagt', 'faalt']} gevolg="Zonder dat kan de export niet." />
          <button type="button" onclick={() => o.gaNaar({ scherm: 'testgevallen', nieuw: { soort: 'testgeval', vooraf: { onderwerp: id ?? '' } } })}>Testgeval toevoegen</button>
        {/if}
      </div>
    </div>
  </section>
{/if}

<style>
  .keuze {
    display: block;
  }
  .voorbereid {
    margin: 0 0 var(--app-ruimte-l);
    border-color: var(--app-accent-lijn);
    background: var(--app-accent-heel-zacht);
  }
  .voorbereid p {
    margin: 0 0 var(--app-ruimte-xs);
  }
  .eisen li {
    margin-bottom: var(--app-ruimte-xs);
  }
  .doel {
    margin: 0 0 var(--app-ruimte-s);
  }
  .doel .kop {
    font-weight: bold;
  }
  /* The side column stays in view while the user fills in the form, so the sentence changes visibly. */
  @media (min-width: 50em) {
    .zijkolom {
      position: sticky;
      top: 0.5em;
      align-self: flex-start;
      max-height: calc(100vh - 1em);
      overflow-y: auto;
    }
  }
</style>
