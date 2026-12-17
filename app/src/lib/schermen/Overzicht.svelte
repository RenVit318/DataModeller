<!--
  Start screen of a specification (PSA 8.3): progress with the next step (DM-049), agreement,
  data product, one line per stream, messages.
-->
<script lang="ts">
  import { naWijzigingOfTestRun, omgeving } from './context';
  import { OORDELEN } from './labels';
  import { laadBij } from './laden.svelte';
  import OordeelLabel from './OordeelLabel.svelte';
  import { voortgang } from './voortgang';

  const o = omgeving();
  const overzicht = laadBij(
    (l) => o.diensten.opWijziging(l),
    () => o.diensten.overzicht(),
  );
  // What is done and the next step (DM-049); loads again after a change or a test run.
  const d = o.diensten;
  const stand = laadBij(naWijzigingOfTestRun(o), async () =>
    voortgang({
      afspraak: await d.leesAfspraak(),
      stromen: await d.lijstStromen(),
      gegevens: await d.boomGegevens(),
      eisen: await d.lijstEisen(),
      regels: (await d.lijstAfleidingsregels()).length,
      testgevallen: await d.lijstTestgevallen(),
      run: await d.laatsteTestRun(),
      export: await d.exportStatus(),
    }),
  );
</script>

<section aria-labelledby="overzicht-kop">
  <h2 id="overzicht-kop" tabindex="-1">Overzicht</h2>
  {#if overzicht.fout}
    <p role="alert">{overzicht.fout}</p>
  {:else if overzicht.waarde}
    {@const w = overzicht.waarde}
    {#if stand.waarde}
      {@const v = stand.waarde}
      <section class="voortgang" aria-labelledby="voortgang-kop">
        <h3 id="voortgang-kop">Voortgang</h3>
        {#if v.volgende}
          <div class="volgende">
            <p><strong>Volgende stap: {v.volgende.naam}.</strong> {v.volgende.tekst}</p>
            <button type="button" class="hoofd" onclick={() => v.volgende && o.gaNaar(v.volgende.naar)}>{v.volgende.actie}</button>
          </div>
        {/if}
        <ol class="kaal stappen">
          {#each v.stappen as s (s.naam)}
            <li class:af={s.af}>
              <span class="teken" aria-hidden="true">{s.af ? '✔' : '○'}</span>
              <span>
                <span class="status">{s.af ? 'Klaar' : 'Nog niet klaar'}:</span>
                <a href="#{s.naar.scherm}" onclick={(e) => { e.preventDefault(); o.gaNaar(s.naar); }}>{s.naam}</a>: {s.tekst}
              </span>
            </li>
          {/each}
        </ol>
      </section>
    {/if}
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
  {/if}
</section>

<style>
  dt {
    font-weight: 600;
  }
  dd {
    margin: 0 0 var(--app-ruimte-s);
  }
  .volgende {
    background: var(--app-vlak-zacht);
    border-left: var(--app-rand-accent) solid var(--app-accent-lijn);
    padding: var(--app-ruimte-s) var(--app-ruimte-m);
    margin-bottom: var(--app-ruimte-m);
  }
  .stappen li {
    display: flex;
    gap: var(--app-ruimte-s);
    padding: var(--app-ruimte-xs) 0;
    border-bottom: var(--app-rand) solid var(--app-lijn);
  }
  .teken {
    flex: 0 0 1.5em;
    color: var(--app-tekst-zacht);
  }
  .af .teken {
    color: var(--app-geslaagd);
  }
  .status {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
