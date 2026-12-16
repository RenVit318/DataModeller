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
      <ul class="boom">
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
  .boom li {
    margin: var(--app-ruimte-xs) 0;
  }
</style>
