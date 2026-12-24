/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, FileChangeSummary, MessageDetail } from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { DrawnRow } from "../../../fixtures/drawn-row.fixture";
import { FastScroll } from "../../../fixtures/fast-scroll.fixture";
import { LightRowCheck } from "../../../fixtures/light-row-check.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent's light rows", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  for (const width of ["900px", "420px"])
    for (const isLastTextOnly of [true, false])
      it(`look as the full rows do in a chat ${width} wide with ${isLastTextOnly ? "the last text only" : "every text"}`, async () => {
        const step = new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash" }, SampleData.timestamp);
        const words = "Set `EDITOR` first.\n\n## Steps\n\n- Open it\n- Save **it**\n\n| Key | Value |\n| --- | --- |\n| a | `1` |\n\n> Done.";
        const feed = new OtherChatsFeed(width).set(Resources.showLastTextOnlySetting, isLastTextOnly)
          .own("Please test it.", 0).replyFor("It passes, and nothing else changed in the whole of it.", 1, 95)
          .own("Thanks, please also check the links in the other document.", 3)
          .replyFor(words, 4, 5).own("Go on.", 5).replyWith([step, SampleData.detail(1, DetailKind.Text, "All pass.")], 6).own("And the rest?", 7)
          .replyWith([step, SampleData.detail(1, DetailKind.Text, "The rest passes too.")], 8).lasted(3_725)
          .own("Good.", 9).reply("Done.", 10).own("Last one.", 11).reply("Yes.", 12);
        feed.view.element().style.height = "6000px";
        await feed.openAsync();
        await feed.view.settleAsync();
        const check = new LightRowCheck(feed);

        const rows = check.slots().map(t => `${t.getAttribute("data-nol-row")} ${check.compare(t)}`);

        const full = [...isLastTextOnly ? [] : [5, 7], rows.length - 1];
        expect(rows).toEqual(check.slots().map((t, i) => `${t.getAttribute("data-nol-row")} ${full.includes(i) ? "full" : "light"}`));
      });

  for (const mode of [ThemeMode.Light, ThemeMode.Dark])
    it(`look as the full rows do for code, links, mentions, lists and long texts in ${mode} mode, and a reply with a formula stays full`, async () => {
      const texts = ["```ts\nconst a = 1;\nconst b = `x`;\n```\n\nAnd after it.", "See [the page](https://example.com/a) and https://example.com/b, please.",
        "@Lead please look at `src/a.ts:12` and at #12.", "1. One\n2. Two\n   - Inner\n   - Other\n\n---\n\n### Small\n\nEnd with ~~old~~ and *new*.",
        "- [x] Done\n- [ ] Not yet", "Line one\nline two  \nline three", "The sum is $a^2 + b^2$ here.", "A word ".repeat(120).trim(),
        `\`\`\`ts\n${"const a = 1;\n".repeat(60)}\`\`\``, `\`\`\`ts\nconst wide = "${"wide ".repeat(60)}";\n\`\`\``];
      const feed = new OtherChatsFeed("700px");
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      feed.own("First.", 0).reply("First answer.", 0);
      texts.forEach((t, i) => feed.own(t, 2 * i + 1).reply(t, 2 * i + 2));
      feed.own("Last.", 40).reply("Last answer.", 40);
      feed.view.element().style.height = "16000px";
      await feed.openAsync();
      await feed.view.settleAsync();
      const check = new LightRowCheck(feed);

      const rows = check.slots().map(t => `${t.getAttribute("data-nol-row")} ${check.compare(t)}`);

      expect(rows).toEqual(check.slots().map((t, i, all) => `${t.getAttribute("data-nol-row")} ${[15, all.length - 1].includes(i) ? "full" : "light"}`));
    });

  it("look as the full rows do for replies with a closed files card, and one whose card is open stays full", async () => {
    const words = SampleData.detail(1, DetailKind.Text, "I changed the files.");
    const step = new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash" }, SampleData.timestamp);
    const edited = new FileChangeSummary("src/a.ts", "update", 12, 3, true);
    const added = new FileChangeSummary("src/a-much-longer-name.ts", "create", 1_204, 0, true);
    const feed = new OtherChatsFeed("420px").set(Resources.showLastTextOnlySetting, true)
      .own("First.", 0).shortened([step, words], 1, [edited]).own("Second.", 2).shortened([step, words], 3, [edited, added])
      .own("Third.", 4).shortened([step, words], 5, [new FileChangeSummary("logo.png", "create", 0, 0, false)])
      .own("Fourth.", 6).shortened([step, words], 7, [edited]).own("Last.", 8).reply("Yes.", 9);
    feed.view.element().style.height = "4000px";
    await feed.openAsync();
    await feed.clickAsync("nol-teamrun-edited-files .header", 3);
    const check = new LightRowCheck(feed);

    const rows = check.slots().map(t => `${t.getAttribute("data-nol-row")} ${check.compare(t)}`);

    expect(rows).toEqual(check.slots().map((t, i) => `${t.getAttribute("data-nol-row")} ${[7, 9].includes(i) ? "full" : "light"}`));
  });

  for (const isShown of [true, false])
    it(`look as the full rows do for replies with their tokens ${isShown ? "in words" : "as an icon"}, and messages from another chat or a program are none`, async () => {
      const feed = new OtherChatsFeed("700px").set(Resources.showTokenCountsSetting, isShown)
        .own("First.", 0).reply("First answer.", 1).measured(1_200, 90).own("Second.", 2).reply("Good.", 3).measured(1_204_000, 21_300)
        .own("Third.", 4).reply("Thanks.", 5).measured(84_000, 700).fromProgram("Nightly", "The build passed.", 6).reply("Fine.", 7).measured(900, 10)
        .from("Bob", "The links work.", 8).reply("Fine too.", 9).own("Last.", 10).reply("Yes.", 11);
      feed.view.element().style.height = "4000px";
      await feed.openAsync();
      await feed.view.settleAsync();
      const check = new LightRowCheck(feed);

      const rows = check.slots().map(t => `${t.getAttribute("data-nol-row")} ${check.compare(t)}`);
      const icons = feed.all(".stats-button").map(t => t.matches(".nol-icon-button"));

      expect(rows).toEqual(["0 light", "1 light", "2 light", "3 light", "4 light", "5 light", "6 full", "7 light", "8 another kind", "9 light", "10 light",
        "11 full"]);
      expect(icons).toEqual([!isShown, !isShown, !isShown, !isShown, true]);
    });

  it("stay full for a reply with a message sent into it, and look as the full rows do beside it", async () => {
    const feed = new OtherChatsFeed("700px").own("First.", 0).reply("First answer.", 1).own("Second.", 2);
    const into = `m${feed.count()}`;
    feed.replyWith([SampleData.detail(0, DetailKind.Text, "I start."), SampleData.detail(1, DetailKind.Text, "And I end.")], 3).steer("Please hurry.", 4, into)
      .own("Third.", 5).reply("Third answer.", 6).own("Last.", 7).reply("Yes.", 8);
    feed.view.element().style.height = "4000px";
    await feed.openAsync();
    await feed.view.settleAsync();
    const check = new LightRowCheck(feed);

    const rows = check.slots().map(t => `${t.getAttribute("data-nol-row")} ${check.compare(t)}`);

    expect(feed.view.element().querySelectorAll(".earlier-section")).toHaveLength(1);
    expect(rows).toEqual(["0 light", "1 light", "2 light", "3 full", "4 another kind", "5 light", "6 light", "7 light", "8 full"]);
  });

  it("are drawn by a fast scroll and give way to full rows of the same height at the same places once it rests", async () => {
    const feed = new OtherChatsFeed("900px");
    for (let pair = 0; pair < 70; pair++)
      feed.own(`Question ${pair}, please.`, pair).reply(`Answer ${pair}.\n\n- One\n- Two **bold**`, pair);
    await feed.openAsync();
    feed.showAll();
    await feed.view.settleAsync();
    const scroll = new FastScroll(Required.of(feed.view.viewport()));

    await scroll.flickAsync(8, -480);
    const light = scroll.rows();
    await scroll.restAsync();
    await feed.view.settleAsync();

    expect(scroll.replaced(light)).toBeGreaterThan(5);
    expect(scroll.moved(light)).toEqual([]);
    expect(scroll.missing()).toBe(0);
  });

  it("are drawn for every row of a kind whose only full one left the page before the next came", async () => {
    const edited = new FileChangeSummary("src/a.ts", "update", 12, 3, true);
    const step = new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash" }, SampleData.timestamp);
    const words = SampleData.detail(1, DetailKind.Text, "I changed the files.");
    const feed = new OtherChatsFeed("900px").set(Resources.showLastTextOnlySetting, true);
    for (let pair = 0; pair < 70; pair++) {
      feed.own(`Question ${pair}, please.`, pair);
      if (pair < 50 || pair === 68)
        feed.shortened([step, words], pair, [edited]);
      else
        feed.reply(`Answer ${pair}.\n\n- One\n- Two **bold**`, pair);
    }
    await feed.openAsync();
    feed.showAll();
    await feed.view.settleAsync();
    const draw = vi.spyOn(feed.view.history()["lightRows"], "draw");
    const atEnd = feed.all("nol-teamrun-edited-files .header").length;
    const scroll = new FastScroll(Required.of(feed.view.viewport()));

    await scroll.flickAsync(16, -480);
    const drawn = draw.mock.calls.flatMap(([look], i) => Object.isNull(look.files) ? [] : [draw.mock.results.at(i)?.value]);
    await scroll.restAsync();

    expect(atEnd).toBe(1);
    expect(drawn.length).toBeGreaterThan(5);
    expect(drawn.filter(t => Object.isNull(t))).toEqual([]);
  });

  it("keep the keyboard focus in the row it is in or goes to, while the light rows give way to full ones", async () => {
    const feed = new OtherChatsFeed("900px");
    for (let pair = 0; pair < 50; pair++)
      feed.own(`Question ${pair}, please.`, pair).reply(`Answer ${pair}.`, pair);
    await feed.openAsync();
    feed.showAll();
    await feed.view.settleAsync();
    const viewport = Required.of(feed.view.viewport());
    const scroll = new FastScroll(viewport);
    const held = Required.of(viewport.querySelector<HTMLElement>("[data-nol-row] [role=article]"));
    held.focus();

    await scroll.flickAsync(8, -480);
    const afterFlick = document.activeElement;
    const view = viewport.getBoundingClientRect();
    const slot = Required.of([...viewport.querySelectorAll("[data-nol-row]")].find(t => t.getBoundingClientRect().top >= view.top));
    const row = Required.of(slot.querySelector<HTMLElement>("[role=article]"));
    const light = new DrawnRow(slot).element;
    row.focus();
    const atOnce = document.activeElement;
    await scroll.restAsync();
    await feed.view.settleAsync();

    expect(afterFlick).toBe(held);
    expect(new DrawnRow(slot).element).not.toBe(light);
    expect([atOnce, document.activeElement]).toEqual([row, row]);
    expect([row.isConnected, row.getAttribute("role"), new DrawnRow(slot).element?.isConnected]).toEqual([true, "article", true]);
  });
});
