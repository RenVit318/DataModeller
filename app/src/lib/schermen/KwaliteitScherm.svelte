<!--
  Kwaliteit (DM-065): choose a requirement along the NORA data quality framework. Nine buttons
  for the dimensions, then the quality attributes of the chosen dimension with NORA's definition,
  then the requirements of this specification and the prepared requirements of that attribute.
  "Gebruik deze eis" opens the requirement form filled in (EisScherm, vooraf.voorbereid); one the
  app cannot do yet is shown greyed out with what is missing.
-->
<script lang="ts">
  import type { DimensieGroep, Id, Keuze, Niveau, VoorbereideEis } from '../diensten';
  import { omgeving, type Navigatie } from './context';
  import { laadBij } from './laden.svelte';
  import OordeelLabel from './OordeelLabel.svelte';

  let { plek }: { plek: Navigatie } = $props();
  const o = omgeving();
  const d = o.diensten;

  /** The order of the dimensions on NORA's plate of the framework, by local name of the IRI. */
  const VOLGORDE = ['Juistheid', 'Compleetheid', 'Validiteit', 'Consistentie', 'Actualiteit', 'Precisie', 'Plausibiliteit', 'Traceerbaarheid', 'Begrijpelijkheid'];
  const lokaal = (x: string) => x.slice(x.lastIndexOf('/') + 1);
  const rang = (g: DimensieGroep) => {
    const i = VOLGORDE.indexOf(lokaal(g.hoofddimensie.id));
    return i < 0 ? VOLGORDE.length : i;
  };

  /** What a requirement is about, in the words of someone drawing up an agreement (no SHACL terms). */
  const NIVEAU: Record<Niveau, string> = {
    attribuut: 'elke waarde',
    levering: 'de hele levering',
    stroom: 'de leveringen in de tijd',
    afspraak: 'een afspraak tussen partijen',
  };

  let groepen = $state<DimensieGroep[]>([]);
  let voorbereid = $state<VoorbereideEis[]>([]);
  $effect(() => {
    void d.dimensies().then((g) => (groepen = [...g].sort((a, b) => rang(a) - rang(b))));
    void d.voorbereideEisen().then((v) => (voorbereid = v));
  });
  const lijst = laadBij(
    (l) => d.opWijziging(l),
    () => d.lijstEisen(),
  );

  // svelte-ignore state_referenced_locally
  let dimensie = $state<Id | null>(plek.nora?.dimensie ?? null);
  // svelte-ignore state_referenced_locally
  let attribuut = $state<Id | null>(plek.nora?.kwaliteitsattribuut ?? null);

  const groep = $derived(groepen.find((g) => g.hoofddimensie.id === dimensie) ?? null);
  const gekozen = $derived(groep?.kwaliteitsattributen.find((k) => k.id === attribuut) ?? null);

  /** The requirements of this specification, with the quality attribute or dimension they point to. */
  const bestaand = $derived((lijst.waarde ?? []).flatMap((g) => g.eisen.map((e) => ({ ...e, stroom: g.stroom }))));
  const hoofdVan = $derived(new Map(groepen.flatMap((g) => [[g.hoofddimensie.id, g.hoofddimensie.id] as const, ...g.kwaliteitsattributen.map((k) => [k.id, g.hoofddimensie.id] as const)])));
  const aantalInDimensie = (id: Id) => bestaand.filter((e) => e.dimensie && hoofdVan.get(e.dimensie) === id).length;
  const aantalBij = (id: Id) => bestaand.filter((e) => e.dimensie === id).length;
  const voorbereidBij = (id: Id) => voorbereid.filter((v) => v.kwaliteitsattribuut === id);
  /** Requirements that point to the main dimension itself, from before ADR 0013. */
  const opDimensie = $derived(dimensie ? bestaand.filter((e) => e.dimensie === dimensie) : []);

  function kiesDimensie(id: Id) {
    dimensie = id;
    attribuut = null;
  }

  function gebruik(v: VoorbereideEis) {
    if (v.uitvoering === 'attribuut') {
      o.meld(`${v.code}: dit stel je in bij het attribuut, onder Gegevens. ${v.voorbeeld}`);
      void o.gaNaar({ scherm: 'gegevens' });
      return;
    }
    void o.gaNaar({ scherm: 'eisen', nieuw: { soort: 'eis', vooraf: { voorbereid: v.id } } });
  }

  /** The sentence in parts: the text between ‹ › is for the user to fill in. */
  const delen = (zin: string) =>
    zin.split(/(‹[^›]*›)/).filter(Boolean).map((deel) => ({ tekst: deel.replace(/[‹›]/g, ''), invullen: deel.startsWith('‹') }));
  const UITVOERING: Record<VoorbereideEis['uitvoering'], string> = {
    eis: 'Kan nu',
    attribuut: 'Bij het attribuut',
    'nog-niet': 'Kan nog niet',
  };
  const naam = (k: Keuze) => k.naam;
</script>

<section aria-labelledby="kwaliteit-kop" class="kwaliteit">
  <h2 id="kwaliteit-kop" tabindex="-1">Kwaliteit volgens NORA</h2>
  <p>Kies een dimensie van het NORA-raamwerk gegevenskwaliteit, dan een kwaliteitsattribuut. Je ziet de eisen die deze specificatie er al heeft en voorbeelden om mee te beginnen.</p>

  <h3 id="dimensies-kop">Dimensies</h3>
  <ul class="kaal tegels dimensies" aria-labelledby="dimensies-kop">
    {#each groepen as g (g.hoofddimensie.id)}
      {@const n = aantalInDimensie(g.hoofddimensie.id)}
      <li>
        <button type="button" class="tegel" aria-pressed={dimensie === g.hoofddimensie.id} onclick={() => kiesDimensie(g.hoofddimensie.id)}>
          <span class="tegel-naam">{g.hoofddimensie.naam}</span>
          <span class="tegel-uitleg">{g.hoofddimensie.uitleg}</span>
          <span class="tegel-aantal">{n === 0 ? 'nog geen eisen' : `${n} ${n === 1 ? 'eis' : 'eisen'}`}</span>
        </button>
      </li>
    {/each}
  </ul>

  {#if groep}
    <h3 id="attributen-kop">Kwaliteitsattributen van {groep.hoofddimensie.naam.toLowerCase()}</h3>
    <ul class="kaal tegels attributen" aria-labelledby="attributen-kop">
      {#each groep.kwaliteitsattributen as k (k.id)}
        {@const n = aantalBij(k.id)}
        {@const v = voorbereidBij(k.id).length}
        <li>
          <button type="button" class="tegel" aria-pressed={attribuut === k.id} onclick={() => (attribuut = k.id)}>
            <span class="tegel-naam">{k.naam}</span>
            <span class="tegel-aantal">
              {n === 0 ? 'nog geen eisen' : `${n} ${n === 1 ? 'eis' : 'eisen'}`}{v ? ` · ${v} ${v === 1 ? 'voorbeeld' : 'voorbeelden'}` : ''}
            </span>
          </button>
        </li>
      {/each}
    </ul>
    {#if opDimensie.length}
      <p class="uitleg">
        {opDimensie.length === 1 ? 'Eén eis wijst' : `${opDimensie.length} eisen wijzen`} naar de dimensie zelf in plaats van naar een kwaliteitsattribuut:
        {opDimensie.map((e) => e.eis.naam).join(', ')}. Kies bij die eis een kwaliteitsattribuut.
      </p>
    {/if}
  {:else if groepen.length}
    <p class="uitleg">Kies een dimensie om de kwaliteitsattributen te zien.</p>
  {/if}

  {#if gekozen}
    {@const eigen = bestaand.filter((e) => e.dimensie === gekozen.id)}
    {@const voorbeelden = voorbereidBij(gekozen.id)}
    <div class="twee">
      <div>
        <h3 id="gekozen-kop">{gekozen.naam}</h3>
        {#if gekozen.uitleg}<p class="definitie"><span class="kop">Volgens NORA:</span> {gekozen.uitleg}</p>{/if}
        <h4>Eisen in deze specificatie</h4>
        {#if eigen.length}
          <ul class="kaal kaarten">
            {#each eigen as e (e.eis.id)}
              <li>
                <a href="#eisen" onclick={(ev) => { ev.preventDefault(); void o.gaNaar({ scherm: 'eisen', soort: 'eis', id: e.eis.id }); }}>{e.eis.naam}</a>
                {#if e.getoetstAttribuut}, toetst {e.getoetstAttribuut.naam}{/if}, <OordeelLabel oordeel={e.oordeel} />
                <span class="uitleg">In de stroom {e.stroom.naam}.</span>
              </li>
            {/each}
          </ul>
        {:else}
          <p>Nog geen eisen bij {gekozen.naam.toLowerCase()}.</p>
        {/if}
        <div class="knoppen">
          <button type="button" onclick={() => o.gaNaar({ scherm: 'eisen', nieuw: { soort: 'eis', vooraf: { dimensie: gekozen.id } } })}>Eigen eis bij {gekozen.naam.toLowerCase()}</button>
        </div>
      </div>

      <div>
        <h3 id="voorbeelden-kop">Voorbeelden om mee te beginnen</h3>
        {#if voorbeelden.length}
          <p class="uitleg">Tussen ‹ › staat wat je zelf invult. De getallen zijn voorbeelden.</p>
          <ul class="kaal voorbeelden" aria-labelledby="voorbeelden-kop">
            {#each voorbeelden as v (v.id)}
              <li class="voorbeeld" class:nog-niet={v.uitvoering === 'nog-niet'}>
                <p class="zin">
                  <span class="code">{v.code}</span>
                  {#each delen(v.zin) as deel, i (i)}{#if deel.invullen}<span class="invullen"><span class="sr">invullen: </span>{deel.tekst}</span>{:else}{deel.tekst}{/if}{/each}
                </p>
                <p class="labels">
                  <span class="label">Gaat over {NIVEAU[v.niveau]}</span>
                  <span class="label status-{v.uitvoering}">{UITVOERING[v.uitvoering]}</span>
                </p>
                <p class="uitleg">{v.doel}</p>
                {#if v.uitvoering === 'nog-niet'}
                  <p class="uitleg"><strong>Wat ontbreekt:</strong> {v.ontbreekt}</p>
                {:else}
                  {#if v.voorbeeld}<p class="uitleg"><strong>Zo:</strong> {v.voorbeeld}</p>{/if}
                  <div class="knoppen">
                    <button type="button" class={v.uitvoering === 'eis' ? 'hoofd' : ''} onclick={() => gebruik(v)}>
                      {v.uitvoering === 'eis' ? 'Gebruik deze eis' : 'Naar de gegevens'}<span class="sr"> {v.code}</span>
                    </button>
                  </div>
                {/if}
              </li>
            {/each}
          </ul>
        {:else}
          <p>Voor {gekozen.naam.toLowerCase()} zijn nog geen voorbeelden.</p>
        {/if}
      </div>
    </div>
  {:else if groep}
    <p class="uitleg">Kies een kwaliteitsattribuut om de eisen te zien. Bij {groep.kwaliteitsattributen.map(naam).join(', ')}.</p>
  {/if}
</section>

<style>
  .tegels {
    display: grid;
    gap: var(--app-ruimte-s);
    margin: 0 0 var(--app-ruimte-l);
  }
  .dimensies {
    grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
  }
  .attributen {
    grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
  }
  .tegels li {
    display: flex;
  }
  .tegel {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--app-ruimte-xs);
    min-height: 4.5rem;
    padding: var(--app-ruimte-m) var(--app-ruimte-l);
    border: var(--app-rand) solid var(--app-lijn);
    border-radius: var(--app-hoek-groot);
    background: var(--app-vlak);
    color: var(--app-tekst);
    text-align: left;
  }
  .tegel:hover {
    border-color: var(--app-accent-lijn);
    background: var(--app-accent-heel-zacht);
  }
  .tegel[aria-pressed='true'] {
    border-color: var(--app-accent);
    box-shadow: inset var(--app-rand-accent) 0 0 var(--app-accent);
    background: var(--app-band);
    color: var(--app-band-tekst);
  }
  .tegel-naam {
    font-weight: var(--basis-text-font-weight-bold);
    font-size: var(--basis-text-font-size-lg);
  }
  .attributen .tegel-naam {
    font-size: var(--basis-text-font-size-md);
  }
  .tegel-uitleg {
    font-weight: normal;
    font-size: var(--basis-text-font-size-sm);
    color: var(--app-tekst-zacht);
  }
  .tegel-aantal {
    margin-top: auto;
    font-weight: normal;
    font-size: var(--basis-text-font-size-sm);
    color: var(--app-accent-tekst);
  }
  .definitie .kop {
    font-weight: var(--basis-text-font-weight-bold);
  }
  .voorbeelden {
    display: grid;
    gap: var(--app-ruimte-s);
  }
  .voorbeeld {
    padding: var(--app-ruimte-m) var(--app-ruimte-l);
    border: var(--app-rand) solid var(--app-lijn);
    border-radius: var(--app-hoek-groot);
    background: var(--app-vlak);
  }
  .voorbeeld.nog-niet {
    border-style: dashed;
    background: var(--app-vlak-zacht);
    color: var(--app-tekst-zacht);
  }
  .voorbeeld p {
    margin: 0 0 var(--app-ruimte-xs);
  }
  .zin {
    font-size: var(--basis-text-font-size-lg);
  }
  .code {
    margin-right: var(--app-ruimte-s);
    font-size: var(--basis-text-font-size-sm);
    font-weight: var(--basis-text-font-weight-bold);
    color: var(--app-tekst-zacht);
  }
  .invullen {
    padding: 0 0.2em;
    border-bottom: var(--app-rand-dik) dotted var(--app-accent);
    background: var(--app-accent-heel-zacht);
  }
  .labels {
    display: flex;
    flex-wrap: wrap;
    gap: var(--app-ruimte-xs);
  }
  .label {
    padding: 0 var(--app-ruimte-s);
    border: var(--app-rand) solid var(--app-lijn);
    border-radius: var(--basis-border-radius-round);
    font-size: var(--basis-text-font-size-sm);
  }
  .status-eis {
    border-color: var(--app-geslaagd-lijn);
    background: var(--app-geslaagd-vlak);
    color: var(--app-geslaagd-tekst);
  }
  .status-nog-niet {
    border-style: dashed;
  }
</style>
