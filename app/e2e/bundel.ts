// Bundles a browser entry with the app's Vite configuration, so a test can serve it from
// the app's own origin (no external requests, PSA N1).
import { fileURLToPath } from 'node:url';
import { build, type Rolldown } from 'vite';

export async function bundel(entry: URL): Promise<string> {
  const uit = await build({
    configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)),
    logLevel: 'warn',
    build: {
      write: false,
      sourcemap: false,
      lib: { entry: fileURLToPath(entry), formats: ['es'], fileName: 'bundel' },
    },
  });
  const outputs = (Array.isArray(uit) ? uit : [uit]) as Rolldown.RolldownOutput[];
  const chunks = outputs.flatMap((o) => o.output).filter((c) => c.type === 'chunk');
  if (chunks.length !== 1 || !chunks[0]) throw new Error(`Verwacht één bundel, kreeg ${chunks.length}`);
  const css = outputs.flatMap((o) => o.output).filter((c) => c.type === 'asset' && c.fileName.endsWith('.css'));
  const stijl = css.map((c) => (c.type === 'asset' ? String(c.source) : '')).join('\n');
  return stijl ? `${chunks[0].code}\n{ const s = document.createElement('style'); s.textContent = ${JSON.stringify(stijl)}; document.head.append(s); }\n` : chunks[0].code;
}
