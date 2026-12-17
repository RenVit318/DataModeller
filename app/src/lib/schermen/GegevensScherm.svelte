<!--
  Gegevens (PSA 8.3, API 3.4): the tree of data collections with their attributes, the form of
  a data collection, and the screen of an attribute, which is the hub (PSA 8.1).
-->
<script lang="ts">
  import AttribuutFormulier from './AttribuutFormulier.svelte';
  import { omgeving, type Navigatie } from './context';
  import GegevensverzamelingFormulier from './GegevensverzamelingFormulier.svelte';
  import { laadBij } from './laden.svelte';
  import OordeelLabel from './OordeelLabel.svelte';
  import RolLabel from './RolLabel.svelte';

  let { plek }: { plek: Navigatie } = $props();
  const o = omgeving();
  const boom = laadBij(
    (l) => o.diensten.opWijziging(l),
    () => o.diensten.boomGegevens(),
  );
  const soort = $derived(plek.nieuw?.soort ?? plek.soort);
</script>

{#if soort === 'attribuut'}
  <AttribuutFormulier {plek} />
{:else if soort === 'gegevensverzameling'}
  <GegevensverzamelingFormulier {plek} />
{:else}
  <section aria-labelledby="gegevens-kop">
    <h2 id="gegevens-kop" tabindex="-1">Gegevens</h2>
    <p>De gegevensverzamelingen met hun attributen. Open een attribuut om de definitie, eisen en afleidingsregel vast te leggen.</p>
    <div class="knoppen">
      <button type="button" class="hoofd" onclick={() => o.gaNaar({ scherm: 'gegevens', nieuw: { soort: 'gegevensverzameling' } })}>Gegevensverzameling toevoegen</button>
    </div>
    {#if boom.waarde?.length}
      <ul class="kaal boom">
        {#each boom.waarde as g (g.gegevensverzameling.id)}
          <li>
            <a href="#gegevens" onclick={(e) => { e.preventDefault(); o.gaNaar({ scherm: 'gegevens', soort: 'gegevensverzameling', id: g.gegevensverzameling.id }); }}>{g.gegevensverzameling.naam}</a>
            {#if g.meldingen.Blokkade}<OordeelLabel oordeel="Blokkade" /> {g.meldingen.Blokkade}{/if}
            {#if g.meldingen.Waarschuwing}<OordeelLabel oordeel="Waarschuwing" /> {g.meldingen.Waarschuwing}{/if}
            <ul>
              {#each g.attributen as a (a.attribuut.id)}
                <li>
                  <a href="#gegevens" onclick={(e) => { e.preventDefault(); o.gaNaar({ scherm: 'gegevens', soort: 'attribuut', id: a.attribuut.id }); }}>{a.attribuut.naam}</a>
                  <RolLabel rol={a.rol} />
                </li>
              {/each}
              <li>
                <button type="button" onclick={() => o.gaNaar({ scherm: 'gegevens', nieuw: { soort: 'attribuut', vooraf: { gegevensverzameling: g.gegevensverzameling.id } } })}>
                  Attribuut toevoegen<span class="sr"> aan {g.gegevensverzameling.naam}</span>
                </button>
              </li>
            </ul>
          </li>
        {/each}
      </ul>
    {:else if boom.waarde}
      <p>Nog geen gegevensverzamelingen. Begin met de gegevensverzameling die de afnemer ontvangt, zoals een transport.</p>
    {/if}
  </section>
{/if}

<style>
  /* Each data set is a card; its attributes are rows that are touch targets as a whole. */
  .boom {
    display: grid;
    gap: var(--app-ruimte-l);
    max-width: 52rem;
  }
  .boom > li {
    padding: var(--app-ruimte-m) var(--app-ruimte-l) var(--app-ruimte-l);
    border: var(--app-rand) solid var(--app-lijn);
    border-radius: var(--app-hoek-groot);
    background: var(--app-vlak);
    box-shadow: var(--app-schaduw);
  }
  .boom > li > a {
    display: inline-flex;
    align-items: center;
    min-height: var(--app-bedieningshoogte);
    font-size: var(--basis-text-font-size-lg);
    font-weight: var(--basis-text-font-weight-bold);
    text-decoration: none;
  }
  .boom > li > ul {
    list-style: none;
    margin: var(--app-ruimte-s) 0 0;
    padding: 0;
    border-top: var(--app-rand) solid var(--app-lijn);
  }
  .boom > li > ul > li {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--app-ruimte-s);
    min-height: var(--app-bedieningshoogte);
    padding: var(--app-ruimte-xs) var(--app-ruimte-s);
    border-bottom: var(--app-rand) solid var(--app-lijn);
  }
  .boom > li > ul > li:last-child {
    border-bottom: 0;
    padding-top: var(--app-ruimte-m);
  }
  .boom > li > ul > li:has(> a):hover {
    background: var(--app-accent-heel-zacht);
  }
  .boom > li > ul > li > a {
    text-decoration: none;
  }
  .boom > li > ul > li > a::before {
    content: '';
    position: absolute;
    inset: 0;
  }
  .boom > li > ul > li > a:focus-visible {
    background: none;
    box-shadow: none;
    outline: none;
  }
  .boom > li > ul > li:has(> a:focus-visible) {
    outline: var(--basis-focus-outline-width) var(--basis-focus-outline-style) var(--basis-focus-outline-color);
    box-shadow: 0 0 0 calc(2px + var(--basis-focus-outline-width)) var(--basis-focus-background-color);
  }
</style>
