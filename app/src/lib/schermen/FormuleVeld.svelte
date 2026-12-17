<!--
  A formula or condition in calculator notation (PSA 8.5, Vocabulaire 4.1). While typing, the
  app completes variable names and reports unknown names, syntax errors and unit differences
  (F15). The completion follows the WAI-ARIA combobox pattern; errors are linked to the field.
-->
<script lang="ts">
  import type { Aanvulling, FormuleContext, FormuleSoort, Melding } from '../diensten';
  import { omgeving } from './context';
  import { bekijkBij, beschrevenDoor, veldId } from './formulier.svelte';
  import OordeelLabel from './OordeelLabel.svelte';
  import VeldMeldingen from './VeldMeldingen.svelte';

  let {
    label,
    waarde = $bindable(),
    soort,
    context,
    vorm,
    veld,
    meldingen = [],
    uitleg = '',
  }: {
    label: string;
    waarde: string;
    soort: FormuleSoort;
    context: FormuleContext;
    vorm: string;
    veld: string;
    meldingen?: Melding[];
    uitleg?: string;
  } = $props();

  const o = omgeving();
  const id = $derived(veldId(vorm, veld));
  const analyse = bekijkBij(
    () => ({ waarde, soort, context }),
    (v) => o.diensten.analyseerFormule(v.waarde, v.soort, v.context),
  );

  let aanvullingen = $state<Aanvulling[]>([]);
  let actief = $state(-1);
  let invoerveld = $state<HTMLInputElement>();
  let teller = 0;

  async function zoekAanvulling() {
    const el = invoerveld;
    if (!el) return;
    const nr = ++teller;
    const cursor = el.selectionStart ?? waarde.length;
    const lijst = await o.diensten.vulAan(waarde, cursor, $state.snapshot(context));
    if (nr !== teller) return;
    aanvullingen = lijst;
    actief = -1;
  }
  function kies(a: Aanvulling) {
    waarde = waarde.slice(0, a.vanaf) + a.invoegen + waarde.slice(a.tot);
    aanvullingen = [];
    actief = -1;
    const plek = a.vanaf + a.invoegen.length;
    queueMicrotask(() => invoerveld?.setSelectionRange(plek, plek));
  }
  function toets(e: KeyboardEvent) {
    if (!aanvullingen.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      actief = (actief + 1) % aanvullingen.length;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      actief = (actief - 1 + aanvullingen.length) % aanvullingen.length;
    } else if ((e.key === 'Enter' || e.key === 'Tab') && actief >= 0) {
      const a = aanvullingen[actief];
      if (a) {
        e.preventDefault();
        kies(a);
      }
    } else if (e.key === 'Escape') {
      aanvullingen = [];
      actief = -1;
    }
  }
  // DM-050: an empty field has no live errors (its message shows once touched, from the form),
  // and a message that says the same as a live error shows once.
  const fouten = $derived(waarde.trim() ? (analyse.waarde?.fouten ?? []) : []);
  const gelijk = (a: string) => a.trim().replace(/\.$/, '').toLocaleLowerCase('nl');
  const overige = $derived(meldingen.filter((m) => m.plek.veld !== veld || !fouten.some((f) => gelijk(f.tekst) === gelijk(m.tekstBijVeld))));
  /** "(bij “x”)" only when the text does not already name that part of the formula. */
  const plek = (f: { tekst: string; begin: number; eind: number }) => {
    const deel = waarde.slice(f.begin, f.eind);
    return f.eind > f.begin && !f.tekst.includes(deel) ? ` (bij “${deel}”)` : '';
  };
  const door = $derived(
    [beschrevenDoor(overige, vorm, veld, uitleg ? `${id}-uitleg` : undefined), fouten.length ? `${id}-fouten` : ''].filter(Boolean).join(' ') || undefined,
  );
</script>

<div class="veld formule">
  <label for={id}>{label}</label>
  {#if uitleg}<span class="uitleg" id="{id}-uitleg">{uitleg}</span>{/if}
  <input
    {id}
    bind:this={invoerveld}
    data-veld={veld}
    type="text"
    spellcheck="false"
    autocomplete="off"
    role="combobox"
    aria-autocomplete="list"
    aria-expanded={aanvullingen.length > 0}
    aria-controls="{id}-aanvullingen"
    aria-activedescendant={actief >= 0 ? `${id}-aanvulling-${actief}` : undefined}
    aria-invalid={fouten.some((f) => f.oordeel === 'Blokkade')}
    aria-describedby={door}
    bind:value={waarde}
    oninput={zoekAanvulling}
    onkeydown={toets}
    onblur={() => setTimeout(() => (aanvullingen = []), 150)}
  />
  <ul id="{id}-aanvullingen" role="listbox" aria-label="Aanvullingen" class="aanvullingen" hidden={!aanvullingen.length}>
    {#each aanvullingen as a, i (a.invoegen)}
      <li
        id="{id}-aanvulling-{i}"
        role="option"
        aria-selected={i === actief}
        tabindex="-1"
        onmousedown={(e) => {
          e.preventDefault();
          kies(a);
        }}
        onkeydown={() => {}}
      >
        <code>{a.invoegen}</code> {a.naam}{#if a.uitleg}: <span class="uitleg-inline">{a.uitleg}</span>{/if}
      </li>
    {/each}
  </ul>
  {#if fouten.length}
    <ul class="kaal fouten" id="{id}-fouten">
      {#each fouten as f, i (i)}
        <li><OordeelLabel oordeel={f.oordeel} />: {f.tekst}{plek(f)}</li>
      {/each}
    </ul>
  {/if}
  <VeldMeldingen meldingen={overige} {vorm} {veld} />
  {#if analyse.waarde?.zin}<p class="formulezin">{analyse.waarde.zin}</p>{/if}
  {#if analyse.waarde?.alleenSparql}
    <details>
      <summary>Alleen als SPARQL beschikbaar</summary>
      <p>Dit pakket kwam zonder werkbestand. De formule is alleen als SPARQL te lezen; laat het veld leeg om die te houden.</p>
      <pre>{analyse.waarde.alleenSparql}</pre>
    </details>
  {/if}
</div>

<style>
  .formule input {
    font-family: ui-monospace, monospace;
  }
  .aanvullingen {
    list-style: none;
    margin: 0;
    padding: 0;
    border: var(--app-rand) solid var(--app-tekst-zacht);
    max-width: 40em;
    background: var(--app-vlak);
  }
  .aanvullingen li {
    padding: var(--app-ruimte-xs) var(--app-ruimte-s);
    cursor: pointer;
  }
  .aanvullingen li[aria-selected='true'] {
    background: var(--app-accent);
    color: var(--app-vlak);
  }
  .aanvullingen li[aria-selected='true'] .uitleg-inline {
    color: var(--app-vlak);
  }
  .uitleg-inline {
    color: var(--app-tekst-zacht);
  }
  .fouten {
    margin-top: var(--app-ruimte-xs);
  }
  .formulezin {
    margin: var(--app-ruimte-xs) 0 0;
    font-style: italic;
  }
  pre {
    white-space: pre-wrap;
  }
</style>
