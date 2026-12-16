// Entry for the browser test of the export screen (DM-056): the workspace with the real
// services on a package that the test passes in. The test opens the screen as a user would.
import { mount } from "svelte";
import { maakDiensten, type Bestanden } from "../../src/lib/diensten";
import Werkruimte from "../../src/lib/schermen/Werkruimte.svelte";

declare global {
  interface Window {
    toonWerkruimte: (
      pakket: Bestanden,
      werkbestand: string | undefined,
    ) => Promise<void>;
    /** Names and contents of the files in the OPFS stand-in for the chosen folder. */
    opfsBestanden: () => Promise<Record<string, string>>;
  }
}

window.toonWerkruimte = async (pakket, werkbestand) => {
  const diensten = maakDiensten();
  await diensten.openPakket(pakket, werkbestand);
  document.body.innerHTML = '<div id="dm056"></div>';
  mount(Werkruimte, {
    target: document.getElementById("dm056") as HTMLElement,
    props: { diensten, sluit: () => undefined },
  });
};

window.opfsBestanden = async () => {
  const uit: Record<string, string> = {};
  async function loop(map: FileSystemDirectoryHandle, pad: string) {
    for await (const [naam, h] of (
      map as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }
    ).entries()) {
      if (h.kind === "directory")
        await loop(h as FileSystemDirectoryHandle, `${pad}${naam}/`);
      else
        uit[`${pad}${naam}`] = await (
          await (h as FileSystemFileHandle).getFile()
        ).text();
    }
  }
  await loop(await navigator.storage.getDirectory(), "");
  return uit;
};
