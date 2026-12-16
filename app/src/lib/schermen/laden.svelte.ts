// Loads what a screen shows and loads it again after every change (API 1 point 8).
import { isDienstFout, type Diensten } from '../diensten';

export interface Geladen<T> {
  readonly waarde: T | null;
  readonly fout: string | null;
  readonly bezig: boolean;
  opnieuw(): Promise<void>;
}

/** Call from a component's script: the subscription ends with the component. */
export function laadBij<T>(opWijziging: Diensten['opWijziging'], laad: () => Promise<T>): Geladen<T> {
  let waarde = $state<T | null>(null);
  let fout = $state<string | null>(null);
  let bezig = $state(true);
  let teller = 0;

  async function opnieuw(): Promise<void> {
    const nr = ++teller;
    bezig = true;
    try {
      const w = await laad();
      if (nr !== teller) return;
      waarde = w;
      fout = null;
    } catch (e) {
      if (nr !== teller) return;
      if (isDienstFout(e) && e.code === 'vervangen') return;
      waarde = null;
      fout = isDienstFout(e) || e instanceof Error ? e.message : String(e);
    } finally {
      if (nr === teller) bezig = false;
    }
  }

  $effect(() => {
    void opnieuw();
    return opWijziging(() => void opnieuw());
  });

  return {
    get waarde() {
      return waarde;
    },
    get fout() {
      return fout;
    },
    get bezig() {
      return bezig;
    },
    opnieuw,
  };
}
