<!--
  Controle-overzicht (PSA 8.7, API 3.9): "Wat moet ik nu oplossen?". A text summary on top,
  then three tabs: messages, dependencies and test outcomes. Each is a table with a short text.
-->
<script lang="ts">
  import type { Diensten, Melding, Plek, TestRun } from '../diensten';
  import './basis.css';
  import { ONDERDEEL, ONDERDEEL_VOLGORDE, OORDELEN, UITKOMST_ICOON, VERWACHTING } from './labels';
  import { laadBij } from './laden.svelte';
  import OordeelLabel from './OordeelLabel.svelte';

  type Bron = Pick<Diensten, 'controleer' | 'afhankelijkheden' | 'samenvattingAfhankelijkheden' | 'lijstTestgevallen' | 'laatsteTestRun' | 'draaiTestgevallen' | 'opWijziging'>;
  type Tab = 'meldingen' | 'afhankelijkheden' | 'testuitkomsten';

  let {
    diensten,
    gaNaar,
    start = 'meldingen',
    opTestRun,
  }: { diensten: Bron; gaNaar?: (plek: Plek) => void; start?: Tab; opTestRun?: (luisteraar: () => void) => () => void } = $props();

  const id = $props.id();
  const opWijziging: Diensten['opWijziging'] = (l) => diensten.opWijziging(l);
  const controle = laadBij(opWijziging, () => diensten.controleer());
  const afhankelijk = laadBij(opWijziging, async () => ({ lijst: await diensten.afhankelijkheden(), samenvatting: await diensten.samenvattingAfhankelijkheden() }));
  // A run from the header shows here too (DM-048).
  const naWijzigingOfTest = (l: () => void) => {
    const a = diensten.opWijziging(l);
    const b = opTestRun?.(l);
    return () => {
      a();
      b?.();
    };
  };
  const testen = laadBij(naWijzigingOfTest, async () => ({ groepen: await diensten.lijstTestgevallen(), run: await diensten.laatsteTestRun() }));

  const TABS: { tab: Tab; naam: string }[] = [
    { tab: 'meldingen', naam: 'Meldingen' },
    { tab: 'afhankelijkheden', naam: 'Afhankelijkheden' },
    { tab: 'testuitkomsten', naam: 'Testuitkomsten' },
  ];
  // svelte-ignore state_referenced_locally
  let gekozen = $state<Tab>(start);
  const knoppen: Record<string, HTMLButtonElement> = {};

  function pijltjes(e: KeyboardEvent, i: number) {
    const naar = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key];
    if (naar === undefined) return;
    e.preventDefault();
    const t = TABS[(naar + TABS.length) % TABS.length];
    if (!t) return;
    gekozen = t.tab;
    knoppen[t.tab]?.focus();
  }

  // Messages: sortable by judgement and by part (PSA 8.7).
  let sorteer = $state<'oordeel' | 'onderdeel'>('oordeel');
  const rang = (m: Melding) => OORDELEN.indexOf(m.oordeel);
  const plaats = (m: Melding) => ONDERDEEL_VOLGORDE.indexOf(m.plek.soort);
  const meldingen = $derived.by(() => {
    const lijst = [...(controle.waarde?.meldingen ?? [])];
    const [eerst, dan] = sorteer === 'oordeel' ? [rang, plaats] : [plaats, rang];
    return lijst.sort((a, b) => eerst(a) - eerst(b) || dan(a) - dan(b) || a.plek.naam.localeCompare(b.plek.naam, 'nl'));
  });

  // Test outcomes: running announces the summary without moving focus (PSA 8.9).
  let draait = $state(false);
  let melding = $state('');
  async function draai() {
    if (draait) return;
    draait = true;
    melding = 'De testgevallen draaien…';
    try {
      const run: TestRun = await diensten.draaiTestgevallen({});
      melding = run.samenvatting;
      await testen.opnieuw();
    } catch (e) {
      melding = e instanceof Error ? e.message : String(e);
    } finally {
      draait = false;
    }
  }
  const uitkomstVan = (testgeval: string) => testen.waarde?.run?.uitkomsten.find((u) => u.testgeval.id === testgeval) ?? null;
</script>

<section class="dm-scherm controle" aria-labelledby="{id}-kop">
  <h2 id="{id}-kop">Controle</h2>
  {#if controle.fout}
    <p role="alert">{controle.fout}</p>
  {:else if controle.waarde}
    <p class="samenvatting">{controle.waarde.samenvatting}</p>
    <ul class="kaal telling" aria-label="Meldingen per oordeel">
      {#each OORDELEN as o (o)}
        <li><OordeelLabel oordeel={o} />: {controle.waarde.telling[o]}</li>
      {/each}
    </ul>
  {:else}
    <p>Laden…</p>
  {/if}

  <div class="tabs" role="tablist" aria-label="Onderdelen van de controle">
    {#each TABS as t, i (t.tab)}
      <button
        type="button"
        role="tab"
        id="{id}-tab-{t.tab}"
        aria-controls="{id}-paneel-{t.tab}"
        aria-selected={gekozen === t.tab}
        tabindex={gekozen === t.tab ? 0 : -1}
        bind:this={knoppen[t.tab]}
        onclick={() => (gekozen = t.tab)}
        onkeydown={(e) => pijltjes(e, i)}>{t.naam}</button
      >
    {/each}
  </div>

  <div role="tabpanel" id="{id}-paneel-meldingen" aria-labelledby="{id}-tab-meldingen" tabindex="0" hidden={gekozen !== 'meldingen'}>
    {#if controle.waarde}
      {#if meldingen.length === 0}
        <p>Er zijn geen meldingen.</p>
      {:else}
        <p>
          <label for="{id}-sorteer">Sorteren op</label>
          <select id="{id}-sorteer" bind:value={sorteer}>
            <option value="oordeel">Oordeel</option>
            <option value="onderdeel">Onderdeel</option>
          </select>
        </p>
        <!-- A scrollable table must be reachable by keyboard (WCAG 2.1.1). -->
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="breed" role="region" aria-label="Tabel meldingen" tabindex="0">
          <table>
            <caption>Meldingen over de specificatie, met de plek en wat je kunt doen</caption>
            <thead>
              <tr>
                <th scope="col">Oordeel</th>
                <th scope="col">Melding</th>
                <th scope="col">Plek</th>
                <th scope="col">Export</th>
                {#if gaNaar}<th scope="col"><span class="sr">Actie</span></th>{/if}
              </tr>
            </thead>
            <tbody>
              {#each meldingen as m (m.sleutel)}
                <tr id="{id}-melding-{m.sleutel}">
                  <td><OordeelLabel oordeel={m.oordeel} /></td>
                  <td>{m.tekst}</td>
                  <td>{ONDERDEEL[m.plek.soort]}: {m.plek.naam}</td>
                  <td>{m.blokkeertExport ? 'Houdt de export tegen' : 'Geen bezwaar'}</td>
                  {#if gaNaar}
                    <td>
                      <button type="button" aria-label="{m.actie ?? 'Ga naar'}: {m.plek.naam}" onclick={() => gaNaar(m.plek)}>{m.actie ?? 'Ga naar'}</button>
                    </td>
                  {/if}
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    {/if}
  </div>

  <div role="tabpanel" id="{id}-paneel-afhankelijkheden" aria-labelledby="{id}-tab-afhankelijkheden" tabindex="0" hidden={gekozen !== 'afhankelijkheden'}>
    {#if afhankelijk.fout}
      <p role="alert">{afhankelijk.fout}</p>
    {:else if afhankelijk.waarde}
      <p class="samenvatting">{afhankelijk.waarde.samenvatting}</p>
      {#if afhankelijk.waarde.lijst.length > 0}
        <!-- A scrollable table must be reachable by keyboard (WCAG 2.1.1). -->
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="breed" role="region" aria-label="Tabel afhankelijkheden" tabindex="0">
          <table>
            <caption>Per eis en afleidingsregel: waarop hij steunt en wat op hem steunt</caption>
            <thead>
              <tr>
                <th scope="col">Eis of afleidingsregel</th>
                <th scope="col">Steunt op</th>
                <th scope="col">Waarom</th>
                <th scope="col">Wat erop steunt</th>
                <th scope="col">Meldingen</th>
              </tr>
            </thead>
            <tbody>
              {#each afhankelijk.waarde.lijst as a (a.regel.id)}
                <tr>
                  <th scope="row">{a.regel.naam}<span class="bij">{ONDERDEEL[a.regel.soort]}</span></th>
                  <td>{a.steuntOp.waarde.length ? a.steuntOp.waarde.map((v) => v.naam).join(', ') : 'Niets'}</td>
                  <td>{a.steuntOp.waarom}</td>
                  <td>{a.steunenErop.length ? a.steunenErop.map((v) => v.naam).join(', ') : 'Niets'}</td>
                  <td>
                    {#if a.meldingen.length === 0}
                      Geen
                    {:else}
                      <ul class="kaal">
                        {#each a.meldingen as m (m.sleutel)}
                          <li><OordeelLabel oordeel={m.oordeel} /> {m.tekstBijVeld}</li>
                        {/each}
                      </ul>
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    {:else}
      <p>Laden…</p>
    {/if}
  </div>

  <div role="tabpanel" id="{id}-paneel-testuitkomsten" aria-labelledby="{id}-tab-testuitkomsten" tabindex="0" hidden={gekozen !== 'testuitkomsten'}>
    <p>
      <!-- aria-disabled, not disabled: a disabled button would lose the focus (PSA 8.9). -->
      <button type="button" onclick={draai} aria-disabled={draait}>Alle testgevallen draaien</button>
    </p>
    <p role="status" class="samenvatting">
      {#if melding}
        {melding}
      {:else if testen.waarde?.run}
        {testen.waarde.run.samenvatting}{testen.waarde.run.verouderd ? ' (uitkomst van vóór de laatste wijziging)' : ''}
      {:else if testen.waarde}
        De testgevallen zijn nog niet gedraaid.
      {/if}
    </p>
    {#if testen.fout}
      <p role="alert">{testen.fout}</p>
    {:else if testen.waarde}
      <!-- A scrollable table must be reachable by keyboard (WCAG 2.1.1). -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="breed" role="region" aria-label="Tabel testuitkomsten" tabindex="0">
        <table>
          <caption>Per eis en afleidingsregel de testgevallen met hun uitkomst</caption>
          <thead>
            <tr>
              <th scope="col">Eis of afleidingsregel</th>
              <th scope="col">Testgeval</th>
              <th scope="col">Verwachting</th>
              <th scope="col">Uitkomst</th>
              <th scope="col">Verschil</th>
            </tr>
          </thead>
          <tbody>
            {#each testen.waarde.groepen as g (g.onderwerp.id)}
              {#each g.testgevallen as r, i (r.testgeval.id)}
                {@const u = uitkomstVan(r.testgeval.id)}
                <tr class:nieuw={i === 0}>
                  {#if i === 0}
                    <th scope="rowgroup" rowspan={g.testgevallen.length}>{g.onderwerp.naam}<span class="bij">{ONDERDEEL[g.onderwerp.soort]}</span></th>
                  {/if}
                  <td>{r.testgeval.naam}</td>
                  <td>{VERWACHTING[r.verwachting]}</td>
                  <td class="uitkomst {r.uitkomst === 'Mislukt' ? 'mislukt' : ''}">
                    <span aria-hidden="true">{UITKOMST_ICOON[r.uitkomst]}</span>
                    {r.uitkomst}{r.verouderd ? ' (verouderd)' : ''}
                  </td>
                  <td>
                    {#if u?.fout}
                      {u.fout}
                    {:else if u && u.verschil.length}
                      <ul class="kaal">
                        {#each u.verschil as zin, j (j)}<li>{zin}</li>{/each}
                      </ul>
                    {/if}
                  </td>
                </tr>
              {:else}
                <tr class="nieuw">
                  <th scope="row">{g.onderwerp.naam}<span class="bij">{ONDERDEEL[g.onderwerp.soort]}</span></th>
                  <td colspan="4">Nog geen testgevallen</td>
                </tr>
              {/each}
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <p>Laden…</p>
    {/if}
  </div>
</section>

<style>
  .telling {
    display: flex;
    flex-wrap: wrap;
    gap: var(--app-ruimte-s) var(--app-ruimte-m);
  }
  .telling li {
    padding: var(--app-ruimte-xs) var(--app-ruimte-m);
    border: var(--app-rand) solid var(--app-lijn);
    border-radius: var(--app-hoek);
    background: var(--app-vlak);
    font-variant-numeric: tabular-nums;
  }
  .tabs {
    display: flex;
    flex-wrap: wrap;
    margin-top: var(--app-ruimte-l);
    border-bottom: var(--app-rand) solid var(--app-lijn);
  }
  .tabs [role='tab'] {
    margin-bottom: calc(-1 * var(--app-rand));
    border: 0;
    border-bottom: var(--app-rand-accent) solid transparent;
    border-radius: 0;
    background: transparent;
    color: var(--app-tekst-zacht);
    padding-inline: var(--app-ruimte-l);
  }
  .tabs [role='tab']:hover {
    color: var(--app-tekst);
    border-bottom-color: var(--app-lijn-sterk);
    background: transparent;
  }
  .tabs [role='tab'][aria-selected='true'] {
    border-bottom-color: var(--app-accent);
    color: var(--basis-color-accent-1-color-document);
  }
  [role='tabpanel'] {
    padding-top: var(--app-ruimte-l);
  }
  .bij {
    display: block;
    font-weight: normal;
    color: var(--app-tekst-zacht);
  }
  tr.nieuw > * {
    border-top: var(--app-rand-dik) solid var(--app-lijn-sterk);
  }
  .uitkomst {
    white-space: nowrap;
  }
  .mislukt {
    color: var(--app-blokkade);
    font-weight: 600;
  }
</style>
