<!--
  The workspace of an open specification (PSA 8.2): header with name, version, Testen,
  Exporteren and the messages per judgement; navigation in the order of the work; the work
  area; and the message bar at the bottom, read by screen readers without moving focus.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import type { Onderdeel, Telling } from '../diensten';
  import AfleidingsregelScherm from './AfleidingsregelScherm.svelte';
  import AfspraakScherm from './AfspraakScherm.svelte';
  import './basis.css';
  import { foutTekst, naarPlek, zetOmgeving, type Bewaking, type Navigatie, type Scherm, type SchermDiensten } from './context';
  import { maakConcepten, wanneer, type Concept } from './concepten';
  import Controle from './Controle.svelte';
  import EisScherm from './EisScherm.svelte';
  import ExportScherm from './ExportScherm.svelte';
  import GegevensScherm from './GegevensScherm.svelte';
  import KwaliteitScherm from './KwaliteitScherm.svelte';
  import { OORDEEL_ICOON, OORDELEN } from './labels';
  import { laadBij } from './laden.svelte';
  import Overzicht from './Overzicht.svelte';
  import StroomScherm from './StroomScherm.svelte';
  import TestgevalScherm from './TestgevalScherm.svelte';
  import { metTestRuns } from './testruns';

  let { diensten: bron, sluit, melding: eerste = '' }: { diensten: SchermDiensten; sluit: () => void; melding?: string } = $props();

  // Screens with test cases load again after a test run (DM-048).
  // svelte-ignore state_referenced_locally
  const { diensten, opTestRun } = metTestRuns(bron);

  const NAVIGATIE: { scherm: Scherm; naam: string; onderdelen: Onderdeel[] }[] = [
    { scherm: 'overzicht', naam: 'Overzicht', onderdelen: [] },
    { scherm: 'afspraak', naam: 'Afspraak', onderdelen: ['afspraak'] },
    { scherm: 'stromen', naam: 'Stromen', onderdelen: ['stroom'] },
    { scherm: 'gegevens', naam: 'Gegevens', onderdelen: ['gegevensverzameling', 'attribuut'] },
    { scherm: 'kwaliteit', naam: 'Kwaliteit', onderdelen: [] },
    { scherm: 'eisen', naam: 'Eisen', onderdelen: ['eis'] },
    { scherm: 'afleidingsregels', naam: 'Afleidingsregels', onderdelen: ['afleidingsregel'] },
    { scherm: 'testgevallen', naam: 'Testgevallen', onderdelen: ['testgeval', 'testgegevens'] },
    { scherm: 'controle', naam: 'Controle', onderdelen: [] },
    { scherm: 'exporteren', naam: 'Exporteren', onderdelen: ['export'] },
  ];

  let plek = $state<Navigatie>({ scherm: 'overzicht' });
  // svelte-ignore state_referenced_locally
  let melding = $state(eerste);
  let menuOpen = $state(false);
  let werkvlak = $state<HTMLElement>();

  // Open forms; leaving one with unsaved input asks the user first (DM-046).
  // Not reactive: only read when the user leaves a form.
  let bewakingen: Bewaking[] = [];
  /** The question shown while the user leaves a form with unsaved input. */
  let vraag = $state<{ wat: string; bewaking: Bewaking; verder: () => void } | null>(null);
  let vraagVlak = $state<HTMLElement>();
  let bewaarBezig = $state(false);

  /** One guard for several: saved one after the other, stopping at the first that fails. */
  const samenBewaakt = (lijst: Bewaking[]): Bewaking => ({
    wat: () => lijst.map((x) => x.wat()).join(' en '),
    gewijzigd: () => lijst.some((x) => x.gewijzigd()),
    bewaar: async () => {
      for (const x of lijst) if (x.gewijzigd() && !(await x.bewaar())) return false;
      return true;
    },
    weggooien: () => lijst.forEach((x) => x.weggooien()),
  });

  /** Do `verder` now, or first ask what to do with the unsaved input of the open form. */
  function verlaat(verder: () => void) {
    // Several guards can hold input at once (a form and a new party in it, DM-049): one
    // question for all of them, saving the ones marked `eerst` first.
    const open = bewakingen.filter((x) => x.gewijzigd()).sort((a, b) => Number(Boolean(b.eerst)) - Number(Boolean(a.eerst)));
    if (!open.length) {
      vraag = null;
      verder();
      return;
    }
    vraag = { wat: open.map((x) => x.wat()).join(' en '), bewaking: samenBewaakt(open), verder };
    menuOpen = false;
    void tick().then(() => vraagVlak?.querySelector<HTMLElement>('button')?.focus());
  }
  // A save that was still running when the user left: once it is done, go on without asking.
  $effect(() => {
    const v = vraag;
    if (v && !bewaarBezig && !v.bewaking.gewijzigd()) {
      vraag = null;
      v.verder();
    }
  });
  async function vraagOpslaan() {
    if (!vraag || bewaarBezig) return;
    const v = vraag;
    bewaarBezig = true;
    try {
      if (await v.bewaking.bewaar()) {
        vraag = null;
        v.verder();
      }
    } finally {
      bewaarBezig = false;
    }
  }
  function vraagNietOpslaan() {
    if (!vraag) return;
    const v = vraag;
    vraag = null;
    v.bewaking.weggooien();
    o.meld(`De wijzigingen in ${v.wat} zijn niet opgeslagen.`);
    v.verder();
  }
  function vraagTerug() {
    vraag = null;
    void tick().then(() => werkvlak?.querySelector<HTMLElement>('h2[tabindex="-1"]')?.focus());
  }

  // Drafts belong to the open specification (DM-064, DM-076).
  const concepten = maakConcepten(diensten.huidigeId().catch(() => null));
  let openConcepten = $state<Concept[]>([]);
  const ververs = () => void concepten.alle().then((c) => (openConcepten = c));
  ververs();

  const o = zetOmgeving({
    diensten,
    gaNaar,
    gaNaarPlek: (p) => gaNaar(naarPlek(p)),
    meld: (tekst) => {
      // Clear first, so the same text is announced again.
      melding = '';
      void tick().then(() => (melding = tekst));
    },
    concepten,
    opTestRun,
    bewaak: (b) => {
      bewakingen = [...bewakingen, b];
      return () => {
        bewakingen = bewakingen.filter((x) => x !== b);
      };
    },
  });

  function gaNaar(n: Navigatie) {
    verlaat(() => void toon(n));
  }

  async function toon(n: Navigatie) {
    plek = n;
    if (n.scherm === 'overzicht') ververs();
    menuOpen = false;
    await tick();
    // Focus the field a message points to once the form has loaded, else the heading.
    for (let i = 0; i < 40 && n.veld; i++) {
      const veld = werkvlak?.querySelector<HTMLElement>(`[data-veld="${CSS.escape(n.veld)}"]`);
      if (veld) {
        veld.focus();
        return;
      }
      await new Promise((r) => setTimeout(r, 50));
    }
    werkvlak?.querySelector<HTMLElement>('h2[tabindex="-1"]')?.focus();
  }

  const kop = laadBij(
    (l) => diensten.opWijziging(l),
    () => diensten.kop(),
  );
  const hoofdletter = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const tel = (t: Record<Onderdeel, Telling>, delen: Onderdeel[], oordeel: keyof Telling) => delen.reduce((n, d) => n + t[d][oordeel], 0);

  let testenBezig = $state(false);
  async function testen() {
    if (testenBezig) return;
    testenBezig = true;
    o.meld('De testgevallen draaien…');
    try {
      o.meld((await diensten.draaiTestgevallen({})).samenvatting);
    } catch (e) {
      o.meld(foutTekst(e));
    } finally {
      testenBezig = false;
    }
  }
</script>

<div class="dm-scherm werkruimte">
  <a class="naar-inhoud" href="#werkvlak">Naar de inhoud</a>
  <header class="kopbalk">
    <div class="titel">
      <span class="merk" aria-hidden="true">DataModeller</span>
      <strong>{kop.waarde?.naam || 'Naamloze specificatie'}</strong>
      <span class="versie">{kop.waarde?.versie ? `versie ${kop.waarde.versie}` : 'nog niet geëxporteerd'}</span>
    </div>
    <div class="acties">
      <button type="button" class="hoofd" aria-disabled={testenBezig} onclick={testen}>Testen</button>
      <button type="button" onclick={() => gaNaar({ scherm: 'exporteren' })}>Exporteren</button>
      {#if kop.waarde}
        <button type="button" class="stil telling" onclick={() => gaNaar({ scherm: 'controle' })} aria-label="Meldingen: {OORDELEN.map((x) => `${kop.waarde?.meldingen[x]} ${x}`).join(', ')}. Naar het controle-overzicht">
          {#each OORDELEN as x (x)}
            <span><span aria-hidden="true">{OORDEEL_ICOON[x]}</span> {kop.waarde.meldingen[x]}</span>
          {/each}
        </button>
      {/if}
      <button type="button" class="stil" onclick={() => verlaat(sluit)}>Specificatie sluiten</button>
      <button type="button" class="stil menuknop" aria-expanded={menuOpen} aria-controls="navigatie" onclick={() => (menuOpen = !menuOpen)}>Menu</button>
    </div>
  </header>

  <div class="midden">
    <nav id="navigatie" class:open={menuOpen} aria-label="Onderdelen">
      <ul class="kaal">
        {#each NAVIGATIE as n (n.scherm)}
          {@const b = kop.waarde ? tel(kop.waarde.perOnderdeel, n.onderdelen, 'Blokkade') : 0}
          {@const w = kop.waarde ? tel(kop.waarde.perOnderdeel, n.onderdelen, 'Waarschuwing') : 0}
          <li>
            <a
              href="#{n.scherm}"
              aria-current={plek.scherm === n.scherm ? 'page' : undefined}
              onclick={(e) => {
                e.preventDefault();
                void gaNaar({ scherm: n.scherm });
              }}
            >
              {n.naam}
              {#if b || w}
                <span class="aantal">
                  {#if b}<span aria-hidden="true">{OORDEEL_ICOON.Blokkade}</span>{b}<span class="sr"> blokkade{b === 1 ? '' : 's'}</span>{/if}
                  {#if w}<span aria-hidden="true">{OORDEEL_ICOON.Waarschuwing}</span>{w}<span class="sr"> waarschuwing{w === 1 ? '' : 'en'}</span>{/if}
                </span>
              {/if}
            </a>
          </li>
        {/each}
      </ul>
    </nav>

    <main id="werkvlak" bind:this={werkvlak} tabindex="-1">
      {#if vraag}
        <div
          class="vraag"
          role="alertdialog"
          aria-labelledby="vraag-kop"
          aria-describedby="vraag-tekst"
          bind:this={vraagVlak}
          tabindex="-1"
          onkeydown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              vraagTerug();
            }
          }}
        >
          <h2 id="vraag-kop">Wijzigingen nog niet opgeslagen</h2>
          <p id="vraag-tekst">Je hebt {vraag.wat} gewijzigd maar nog niet opgeslagen. Wat wil je met de wijzigingen doen?</p>
          <div class="knoppen">
            <button type="button" class="hoofd" aria-disabled={bewaarBezig} onclick={vraagOpslaan}>Opslaan en verder</button>
            <button type="button" onclick={vraagNietOpslaan}>Niet opslaan</button>
            <button type="button" onclick={vraagTerug}>Terug naar het formulier</button>
          </div>
        </div>
      {/if}
      {#if plek.scherm === 'overzicht'}
        {#if openConcepten.length}
          <section class="concepten" aria-labelledby="concepten-kop">
            <h2 id="concepten-kop">Niet opgeslagen</h2>
            <p>Deze formulieren heb je gewijzigd maar niet opgeslagen. Open er een om de wijzigingen te herstellen of weg te gooien.</p>
            <ul>
              {#each openConcepten as c (c.sleutel)}
                <li><a href="#{c.plek.scherm}" onclick={(e) => { e.preventDefault(); gaNaar(c.plek); }}>{hoofdletter(c.wat)}</a> <span class="uitleg-inline">({wanneer(c.tijd)})</span></li>
              {/each}
            </ul>
          </section>
        {/if}
        <Overzicht />
      {:else if plek.scherm === 'afspraak'}
        <AfspraakScherm />
      {:else if plek.scherm === 'stromen'}
        {#key `${plek.id ?? ''}${plek.nieuw ? 'nieuw' : ''}`}<StroomScherm {plek} />{/key}
      {:else if plek.scherm === 'gegevens'}
        {#key `${plek.soort ?? ''}${plek.id ?? ''}${plek.nieuw?.soort ?? ''}`}<GegevensScherm {plek} />{/key}
      {:else if plek.scherm === 'kwaliteit'}
        {#key `${plek.nora?.dimensie ?? ''}${plek.nora?.kwaliteitsattribuut ?? ''}`}<KwaliteitScherm {plek} />{/key}
      {:else if plek.scherm === 'eisen'}
        {#key `${plek.id ?? ''}${plek.nieuw ? 'nieuw' : ''}`}<EisScherm {plek} />{/key}
      {:else if plek.scherm === 'afleidingsregels'}
        {#key `${plek.id ?? ''}${plek.nieuw ? 'nieuw' : ''}`}<AfleidingsregelScherm {plek} />{/key}
      {:else if plek.scherm === 'testgevallen'}
        {#key `${plek.soort ?? ''}${plek.id ?? ''}${plek.nieuw ? 'nieuw' : ''}`}<TestgevalScherm {plek} />{/key}
      {:else if plek.scherm === 'controle'}
        <Controle {diensten} {opTestRun} gaNaar={o.gaNaarPlek} />
      {:else}
        <ExportScherm />
      {/if}
    </main>
  </div>

  <footer class="meldingenregel">
    <p role="status">{melding}</p>
  </footer>
</div>

<style>
  .werkruimte {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
  }
  .naar-inhoud {
    position: absolute;
    left: -9999px;
  }
  .naar-inhoud:focus {
    position: static;
    padding: var(--app-ruimte-s);
  }
  .kopbalk {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--app-ruimte-s) var(--app-ruimte-l);
    padding: var(--app-ruimte-m) var(--app-ruimte-xl);
    border-bottom: var(--app-rand) solid var(--app-lijn);
    background: var(--app-vlak-zacht);
  }
  .titel {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 var(--app-ruimte-m);
  }
  .titel strong {
    font-size: var(--basis-text-font-size-lg);
  }
  .merk {
    color: var(--app-accent-tekst);
    font-weight: var(--basis-text-font-weight-bold);
    font-size: var(--basis-text-font-size-sm);
    letter-spacing: 0.02em;
    padding-right: var(--app-ruimte-m);
    border-right: var(--app-rand) solid var(--app-lijn);
  }
  .versie {
    color: var(--app-tekst-zacht);
    font-size: var(--basis-text-font-size-sm);
  }
  .acties {
    display: flex;
    flex-wrap: wrap;
    gap: var(--app-ruimte-s);
  }
  .telling {
    font-variant-numeric: tabular-nums;
  }
  .telling > span + span {
    margin-left: var(--app-ruimte-m);
  }
  .midden {
    display: flex;
    flex: 1;
  }
  nav {
    flex: 0 0 14rem;
    box-sizing: border-box;
    padding: var(--app-ruimte-l) var(--app-ruimte-s);
    border-right: var(--app-rand) solid var(--app-lijn);
    background: var(--app-vlak-zacht);
  }
  nav li {
    margin: 0 0 2px;
  }
  nav a {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--app-ruimte-s);
    min-height: var(--app-bedieningshoogte);
    padding: 0 var(--app-ruimte-m);
    border-left: var(--app-rand-accent) solid transparent;
    border-radius: 0 var(--app-hoek) var(--app-hoek) 0;
    color: var(--app-tekst);
    text-decoration: none;
  }
  nav a:hover {
    background: var(--app-band);
    color: var(--app-tekst);
  }
  nav a[aria-current='page'] {
    border-left-color: var(--app-accent);
    background: var(--app-vlak);
    box-shadow: 0 0 0 var(--app-rand) var(--app-lijn);
    color: var(--basis-color-accent-1-color-document);
    font-weight: var(--basis-text-font-weight-bold);
  }
  .aantal {
    font-size: var(--basis-text-font-size-sm);
    white-space: nowrap;
  }
  main {
    flex: 1;
    min-width: 0;
    padding: var(--app-ruimte-xl) var(--app-ruimte-xxl) var(--app-ruimte-xxl);
    background: var(--app-vlak);
  }
  main > :global(*) {
    max-width: 72rem;
  }
  .meldingenregel {
    position: sticky;
    bottom: 0;
    border-top: var(--app-rand) solid var(--app-lijn);
    padding: 0 var(--app-ruimte-xl);
    background: var(--app-vlak-zacht);
    min-height: 2.5em;
    color: var(--app-tekst-zacht);
  }
  .meldingenregel p {
    margin: var(--app-ruimte-s) 0;
  }
  .menuknop {
    display: none;
  }
  .concepten {
    margin-bottom: var(--app-ruimte-l);
    padding: var(--app-ruimte-xs) var(--app-ruimte-l) var(--app-ruimte-s);
    border-left: var(--app-rand-accent) solid var(--app-waarschuwing-lijn);
    border-radius: 0 var(--app-hoek) var(--app-hoek) 0;
    background: var(--app-waarschuwing-vlak);
  }
  .concepten h2 {
    font-size: var(--basis-text-font-size-lg);
    margin: var(--app-ruimte-xs) 0;
  }
  .vraag {
    margin-bottom: var(--app-ruimte-l);
    padding: var(--app-ruimte-s) var(--app-ruimte-l) var(--app-ruimte-m);
    border: var(--app-rand-dik) solid var(--app-waarschuwing-lijn);
    border-left-width: var(--app-rand-accent);
    border-radius: var(--app-hoek);
    background: var(--app-waarschuwing-vlak);
  }
  .vraag h2 {
    margin: var(--app-ruimte-xs) 0;
    font-size: var(--basis-text-font-size-lg);
  }
  /* A tablet held upright: the navigation becomes a row of tabs above the work, so the
     forms get the full width (ADR 0014). */
  @media (max-width: 62em) and (min-width: 40.01em) {
    .midden {
      flex-direction: column;
    }
    nav {
      flex: none;
      padding: 0 var(--app-ruimte-l);
      border-right: 0;
      border-bottom: var(--app-rand) solid var(--app-lijn);
      overflow-x: auto;
    }
    nav ul {
      display: flex;
    }
    nav li {
      flex: none;
      margin: 0;
    }
    nav a {
      min-height: 3.25rem;
      padding: 0 var(--app-ruimte-m);
      border-left: 0;
      border-bottom: var(--app-rand-accent) solid transparent;
      border-radius: 0;
    }
    nav a[aria-current='page'] {
      border-bottom-color: var(--app-accent);
      box-shadow: none;
    }
    main {
      padding: var(--app-ruimte-xl);
    }
  }
  /* On a narrow screen the navigation collapses to a menu button (PSA 8.2). */
  @media (max-width: 40em) {
    .kopbalk {
      position: static;
      padding: var(--app-ruimte-s) var(--app-ruimte-l);
    }
    .midden {
      flex-direction: column;
    }
    .menuknop {
      display: inline-block;
    }
    .merk {
      display: none;
    }
    nav {
      display: none;
      border-right: 0;
      border-bottom: var(--app-rand) solid var(--app-lijn);
    }
    nav.open {
      display: block;
    }
    main {
      padding: var(--app-ruimte-l);
    }
  }
</style>
