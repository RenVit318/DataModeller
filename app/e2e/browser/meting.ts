// Entry for the browser measurement of N4 (DM-017): the services and core, bundled by Vite
// as in the app, run the steps of tests/meting/n4-meting.ts in the page.
import { meetN4, samenvatting, type Stap } from '../../tests/meting/n4-meting';
import { N4, type Omvang } from '../../tests/meting/omvang';

declare global {
  interface Window {
    meetN4: (o: { omvang?: Omvang; herhaling?: number; volledig?: number }) => Promise<ReturnType<typeof samenvatting>>;
    stappenN4: Stap[];
  }
}

window.stappenN4 = [];
window.meetN4 = async (o) => samenvatting(await meetN4({ omvang: o.omvang ?? N4, herhaling: o.herhaling, volledig: o.volledig, klaar: (s) => window.stappenN4.push(s) }));
