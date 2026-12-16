<!--
  The start screen before a specification is open (PSA 8.3): Nieuwe specificatie, Specificatie
  openen (a package with or without working file) and the recently opened specifications.
-->
<script lang="ts">
  import type { RecenteSpecificatie } from '../diensten';
  import './basis.css';
  import { foutTekst, type SchermDiensten } from './context';

  let { diensten, geopend }: { diensten: SchermDiensten; geopend: (samenvatting: string) => void } = $props();

  let naam = $state('');
  let basisadres = $state('');
  let fout = $state('');
  let recent = $state<RecenteSpecificatie[]>([]);
  $effect(() => {
    void diensten.recenteSpecificaties().then((r) => (recent = r), () => (recent = []));
  });

  async function nieuw(e: SubmitEvent) {
    e.preventDefault();
    if (!naam.trim()) {
      fout = 'Geef de specificatie een naam.';
      return;
    }
    try {
      const adres = basisadres.trim();
      await diensten.nieuweSpecificatie(adres ? { naam: naam.trim(), namespace: adres } : { naam: naam.trim() });
      geopend(`Nieuwe specificatie ${naam.trim()} gemaakt.`);
    } catch (x) {
      fout = foutTekst(x);
    }
  }
  async function open(e: Event) {
    const lijst = (e.currentTarget as HTMLInputElement).files;
    if (!lijst?.length) return;
    try {
      const { pakket, werkbestand } = await diensten.leesBestanden(lijst);
      const r = await diensten.openPakket(pakket, werkbestand);
      geopend(r.samenvatting);
    } catch (x) {
      fout = foutTekst(x);
    }
  }
  async function openRecent(id: string) {
    try {
      const k = await diensten.openRecent(id);
      geopend(`${k.naam} geopend.`);
    } catch (x) {
      fout = foutTekst(x);
    }
  }
  const datum = (iso: string) => new Date(iso).toLocaleString('nl-NL', { dateStyle: 'medium', timeStyle: 'short' });
</script>

<main class="dm-scherm begin">
  <h1>DataModeller</h1>
  <p>Specificeer attributen en kwaliteitseisen, test ze en exporteer ze als specificatiepakket.</p>
  {#if fout}<p role="alert">{fout}</p>{/if}

  <section aria-labelledby="nieuw-kop">
    <h2 id="nieuw-kop">Nieuwe specificatie</h2>
    <form onsubmit={nieuw}>
      <div class="veld">
        <label for="nieuw-naam">Naam</label>
        <input id="nieuw-naam" type="text" bind:value={naam} />
      </div>
      <details>
        <summary>Meer instellingen</summary>
        <div class="veld">
          <label for="nieuw-basisadres">Webadres voor de namen in het pakket</label>
          <span class="uitleg" id="nieuw-basisadres-uitleg">Niet verplicht. Het adres waaronder je organisatie de begrippen publiceert, zoals https://example.org/diertransport#.</span>
          <input id="nieuw-basisadres" type="text" bind:value={basisadres} aria-describedby="nieuw-basisadres-uitleg" />
        </div>
      </details>
      <div class="knoppen"><button type="submit" class="hoofd">Nieuwe specificatie</button></div>
    </form>
  </section>

  <section aria-labelledby="open-kop">
    <h2 id="open-kop">Specificatie openen</h2>
    <div class="veld">
      <label for="open-map">Kies de map van een specificatiepakket</label>
      <span class="uitleg" id="open-map-uitleg">Met of zonder werkbestand. Zonder werkbestand zijn formules alleen als SPARQL te lezen.</span>
      <input id="open-map" type="file" webkitdirectory multiple aria-describedby="open-map-uitleg" onchange={open} />
    </div>
  </section>

  <section aria-labelledby="recent-kop">
    <h2 id="recent-kop">Laatst geopend</h2>
    {#if recent.length}
      <ul class="kaal recent">
        {#each recent as r (r.id)}
          <li><button type="button" onclick={() => openRecent(r.id)}>{r.naam}</button> <span class="uitleg-inline">{datum(r.laatstGeopend)}</span></li>
        {/each}
      </ul>
    {:else}
      <p>Nog geen specificaties geopend.</p>
    {/if}
  </section>
</main>

<style>
  .begin {
    max-width: 44rem;
    margin: var(--app-ruimte-xxl) auto;
    padding: 0 var(--app-ruimte-l);
  }
  .begin > h1 {
    margin-bottom: var(--app-ruimte-s);
    color: var(--basis-color-accent-1-color-document);
  }
  .begin > h1::before {
    content: '';
    display: block;
    width: 3rem;
    height: var(--app-rand-accent);
    margin-bottom: var(--app-ruimte-m);
    background: var(--app-accent);
  }
  .begin > p {
    font-size: var(--basis-text-font-size-lg);
    color: var(--app-tekst-zacht);
    margin-bottom: var(--app-ruimte-xl);
  }
  .begin > section {
    background: var(--app-vlak);
    border: var(--app-rand) solid var(--app-lijn);
    border-radius: var(--app-hoek-groot);
    padding: var(--app-ruimte-l) var(--app-ruimte-xl);
    margin-bottom: var(--app-ruimte-l);
    box-shadow: var(--app-schaduw);
  }
  .begin h2 {
    font-size: var(--basis-text-font-size-lg);
    margin-top: 0;
  }
  .recent li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--app-ruimte-m);
    margin-bottom: var(--app-ruimte-s);
  }
  .uitleg-inline {
    color: var(--app-tekst-zacht);
    font-size: var(--basis-text-font-size-sm);
  }
</style>
