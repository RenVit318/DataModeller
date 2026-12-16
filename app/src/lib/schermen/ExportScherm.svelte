<!--
  Exporteren (PSA 8.8), in three steps on one screen: what stops the export (each with
  "Ga naar"), the version number with the explanation of PSA 5.4, and the files of PSA 5.1.
  "Testen en exporteren" runs all test cases first (exporteer); a test case that fails comes
  back as a blocker with "Testgeval bekijken". Saving to disk is a separate button, because
  the browser asks for a folder only right after a click, and the test run can take seconds.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { geldigeVersie, type Export, type ExportUitkomst, type Melding } from '../diensten';
  import { foutTekst, omgeving } from './context';
  import { veldId } from './formulier.svelte';
  import { ONDERDEEL, ONDERDEEL_VOLGORDE, UITKOMST_ICOON } from './labels';
  import { laadBij } from './laden.svelte';
  import OordeelLabel from './OordeelLabel.svelte';

  const o = omgeving();
  const status = laadBij(
    (l) => o.diensten.opWijziging(l),
    () => o.diensten.exportStatus(),
  );

  let versie = $state('');
  let aangeraakt = $state(false);
  let bezig = $state(false);
  let bewaren = $state(false);
  /** The last attempt: its outcome, and whether the specification changed after it. */
  let poging = $state<{ uitkomst: ExportUitkomst; gewijzigd: boolean } | null>(null);
  let bewaard = $state('');
  let resultaat = $state<HTMLElement>();
  let versieVeld = $state<HTMLInputElement>();

  $effect(() =>
    o.diensten.opWijziging(() => {
      if (poging) poging.gewijzigd = true;
    }),
  );

  /** Folder where the browser can (File System Access API), else a ZIP download (DM-009). */
  const mapMogelijk = typeof window !== 'undefined' && 'showDirectoryPicker' in window;

  // The test cases only run on export: their blockers come from the last attempt.
  const testBlokkades = $derived(
    poging && !poging.uitkomst.ok ? poging.uitkomst.blokkades.filter((b) => b.sleutel.startsWith('export-testgeval-')) : [],
  );
  const blokkades = $derived(status.waarde?.blokkades.filter((b) => b.sleutel !== 'export-versie') ?? []);
  const groepen = $derived(
    ONDERDEEL_VOLGORDE.map((soort) => ({ soort, meldingen: blokkades.filter((b) => b.plek.soort === soort) })).filter((g) => g.meldingen.length),
  );

  const vorige = $derived(status.waarde?.vorigeVersie ?? null);
  const voorstellen = $derived.by(() => {
    if (!vorige || !geldigeVersie(vorige)) return [{ versie: '1.0.0', waarom: 'eerste versie' }];
    const [a, b, c] = vorige.split('.').map(Number) as [number, number, number];
    return [
      { versie: `${a + 1}.0.0`, waarom: 'berichten kunnen anders beoordeeld worden' },
      { versie: `${a}.${b + 1}.0`, waarom: 'uitbreiding, bestaande uitkomsten blijven gelijk' },
      { versie: `${a}.${b}.${c + 1}`, waarom: 'alleen tekstwijzigingen' },
    ];
  });

  const nummer = $derived(versie.trim());
  const versieFout = $derived(
    !nummer ? 'Vul een versienummer in, of kies een van de voorstellen.' : geldigeVersie(nummer) ? '' : 'Vul een versienummer in met drie delen, zoals 1.0.0.',
  );
  const zelfdeVersie = $derived(!versieFout && nummer === vorige);
  const versieId = veldId('export', 'versie');

  const geexporteerd = $derived(poging?.uitkomst.ok ? poging.uitkomst.export : null);

  async function exporteer() {
    if (bezig) return;
    aangeraakt = true;
    if (versieFout) {
      await tick();
      versieVeld?.focus();
      return;
    }
    bezig = true;
    bewaard = '';
    o.meld('De testgevallen draaien en het pakket wordt gemaakt…');
    try {
      const uitkomst = await o.diensten.exporteer(nummer);
      poging = { uitkomst, gewijzigd: false };
      o.meld(uitkomst.samenvatting);
      if (uitkomst.ok) {
        versie = '';
        aangeraakt = false;
      }
      await tick();
      resultaat?.focus();
    } catch (e) {
      o.meld(foutTekst(e));
    } finally {
      bezig = false;
    }
  }

  async function bewaar(uit: Export) {
    if (bewaren) return;
    bewaren = true;
    try {
      await o.diensten.bewaarExport(uit);
      bewaard = mapMogelijk ? `Versie ${uit.versie} is bewaard in de gekozen map.` : `Versie ${uit.versie} is gedownload als ZIP-bestand.`;
      o.meld(bewaard);
    } catch (e) {
      o.meld(foutTekst(e));
    } finally {
      bewaren = false;
    }
  }

  const actie = (m: Melding) => m.actie ?? 'Ga naar';
</script>

<section class="export" aria-labelledby="export-kop">
  <h2 id="export-kop" tabindex="-1">Exporteren</h2>
  <p class="inleiding">
    De export maakt het specificatiepakket voor de afnemer en, apart daarvan, het werkbestand van de app. Eerst draaien alle testgevallen; pas als
    alles in orde is, ontstaat het pakket.
  </p>

  {#if status.fout}
    <p role="alert">{status.fout}</p>
  {:else if !status.waarde}
    <p>De export wordt voorbereid…</p>
  {:else}
    <section class="stap" aria-labelledby="stap-blokkades">
      <h3 id="stap-blokkades"><span class="nr" aria-hidden="true">1</span> Wat de export tegenhoudt</h3>
      {#if blokkades.length === 0 && testBlokkades.length === 0}
        <p class="vrij"><span aria-hidden="true">✔</span> Niets houdt de export tegen. De testgevallen draaien bij het exporteren.</p>
      {:else}
        {#if blokkades.length}
          <p class="samenvatting">
            {blokkades.length === 1 ? '1 punt houdt de export tegen. Los dit eerst op.' : `${blokkades.length} punten houden de export tegen. Los ze eerst op.`}
          </p>
          {#each groepen as g (g.soort)}
            <h4>{ONDERDEEL[g.soort]}</h4>
            <ul class="kaal blokkades">
              {#each g.meldingen as m (m.sleutel)}
                <li>
                  <div><OordeelLabel oordeel={m.oordeel} />: {m.tekst}</div>
                  {#if g.soort !== 'export'}
                    <button type="button" aria-label="{actie(m)}: {m.plek.naam}" onclick={() => o.gaNaarPlek(m.plek)}>{actie(m)}</button>
                  {/if}
                </li>
              {/each}
            </ul>
          {/each}
        {/if}
        {#if testBlokkades.length}
          <h4>Testgevallen bij de laatste poging</h4>
          {#if poging?.gewijzigd}
            <p class="uitleg">De specificatie is daarna gewijzigd. Exporteer opnieuw om te zien of dit is opgelost.</p>
          {/if}
          <ul class="kaal blokkades">
            {#each testBlokkades as m (m.sleutel)}
              <li>
                <div><OordeelLabel oordeel={m.oordeel} />: {m.tekst}</div>
                <button type="button" aria-label="{actie(m)}: {m.plek.naam}" onclick={() => o.gaNaarPlek(m.plek)}>{actie(m)}</button>
              </li>
            {/each}
          </ul>
        {/if}
      {/if}
    </section>

    <section class="stap" aria-labelledby="stap-versie">
      <h3 id="stap-versie"><span class="nr" aria-hidden="true">2</span> Versienummer</h3>
      <p>{vorige ? `De vorige export was versie ${vorige}.` : 'Deze specificatie is nog niet eerder geëxporteerd.'}</p>
      <div class="veld">
        <label for={versieId}>Versienummer van deze export</label>
        <span class="uitleg" id="{versieId}-uitleg">{status.waarde.uitlegVersie}</span>
        <input
          id={versieId}
          data-veld="versie"
          type="text"
          inputmode="decimal"
          autocomplete="off"
          aria-invalid={aangeraakt && !!versieFout}
          aria-describedby="{versieId}-uitleg{aangeraakt && versieFout ? ` ${versieId}-fout` : ''}{zelfdeVersie ? ` ${versieId}-zelfde` : ''}"
          bind:value={versie}
          bind:this={versieVeld}
          onkeydown={(e) => {
            if (e.key === 'Enter') void exporteer();
          }}
        />
        {#if aangeraakt && versieFout}
          <p class="fout" id="{versieId}-fout"><OordeelLabel oordeel="Blokkade" />: {versieFout}</p>
        {:else if zelfdeVersie}
          <p class="let-op" id="{versieId}-zelfde"><OordeelLabel oordeel="Waarschuwing" />: Dit is hetzelfde nummer als de vorige export. Kies een hoger nummer als er iets veranderd is.</p>
        {/if}
      </div>
      <div class="voorstellen" role="group" aria-label="Voorstellen voor het versienummer">
        {#each voorstellen as v (v.versie)}
          <button type="button" aria-pressed={nummer === v.versie} onclick={() => ((versie = v.versie), (aangeraakt = true))}>
            <strong>{v.versie}</strong> <span>{v.waarom}</span>
          </button>
        {/each}
      </div>
    </section>

    <section class="stap" aria-labelledby="stap-bestanden">
      <h3 id="stap-bestanden"><span class="nr" aria-hidden="true">3</span> Wat de export oplevert</h3>
      <p>
        Een map met {status.waarde.bestanden.length - 1}
        {status.waarde.bestanden.length - 1 === 1 ? 'bestand' : 'bestanden'} voor het pakket, en het werkbestand van de app ernaast.
      </p>
      <details>
        <summary>Toon de bestanden en wat erin staat</summary>
        <div class="breed" tabindex="-1">
          <table>
            <caption class="sr">Bestanden van de export</caption>
            <thead>
              <tr><th scope="col">Bestand</th><th scope="col">Inhoud</th></tr>
            </thead>
            <tbody>
              {#each status.waarde.bestanden as b (b.pad)}
                <tr class:werkbestand={b.pad.startsWith('app/')}>
                  <th scope="row"><code>{b.pad}</code></th>
                  <td>{b.inhoud}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </details>
    </section>

    <div class="knoppen">
      <button type="button" class="hoofd" aria-disabled={bezig} onclick={exporteer}>
        {bezig ? 'Bezig met testen en exporteren…' : 'Testen en exporteren'}
      </button>
    </div>
    {#if blokkades.length}
      <p class="uitleg">De export lukt pas als de punten bij stap 1 zijn opgelost.</p>
    {/if}

    {#if poging}
      <div class="resultaat" class:gelukt={poging.uitkomst.ok} bind:this={resultaat} tabindex="-1" aria-labelledby="resultaat-kop">
        <h3 id="resultaat-kop">
          {#if poging.uitkomst.ok}<span aria-hidden="true">✔</span> Export gelukt{:else}<span aria-hidden="true">⛔</span> Export niet gelukt{/if}
        </h3>
        <p>{poging.uitkomst.samenvatting}</p>
        {#if poging.uitkomst.testRun}
          {@const run = poging.uitkomst.testRun}
          <details>
            <summary>Testgevallen: {run.samenvatting}</summary>
            <ul class="kaal">
              {#each run.uitkomsten as u (u.testgeval.id)}
                <li><span aria-hidden="true">{UITKOMST_ICOON[u.uitkomst]}</span> {u.uitkomst}: {u.testgeval.naam}</li>
              {/each}
            </ul>
          </details>
        {/if}
        {#if geexporteerd}
          <p>Bewaar de export nu op je computer. {mapMogelijk ? 'Je kiest zelf de map; de app maakt daarin een map met de naam en het versienummer.' : 'Je browser downloadt een ZIP-bestand met daarin de map.'}</p>
          <div class="knoppen">
            <button type="button" class="hoofd" aria-disabled={bewaren} onclick={() => geexporteerd && bewaar(geexporteerd)}>
              {mapMogelijk ? 'Bewaren in een map…' : 'Downloaden als ZIP'}
            </button>
          </div>
          {#if bewaard}<p role="status"><span aria-hidden="true">✔</span> {bewaard}</p>{/if}
        {:else}
          <p>Los de punten bij stap 1 op en exporteer opnieuw.</p>
        {/if}
      </div>
    {/if}
  {/if}
</section>

<style>
  .export {
    max-width: 52rem;
  }
  .inleiding {
    color: var(--app-tekst-zacht);
  }
  .stap {
    margin: var(--app-ruimte-l) 0;
    padding: var(--app-ruimte-m) var(--app-ruimte-xl) var(--app-ruimte-l);
    border: var(--app-rand) solid var(--app-lijn);
    border-radius: var(--app-hoek-groot);
    background: var(--app-vlak);
    box-shadow: var(--app-schaduw);
  }
  .stap h3 {
    margin: 0 0 var(--app-ruimte-s);
    display: flex;
    align-items: center;
    gap: var(--app-ruimte-s);
  }
  .nr {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.75rem;
    height: 1.75rem;
    border-radius: var(--basis-border-radius-round);
    background: var(--app-accent);
    color: var(--basis-color-accent-1-inverse-color-default);
    font-size: var(--basis-text-font-size-sm);
  }
  h4 {
    margin: var(--app-ruimte-m) 0 var(--app-ruimte-xs);
    font-size: var(--basis-text-font-size-md);
  }
  .blokkades li {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--app-ruimte-xs) var(--app-ruimte-l);
    padding: var(--app-ruimte-s) var(--app-ruimte-m);
    border-left: var(--app-rand-accent) solid var(--app-blokkade-lijn);
    border-radius: 0 var(--app-hoek) var(--app-hoek) 0;
    background: var(--app-blokkade-vlak);
  }
  .blokkades li + li {
    margin-top: var(--app-ruimte-xs);
  }
  .blokkades li > div {
    flex: 1 1 20em;
  }
  .vrij {
    padding: var(--app-ruimte-s) var(--app-ruimte-m);
    border-left: var(--app-rand-accent) solid var(--app-geslaagd-lijn);
    border-radius: 0 var(--app-hoek) var(--app-hoek) 0;
    background: var(--app-geslaagd-vlak);
    color: var(--app-geslaagd-tekst);
  }
  .fout {
    margin: var(--app-ruimte-xs) 0 0;
  }
  .let-op {
    margin: var(--app-ruimte-xs) 0 0;
  }
  .voorstellen {
    display: flex;
    flex-wrap: wrap;
    gap: var(--app-ruimte-s);
  }
  .voorstellen button {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    text-align: left;
    padding: var(--app-ruimte-xs) var(--app-ruimte-m);
    border-color: var(--app-lijn-sterk);
    color: var(--app-tekst);
  }
  .voorstellen button span {
    font-size: var(--basis-text-font-size-sm);
    font-weight: var(--basis-text-font-weight-default);
    color: var(--app-tekst-zacht);
  }
  .voorstellen button[aria-pressed='true'] {
    border-color: var(--app-accent);
    background: var(--app-accent-zacht);
    color: var(--basis-color-accent-1-color-document);
  }
  .werkbestand th,
  .werkbestand td {
    border-top: var(--app-rand-dik) dashed var(--app-lijn-sterk);
    color: var(--app-tekst-zacht);
  }
  details > summary {
    margin: var(--app-ruimte-xs) 0;
  }
  code {
    font-family: var(--basis-text-font-family-monospace);
    font-size: var(--basis-text-font-size-sm);
    white-space: nowrap;
  }
  .resultaat {
    margin: var(--app-ruimte-l) 0;
    padding: var(--app-ruimte-m) var(--app-ruimte-l);
    border-left: var(--app-rand-accent) solid var(--app-blokkade-lijn);
    border-radius: 0 var(--app-hoek) var(--app-hoek) 0;
    background: var(--app-blokkade-vlak);
  }
  .resultaat.gelukt {
    border-left-color: var(--app-geslaagd-lijn);
    background: var(--app-geslaagd-vlak);
  }
  .resultaat h3 {
    margin: 0 0 var(--app-ruimte-xs);
  }
  .resultaat:focus {
    outline: none;
  }
  .resultaat:focus-visible {
    outline: var(--basis-focus-outline-width) var(--basis-focus-outline-style) var(--basis-focus-outline-color);
  }
</style>
