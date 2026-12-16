import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { leesMap } from "../tests/bestanden";
import { bundel } from "./bundel";

// DM-056 (Klaar als): the export screen shows what stops the export with a way to fix it,
// takes the version with the explanation of PSA 5.4, lists the files of PSA 5.1, runs all
// test cases and saves the export in a folder. Runs in Chromium with the real services on
// the example Diertransport. OPFS stands in for the folder the user would pick.
const alles = leesMap(
  fileURLToPath(new URL("../../voorbeelden/diertransport/", import.meta.url)),
);
const pakket = Object.fromEntries(
  Object.entries(alles).filter(([p]) => !p.startsWith("app/")),
);
const werkbestand = alles["app/werkbestand.ttl"];
const SCHERMAFDRUKKEN = process.env.DM_SCHERMAFDRUKKEN;

test.use({ deviceScaleFactor: SCHERMAFDRUKKEN ? 2 : 1 });

let code = "";
test.beforeAll(async () => {
  code = await bundel(new URL("browser/export.ts", import.meta.url));
});

async function toon(
  page: Page,
  baseURL: string | undefined,
  p: Record<string, string>,
  w = werkbestand,
) {
  const basis = baseURL ?? "";
  const extern: string[] = [];
  const fouten: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith(basis) && !r.url().startsWith("blob:"))
      extern.push(r.url());
  });
  page.on("pageerror", (e) => fouten.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") fouten.push(m.text());
  });
  await page.route(`${basis}/__dm056/export.js`, (route) =>
    route.fulfill({ contentType: "text/javascript", body: code }),
  );
  await page.goto("/");
  // The folder the user would choose: the origin's private file system.
  await page.evaluate(() => {
    (
      window as unknown as {
        showDirectoryPicker: () => Promise<FileSystemDirectoryHandle>;
      }
    ).showDirectoryPicker = () => navigator.storage.getDirectory();
  });
  await page.addScriptTag({ url: "/__dm056/export.js", type: "module" });
  await page.waitForFunction(() => typeof window.toonWerkruimte === "function");
  await page.evaluate(([pk, wb]) => window.toonWerkruimte(pk, wb), [
    p,
    w,
  ] as const);
  await page
    .getByRole("navigation", { name: "Onderdelen" })
    .getByRole("link", { name: /^Exporteren/ })
    .click();
  await expect(
    page.getByRole("heading", { name: "Exporteren", level: 2 }),
  ).toBeFocused();
  return { extern, fouten };
}

test("het voorbeeld: niets houdt tegen, versie kiezen, exporteren en bewaren in een map", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(180_000);
  const { extern, fouten } = await toon(page, baseURL, pakket);
  await expect(page.getByText("Niets houdt de export tegen.")).toBeVisible();
  await expect(
    page.getByText("De vorige export was versie 2.1.0."),
  ).toBeVisible();
  await page.getByText("Toon de bestanden en wat erin staat").click();
  const bestanden = page.getByRole("table", {
    name: "Bestanden van de export",
  });
  await expect(bestanden.getByRole("row").nth(1)).toContainText("pakket.ttl");
  await expect(bestanden.getByRole("row").last()).toContainText(
    "app/werkbestand.ttl",
  );

  // A version without three parts is refused at the field, and the field gets the focus.
  const veld = page.getByLabel("Versienummer van deze export");
  await veld.fill("2.2");
  await page.getByRole("button", { name: "Testen en exporteren" }).click();
  await expect(veld).toBeFocused();
  await expect(veld).toHaveAttribute("aria-invalid", "true");
  await expect(
    page.getByText("Vul een versienummer in met drie delen, zoals 1.0.0."),
  ).toBeVisible();

  // The suggestions follow PSA 5.4 from the previous version.
  const voorstellen = page.getByRole("group", {
    name: "Voorstellen voor het versienummer",
  });
  await expect(voorstellen.getByRole("button")).toHaveText([
    /3\.0\.0/,
    /2\.2\.0/,
    /2\.1\.1/,
  ]);
  await voorstellen.getByRole("button", { name: /2\.2\.0/ }).click();
  await expect(veld).toHaveValue("2.2.0");
  if (SCHERMAFDRUKKEN)
    await page
      .locator("#werkvlak")
      .screenshot({ path: `${SCHERMAFDRUKKEN}/export-klaar.png` });

  await page.getByRole("button", { name: "Testen en exporteren" }).click();
  const resultaat = page.getByRole("heading", { name: /Export gelukt/ });
  await expect(resultaat).toBeVisible({ timeout: 60_000 });
  await expect(
    page
      .getByText("Versie 2.2.0 geëxporteerd; 9 van 9 testgevallen geslaagd.")
      .first(),
  ).toBeVisible();
  // The header shows the new version.
  await expect(page.getByText("versie 2.2.0", { exact: true })).toBeVisible();
  await expect(
    page.getByText("De vorige export was versie 2.2.0."),
  ).toBeVisible();

  await page.getByRole("button", { name: "Bewaren in een map…" }).click();
  await expect(
    page.getByText("Versie 2.2.0 is bewaard in de gekozen map.").first(),
  ).toBeVisible();
  const opgeslagen = await page.evaluate(() => window.opfsBestanden());
  const paden = Object.keys(opgeslagen).sort();
  const map =
    paden
      .find((p) => p.endsWith("-2.2.0/pakket.ttl"))
      ?.replace("/pakket.ttl", "") ?? "";
  expect(map, paden.join(", ")).not.toBe("");
  expect(paden).toContain(`${map}/pakket.ttl`);
  expect(paden).toContain(`${map}/app/werkbestand.ttl`);
  expect(paden).toContain(`${map}/tests/manifest.ttl`);
  expect(opgeslagen[`${map}/pakket.ttl`]).toContain('"2.2.0"');
  if (SCHERMAFDRUKKEN)
    await page
      .locator("#werkvlak")
      .screenshot({ path: `${SCHERMAFDRUKKEN}/export-gelukt.png` });

  expect(extern).toEqual([]);
  expect(fouten).toEqual([]);
});

test("een blokkade in de specificatie: Ga naar brengt de gebruiker naar de eis", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(180_000);
  const fout = {
    ...pakket,
    "shapes.ttl": (pakket["shapes.ttl"] ?? "").replace(
      "sh:path ex:aantal_dieren ;\n    sh:minInclusive 1",
      "sh:path ex:gemiddeld_gewicht_per_dier ;\n    sh:minInclusive 1",
    ),
  };
  expect(fout["shapes.ttl"]).not.toBe(pakket["shapes.ttl"]);
  const { extern, fouten } = await toon(page, baseURL, fout);
  await expect(
    page.getByText("1 punt houdt de export tegen. Los dit eerst op."),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Kwaliteitseis", level: 4 }),
  ).toBeVisible();
  if (SCHERMAFDRUKKEN)
    await page
      .locator("#werkvlak")
      .screenshot({ path: `${SCHERMAFDRUKKEN}/export-blokkade.png` });
  await page
    .getByRole("button", { name: /: Aantal dieren binnen bereik$/ })
    .first()
    .click();
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: /Aantal dieren binnen bereik/,
    }),
  ).toBeVisible();
  expect(extern).toEqual([]);
  expect(fouten).toEqual([]);
});

test("een testgeval dat mislukt houdt de export tegen, met Testgeval bekijken", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(180_000);
  const streng = {
    ...pakket,
    "shapes.ttl": (pakket["shapes.ttl"] ?? "").replace(
      "sh:maxInclusive 500",
      "sh:maxInclusive 20",
    ),
  };
  const { extern, fouten } = await toon(page, baseURL, streng);
  await expect(page.getByText("Niets houdt de export tegen.")).toBeVisible();
  await page
    .getByRole("group", { name: "Voorstellen voor het versienummer" })
    .getByRole("button", { name: /3\.0\.0/ })
    .click();
  await page.getByRole("button", { name: "Testen en exporteren" }).click();
  await expect(
    page.getByRole("heading", { name: /Export niet gelukt/ }),
  ).toBeVisible({ timeout: 60_000 });
  await expect(
    page.getByText("2 blokkades houden de export tegen.").first(),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Testgevallen bij de laatste poging" }),
  ).toBeVisible();
  const bekijk = page.getByRole("button", { name: /^Testgeval bekijken: / });
  await expect(bekijk).toHaveCount(2);
  // The version did not change.
  await expect(page.getByText("versie 2.1.0", { exact: true })).toBeVisible();
  if (SCHERMAFDRUKKEN)
    await page
      .locator("#werkvlak")
      .screenshot({ path: `${SCHERMAFDRUKKEN}/export-testgeval-mislukt.png` });
  const naam = (
    (await bekijk.first().getAttribute("aria-label")) ?? ""
  ).replace("Testgeval bekijken: ", "");
  await bekijk.first().click();
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: new RegExp(naam.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    }),
  ).toBeVisible();
  expect(extern).toEqual([]);
  expect(fouten).toEqual([]);
});
