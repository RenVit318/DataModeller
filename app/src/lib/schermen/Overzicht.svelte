<!-- Start screen of a specification (PSA 8.3): agreement, data product, one line per stream, messages. -->
<script lang="ts">
  import { omgeving } from './context';
  import { OORDELEN } from './labels';
  import { laadBij } from './laden.svelte';
  import OordeelLabel from './OordeelLabel.svelte';

  const o = omgeving();
  const overzicht = laadBij(
    (l) => o.diensten.opWijziging(l),
    () => o.diensten.overzicht(),
  );
</script>

<section aria-labelledby="overzicht-kop">
  <h2 id="overzicht-kop" tabindex="-1">Overzicht</h2>
  {#if overzicht.fout}
    <p role="alert">{overzicht.fout}</p>
  {:else if overzicht.waarde}
    {@const w = overzicht.waarde}
    <dl>
      <dt>Afspraak</dt>
      <dd>{w.afspraak || 'Nog niet ingevuld'}</dd>
      <dt>Dataproduct</dt>
      <dd>{w.dataproduct || 'Nog niet ingevuld'}</dd>
    </dl>
    <h3>Stromen</h3>
    {#if w.stromen.length}
      <ul>
        {#each w.stromen as s (s.stroom.id)}
          <li>
            <a href="#stromen" onclick={(e) => { e.preventDefault(); o.gaNaar({ scherm: 'stromen', soort: 'stroom', id: s.stroom.id }); }}>{s.stroom.naam}</a>{#if s.zin}: {s.zin}{/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p>Nog geen stromen.</p>
    {/if}
    <h3>Meldingen</h3>
    <p>{w.samenvatting}</p>
    <ul class="kaal">
      {#each OORDELEN as x (x)}
        <li><OordeelLabel oordeel={x} />: {w.meldingen[x]}</li>
      {/each}
    </ul>
    <h3>Aan het werk</h3>
    <p>Werk in deze volgorde: eerst de afspraak, dan de gegevens die de afnemer krijgt, dan de stromen die ze leveren, en daarna eisen, afleidingsregels en testgevallen.</p>
    <ul class="kaal werk">
      <li><button type="button" onclick={() => o.gaNaar({ scherm: 'afspraak' })}>Afspraak invullen</button></li>
      <li><button type="button" onclick={() => o.gaNaar({ scherm: 'gegevens' })}>Gegevens vastleggen</button></li>
      <li><button type="button" onclick={() => o.gaNaar({ scherm: 'stromen' })}>Stromen vastleggen</button></li>
    </ul>
  {/if}
</section>

<style>
  dt {
    font-weight: 600;
  }
  dd {
    margin: 0 0 var(--app-ruimte-s);
  }
  .werk li {
    display: inline-block;
    margin: 0 var(--app-ruimte-s) var(--app-ruimte-s) 0;
  }
</style>
