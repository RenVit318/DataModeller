// DM-048: after a test run every screen with test cases shows the new outcome. A run is not
// a change of the specification, so the services do not report it through `opWijziging`;
// the workspace wraps the services and tells the screens itself.
import type { SchermDiensten } from './context';

export interface MetTestRuns {
  diensten: SchermDiensten;
  /** Calls `luisteraar` after every test run, also the one an export does. Returns the unsubscribe. */
  opTestRun(luisteraar: () => void): () => void;
}

export function metTestRuns(bron: SchermDiensten): MetTestRuns {
  const luisteraars = new Set<() => void>();
  const na = async <R>(p: Promise<R>): Promise<R> => {
    try {
      return await p;
    } finally {
      for (const l of [...luisteraars]) l();
    }
  };
  const diensten: SchermDiensten = {
    ...bron,
    draaiTestgevallen: (keuze) => na(bron.draaiTestgevallen(keuze)),
    exporteer: (versie) => na(bron.exporteer(versie)),
  };
  return {
    diensten,
    opTestRun(luisteraar) {
      luisteraars.add(luisteraar);
      return () => {
        luisteraars.delete(luisteraar);
      };
    },
  };
}
