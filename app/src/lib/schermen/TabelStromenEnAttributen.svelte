<!--
  Table of streams and attributes (PSA 8.4, API 3.3): per attribute where it comes in,
  whether it goes to the recipient, its derived role and why. With a text summary (PSA 7).
-->
<script lang="ts">
  import type { Diensten, Plek } from '../diensten';
  import './basis.css';
  import { KANAAL } from './labels';
  import { laadBij } from './laden.svelte';
  import OordeelLabel from './OordeelLabel.svelte';
  import RolLabel from './RolLabel.svelte';

  type Bron = Pick<Diensten, 'tabelStromenEnAttributen' | 'opWijziging'>;
  let { diensten, gaNaar }: { diensten: Bron; gaNaar?: (plek: Plek) => void } = $props();

  const tabel = laadBij(
    (l) => diensten.opWijziging(l),
    () => diensten.tabelStromenEnAttributen(),
  );
</script>

<section class="dm-scherm" aria-labelledby="rollen-kop">
  <h2 id="rollen-kop">Stromen en attributen</h2>
  {#if tabel.fout}
    <p role="alert">{tabel.fout}</p>
  {:else if tabel.waarde}
    <p class="samenvatting">{tabel.waarde.samenvatting}</p>
    <!-- A scrollable table must be reachable by keyboard (WCAG 2.1.1). -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="breed" role="region" aria-labelledby="rollen-kop" tabindex="0">
      <table>
        <caption>Per attribuut: waar het binnenkomt, of het naar de afnemer gaat, en de rol die daaruit volgt</caption>
        <thead>
          <tr>
            <th scope="col">Attribuut en gegevensverzameling</th>
            <th scope="col">Komt binnen via</th>
            <th scope="col">Gaat naar de afnemer</th>
            <th scope="col">Rol</th>
            <th scope="col">Waarom</th>
            <th scope="col">Consistentie</th>
          </tr>
        </thead>
        <tbody>
          {#each tabel.waarde.rijen as rij (rij.attribuut.id)}
            <tr>
              <th scope="row">
                {rij.attribuut.naam}<span class="bij">bij {rij.gegevensverzameling.naam}</span>
              </th>
              <td>
                {#if rij.komtBinnenVia.waarde}
                  {rij.komtBinnenVia.waarde.naam}
                  {#if rij.kanaal && rij.kanaal !== 'Bericht'}
                    <span class="extern">extern: {KANAAL[rij.kanaal]}</span>
                  {/if}
                {:else}
                  Geen stroom
                {/if}
              </td>
              <td>{rij.gaatNaarAfnemer ? 'Ja' : 'Nee'}</td>
              <td><RolLabel rol={rij.rol.waarde} /></td>
              <td>{rij.rol.waarom}</td>
              <td>
                {#if rij.consistentie.length === 0}
                  In orde
                {:else}
                  <ul class="kaal">
                    {#each rij.consistentie as m (m.sleutel)}
                      <li>
                        <OordeelLabel oordeel={m.oordeel} />
                        {m.tekstBijVeld}
                        {#if gaNaar}
                          <button type="button" aria-label="Ga naar: {m.plek.naam}" onclick={() => gaNaar(m.plek)}>Ga naar</button>
                        {/if}
                      </li>
                    {/each}
                  </ul>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <p>Laden…</p>
  {/if}
</section>

<style>
  .bij {
    display: block;
    font-weight: normal;
    color: var(--app-tekst-zacht);
  }
  .extern {
    display: inline-block;
    margin-left: var(--app-ruimte-xs);
    padding: 0 var(--app-ruimte-xs);
    border: var(--app-rand) dashed var(--app-lijn-sterk);
    border-radius: var(--app-hoek);
    font-size: 0.9em;
  }
</style>
