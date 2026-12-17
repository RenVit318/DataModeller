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
  import { OORDEEL_ICOON, OORDELEN } from './labels';
  import { laadBij } from './laden.svelte';
  import Overzicht from './Overzicht.svelte';
  import StroomScherm from './StroomScherm.svelte';
  import TestgevalScherm from './TestgevalScherm.svelte';

  let { diensten, sluit, melding: eerste = '' }: { diensten: SchermDiensten; sluit: () => void; melding?: string } = $props();

  const NAVIGATIE: { scherm: Scherm; naam: string; onderdelen: Onderdeel[] }[] = [
    { scherm: 'overzicht', naam: 'Overzicht', onderdelen: [] },
    { scherm: 'afspraak', naam: 'Afspraak', onderdelen: ['afspraak'] },
    { scherm: 'stromen', naam: 'Stromen', onderdelen: ['stroom'] },
    { scherm: 'gegevens', naam: 'Gegevens', onderdelen: ['gegevensverzameling', 'attribuut'] },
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

  /** Do `verder` now, or first ask what to do with the unsaved input of the open form. */
  function verlaat(verder: () => void) {
    const b = bewakingen.find((x) => x.gewijzigd());
    if (!b) {
      vraag = null;
      verder();
      return;
    }
    vraag = { wat: b.wat(), bewaking: b, verder };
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

  // Drafts belong to the open specification: the one saved most recently (DM-064).
  // svelte-ignore state_referenced_locally
  const concepten = maakConcepten(diensten.recenteSpecificaties().then((r) => r[0]?.id ?? null, () => null));
  let openConcepten = $state<Concept[]>([]);
  const ververs = () => void concepten.alle().then((c) => (openConcepten = c));
  ververs();

  // svelte-ignore state_referenced_locally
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
      <strong>{kop.waarde?.naam || 'Naamloze specificatie'}</strong>
      <span class="versie">{kop.waarde?.versie ? `versie ${kop.waarde.versie}` : 'nog niet geëxporteerd'}</span>
    </div>
    <div class="acties">
      <button type="button" aria-disabled={testenBezig} onclick={testen}>Testen</button>
      <button type="button" onclick={() => gaNaar({ scherm: 'exporteren' })}>Exporteren</button>
      {#if kop.waarde}
        <button type="button" class="telling" onclick={() => gaNaar({ scherm: 'controle' })} aria-label="Meldingen: {OORDELEN.map((x) => `${kop.waarde?.meldingen[x]} ${x}`).join(', ')}. Naar het controle-overzicht">
          {#each OORDELEN as x (x)}
            <span><span aria-hidden="true">{OORDEEL_ICOON[x]}</span> {kop.waarde.meldingen[x]}</span>
          {/each}
        </button>
      {/if}
      <button type="button" onclick={() => verlaat(sluit)}>Specificatie sluiten</button>
      <button type="button" class="menuknop" aria-expanded={menuOpen} aria-controls="navigatie" onclick={() => (menuOpen = !menuOpen)}>Menu</button>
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
      {:else if plek.scherm === 'eisen'}
        {#key `${plek.id ?? ''}${plek.nieuw ? 'nieuw' : ''}`}<EisScherm {plek} />{/key}
      {:else if plek.scherm === 'afleidingsregels'}
        {#key `${plek.id ?? ''}${plek.nieuw ? 'nieuw' : ''}`}<AfleidingsregelScherm {plek} />{/key}
      {:else if plek.scherm === 'testgevallen'}
        {#key `${plek.soort ?? ''}${plek.id ?? ''}${plek.nieuw ? 'nieuw' : ''}`}<TestgevalScherm {plek} />{/key}
      {:else if plek.scherm === 'controle'}
        <Controle {diensten} gaNaar={o.gaNaarPlek} />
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
    padding: 0.3em;
  }
  .kopbalk {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.5em;
    padding: 0.5em 1em;
    border-bottom: 1px solid #999;
    background: #f7f7f7;
  }
  .versie {
    margin-left: 0.5em;
    color: #444;
  }
  .acties {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4em;
  }
  .telling span + span {
    margin-left: 0.6em;
  }
  .midden {
    display: flex;
    flex: 1;
  }
  nav {
    flex: 0 0 12em;
    padding: 1em;
    border-right: 1px solid #ccc;
  }
  nav li {
    margin: 0.2em 0;
  }
  nav a[aria-current='page'] {
    font-weight: 700;
  }
  .aantal {
    margin-left: 0.3em;
    font-size: 0.9em;
  }
  main {
    flex: 1;
    min-width: 0;
    padding: 1em 1.5em;
  }
  .meldingenregel {
    border-top: 1px solid #999;
    padding: 0 1em;
    background: #f7f7f7;
    min-height: 2.5em;
  }
  .menuknop {
    display: none;
  }
  .concepten {
    margin-bottom: 1em;
    padding: 0.3em 1em 0.5em;
    border-left: 0.4em solid #8a5a00;
    background: #fff8e6;
  }
  .concepten h2 {
    font-size: 1.15em;
    margin: 0.3em 0;
  }
  .vraag {
    margin-bottom: 1em;
    padding: 0.5em 1em 0.8em;
    border: 2px solid #8a5a00;
    border-left-width: 0.5em;
    background: #fff8e6;
  }
  .vraag h2 {
    margin: 0.2em 0;
    font-size: 1.15em;
  }
  /* On a narrow screen the navigation collapses to a menu button (PSA 8.2). */
  @media (max-width: 40em) {
    .midden {
      flex-direction: column;
    }
    .menuknop {
      display: inline-block;
    }
    nav {
      display: none;
      border-right: 0;
      border-bottom: 1px solid #ccc;
    }
    nav.open {
      display: block;
    }
  }
</style>
