import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import seed from "../helpers/browserHomes/fact-labels";
import { scratchDir } from "../helpers/scratchDirs";
import { launchApp } from "./launch";
import { resizeWindow } from "./layout";
import { heroShot, regionShot, windowShot } from "./pictures";
import {
  expandDock,
  keySummary,
  openGroup,
  pressRow,
  recordCard,
  restOnTaskKey,
  taskKeyLinks,
} from "./rails";

const LANGS = [
  "en",
  "de",
  "fr",
  "es",
  "pt-BR",
  "ru",
  "pl",
  "cs",
  "vi",
  "ja",
  "ko",
  "zh-Hans",
  "zh-Hant",
  "ar",
];
const PICTURED = new Set(["en", "de", "fr", "ja", "ar", "pl", "es"]);
// The words a waiting change gives the two rows that are English today: [Delivered, Pull requests].
const COMING: Record<string, [string, string]> = {
  en: ["Delivered", "Pull requests"],
  de: ["Geliefert", "Pull Requests"],
  fr: ["Livré", "Demandes de tirage"],
  es: ["Entregado", "Solicitudes de incorporación de cambios"],
  "pt-BR": ["Entregue", "Solicitações de pull"],
  ru: ["Доставлено", "Пул-реквесты"],
  pl: ["Dostarczono", "Pull requesty"],
  cs: ["Doručeno", "Pull requesty"],
  vi: ["Đã bàn giao", "Pull request"],
  ja: ["届けた内容", "プルリクエスト"],
  ko: ["전달됨", "끌어오기 요청"],
  "zh-Hans": ["已交付", "拉取请求"],
  "zh-Hant": ["已交付", "Pull request"],
  ar: ["ما سُلّم", "طلبات السحب"],
};
const COMING_PICTURED = new Set(["en", "es", "pt-BR", "ru", "pl"]);

test("pictures of the task fact labels in every language", async ({}, testInfo) => {
  test.setTimeout(900_000);
  const out = testInfo.outputPath("evidence");
  mkdirSync(out, { recursive: true });
  const userDataDir = scratchDir("infinitary-fact-labels-");
  seed(userDataDir);
  const app = await launchApp({ withMockProvider: true, userDataDir, gpuBenchmarking: true });
  const { page } = app;
  const read = (where: string, lang: string) =>
    (where === "summary"
      ? page.locator("[data-key-summary] [data-crew-summary]")
      : recordCard(page)
    )
      .first()
      .evaluate((root) =>
        [...root.querySelectorAll<HTMLElement>(".row > [data-task-fact-label]")].map((label) => {
          const range = document.createRange();
          range.selectNodeContents(label);
          const words = range.getBoundingClientRect();
          const value = (label.nextElementSibling as HTMLElement).getBoundingClientRect();
          const rtl = document.documentElement.dir === "rtl";
          const gap = rtl ? words.left - value.right : value.left - words.right;
          const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
          return `${label.textContent}\tw${words.width.toFixed(1)}\tcol${label.getBoundingClientRect().width.toFixed(1)}\tgap${gap.toFixed(1)}\tlines${lines}`;
        }),
      )
      .then((rows) =>
        appendFileSync(
          join(out, "widths.tsv"),
          rows.map((r) => `${where}\t${lang}\t${r}\n`).join(""),
        ),
      );
  try {
    await resizeWindow(app.app, page, { width: 1700, height: 1200 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expandDock(page, "now");
    const keys = await page.evaluate(async () => ({
      chart: (await window.infinitary.tasks.detail("chart"))?.key as string,
      print: (await window.infinitary.tasks.detail("print"))?.key as string,
      north: (await window.infinitary.tasks.detail("north"))?.key as string,
    }));
    const broken: string[] = [];
    for (const lang of LANGS) {
      try {
        await page.evaluate(async (language) => {
          const appearance = await window.infinitary.settings.getAppearance();
          await window.infinitary.settings.setAppearance({ ...appearance, language });
        }, lang);
        await expect(page.locator("html")).toHaveAttribute("lang", lang);
        await page.mouse.move(850, 20);
        await pressRow(page, keys.chart);
        await expect(recordCard(page)).toHaveAttribute("data-task-record", "chart");
        const facts = recordCard(page).locator("[data-task-facts]");
        await expect(facts.locator('[data-task-fact="plan"]')).toBeVisible();
        await read("record", lang);
        if (PICTURED.has(lang)) await regionShot(recordCard(page), join(out, `record-${lang}.png`));
        await recordCard(page).locator(`[data-record-part="${keys.north}"]`).click();
        await expect(recordCard(page)).toHaveAttribute("data-task-record", "north");
        const finished = recordCard(page).locator("[data-task-facts]");
        await expect(finished.locator('[data-task-fact="pull-requests"]')).toBeVisible();
        await read("finished", lang);
        if (lang === "en") await regionShot(recordCard(page), join(out, "finished-en.png"));
        const relabel = (words: [string, string]) =>
          finished.evaluate((facts, [delivered, pulls]) => {
            const label = (row: string) =>
              (facts.querySelector(row) as Element).querySelector("[data-task-fact-label]")
                ?.firstChild as Text;
            const first = label('[data-record-row="delivered"]');
            const second = label(".pull-requests");
            const before: [string, string] = [first.data, second.data];
            first.data = delivered;
            second.data = pulls;
            return before;
          }, words);
        const own = await relabel(COMING[lang] as [string, string]);
        await read("coming", lang);
        if (COMING_PICTURED.has(lang))
          await regionShot(recordCard(page), join(out, `coming-${lang}.png`));
        await relabel(own);
        await openGroup(page, "backlog");
        await pressRow(page, keys.print);
        await expect(recordCard(page)).toHaveAttribute("data-task-record", "print");
        const rest = async () => {
          await page.mouse.move(850, 20);
          await restOnTaskKey(
            page,
            taskKeyLinks(recordCard(page).locator('[data-record-fact="blocked-by"]')).first(),
          );
          await expect(
            keySummary(page).locator('[data-crew-summary] [data-task-fact="plan"]'),
          ).toBeVisible();
        };
        await rest();
        const summary = keySummary(page).locator("[data-crew-summary]");
        await expect(summary.locator('[data-task-fact="plan"]')).toBeVisible();
        await read("summary", lang);
        if (PICTURED.has(lang)) await regionShot(summary, join(out, `summary-${lang}.png`));
        if (lang === "de")
          await heroShot(app.app, page, {
            region: summary,
            name: "desktop-fact-labels-whole",
            dir: out,
            ready: rest,
          });
      } catch (error) {
        broken.push(`${lang}: ${error instanceof Error ? error.message : String(error)}`);
        appendFileSync(join(out, "broken.txt"), `${broken.at(-1)}\n`);
        await windowShot(page, join(out, `broken-${lang}.png`));
        if (broken.length > 2) break;
      }
    }
    expect(broken).toEqual([]);
  } finally {
    await app.close();
  }
});
