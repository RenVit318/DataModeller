<!--
  Exporteren (PSA 8.8). The export itself (exportStatus, exporteer) is a package of its own;
  until the services have it, this screen shows what would stop the export, each with "Ga naar".
-->
<script lang="ts">
  import { omgeving } from './context';
  import { laadBij } from './laden.svelte';
  import OordeelLabel from './OordeelLabel.svelte';

  const o = omgeving();
  const controle = laadBij(
    (l) => o.diensten.opWijziging(l),
    () => o.diensten.controleer(),
  );
  const blokkades = $derived((controle.waarde?.meldingen ?? []).filter((m) => m.blokkeertExport));
</script>

<section aria-labelledby="export-kop">
  <h2 id="export-kop" tabindex="-1">Exporteren</h2>
  <p>Exporteren is nog niet beschikbaar in deze versie van de app.</p>
  {#if controle.waarde}
    <h3>Wat de export tegenhoudt</h3>
    {#if blokkades.length}
      <ul class="kaal">
        {#each blokkades as m (m.sleutel)}
          <li>
            <OordeelLabel oordeel={m.oordeel} />: {m.tekst}
            <button type="button" aria-label="Ga naar: {m.plek.naam}" onclick={() => o.gaNaarPlek(m.plek)}>Ga naar</button>
          </li>
        {/each}
      </ul>
    {:else}
      <p>Niets: de specificatie houdt de export niet tegen.</p>
    {/if}
  {/if}
</section>
