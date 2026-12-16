<!--
  On the screen of an attribute that does not come in yet (no stream, no derivation rule): a
  requirement tests what comes in (PSA 4.2, 8.5), so the way to "Eis toevoegen" goes through a
  stream. The user puts the attribute in an existing stream here, or starts a new stream that
  already holds it and comes back afterwards, without a dead-end form (PSA 8.1, N3).
-->
<script lang="ts">
  import type { Id } from '../diensten';
  import { foutTekst, omgeving } from './context';
  import { veldId } from './formulier.svelte';
  import { KANAAL } from './labels';
  import { laadBij } from './laden.svelte';

  let { attribuut, opgenomen }: { attribuut: Id; opgenomen: () => void | Promise<void> } = $props();
  const o = omgeving();
  const d = o.diensten;
  const V = 'opnemen';

  const stromen = laadBij(
    (l) => d.opWijziging(l),
    () => d.lijstStromen(),
  );
  let gekozen = $state<Id | ''>('');
  let bezig = $state(false);
  // One stream: chosen beforehand, so one click is enough.
  $effect(() => {
    const lijst = stromen.waarde ?? [];
    const enige = lijst.length === 1 ? lijst[0] : undefined;
    if (!gekozen && enige) gekozen = enige.stroom.id;
  });

  async function opnemen(e: SubmitEvent) {
    e.preventDefault();
    if (bezig) return;
    if (!gekozen) {
      o.meld('Kies eerst een stroom.');
      document.getElementById(veldId(V, 'stroom'))?.focus();
      return;
    }
    bezig = true;
    try {
      const s = await d.leesStroom(gekozen);
      const invoer = $state.snapshot(s.invoer);
      if (!invoer.attributen.includes(attribuut)) invoer.attributen = [...invoer.attributen, attribuut];
      const r = await d.wijzigStroom(gekozen, invoer);
      o.meld(`${r.samenvatting.replace(/\.$/, '')}. Het attribuut komt nu binnen via ${s.invoer.naam || 'de stroom'}; je kunt een eis toevoegen.`);
      await opgenomen();
    } catch (fout) {
      o.meld(foutTekst(fout));
    } finally {
      bezig = false;
    }
  }

  function nieuweStroom() {
    o.gaNaar({ scherm: 'stromen', nieuw: { soort: 'stroom', vooraf: { attribuut, terug: attribuut } } });
  }
</script>

<div class="opnemen">
  <p id="{veldId(V, 'stroom')}-uitleg">
    Een eis toetst een waarde die binnenkomt. Dit attribuut zit nog in geen enkele stroom. Geef eerst aan waarlangs het binnenkomt; daarna kun je hier een eis toevoegen. Berekent de app de waarde zelf, voeg dan een afleidingsregel toe.
  </p>
  {#if stromen.waarde?.length}
    <form onsubmit={opnemen}>
      <div class="veld">
        <label for={veldId(V, 'stroom')}>Komt binnen via</label>
        <select id={veldId(V, 'stroom')} data-veld="stroom" bind:value={gekozen} aria-describedby="{veldId(V, 'stroom')}-uitleg">
          <option value="">Kies een stroom…</option>
          {#each stromen.waarde as s (s.stroom.id)}
            <option value={s.stroom.id}>{s.stroom.naam} ({KANAAL[s.type]})</option>
          {/each}
        </select>
      </div>
      <div class="knoppen">
        <button type="submit" class="hoofd" disabled={bezig}>Opnemen in stroom</button>
        <button type="button" onclick={nieuweStroom}>Nieuwe stroom</button>
      </div>
    </form>
  {:else if stromen.waarde}
    <div class="knoppen">
      <button type="button" class="hoofd" onclick={nieuweStroom}>Stroom toevoegen</button>
    </div>
  {/if}
</div>
