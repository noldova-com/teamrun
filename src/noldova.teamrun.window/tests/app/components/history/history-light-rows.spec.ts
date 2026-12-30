/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  DetailKind, FileChangeSummary, MessageDetail, MessageStatus, MethodName, ReplyAction, WorkCheck, WorkChecksPayload, WorkCheckState
} from "@noldova/teamrun.protocol";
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
  let feed: OtherChatsFeed;

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    feed.release();
  });

  for (const width of ["900px", "420px"])
    for (const isLastTextOnly of [true, false])
      it(`look as the full rows do in a chat ${width} wide with ${isLastTextOnly ? "the last text only" : "every text"}`, async () => {
        const step = new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash" }, SampleData.timestamp);
        const words = "Set `EDITOR` first.\n\n## Steps\n\n- Open it\n- Save **it**\n\n| Key | Value |\n| --- | --- |\n| a | `1` |\n\n> Done.";
        feed = new OtherChatsFeed(width).set(Resources.showLastTextOnlySetting, isLastTextOnly)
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
      feed = new OtherChatsFeed("700px");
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
    feed = new OtherChatsFeed("420px").set(Resources.showLastTextOnlySetting, true)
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

  it("look as the full rows do for replies whose work can be checked, and one with a check stays full", async () => {
    const words = SampleData.detail(1, DetailKind.Text, "I changed the files.");
    const step = new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash" }, SampleData.timestamp);
    const edited = new FileChangeSummary("src/a.ts", "update", 12, 3, true);
    feed = new OtherChatsFeed("420px").set(Resources.showLastTextOnlySetting, true)
      .own("First.", 0).shortened([step, words], 1, [edited]).own("Second.", 2).shortened([step, words], 3, [edited])
      .own("Third.", 4).shortened([step, words], 5, [edited]).own("Last.", 6).reply("Yes.", 7);
    const check = new WorkCheck("c1", "m3", "ben", "Ben", "Codex", "Lead", WorkCheckState.Done, SampleData.timestamp);
    feed.context.answer(MethodName.WorkCheckList, () => new WorkChecksPayload("c1", [check], true).toJson());
    feed.view.element().style.height = "4000px";
    await feed.openAsync();
    await feed.view.settleAsync();
    const rows = new LightRowCheck(feed);

    const looks = rows.slots().map(t => `${t.getAttribute("data-nol-row")} ${rows.compare(t)}`);
    const buttons = rows.slots().map(t => rows.light(t)?.element.querySelector("nol-teamrun-work-check")?.textContent.trim());

    expect(looks).toEqual(rows.slots().map((t, i) => `${t.getAttribute("data-nol-row")} ${[3, 7].includes(i) ? "full" : "light"}`));
    expect(buttons).toEqual([undefined, "Have it checked", undefined, undefined, undefined, "Have it checked", undefined, undefined]);
  });

  for (const isShown of [true, false])
    it(`look as the full rows do for replies with their tokens ${isShown ? "in words" : "as an icon"}, and messages from another chat or a program are none`, async () => {
      feed = new OtherChatsFeed("700px").set(Resources.showTokenCountsSetting, isShown)
        .own("First.", 0).reply("First answer.", 1).measured(1_200, 90).own("Second.", 2).reply("Good.", 3).measured(1_204_000, 21_300)
        .own("Third.", 4).reply("Thanks.", 5).measured(84_000, 700).fromProgram("Nightly", "The build passed.", 6).reply("Fine.", 7).measured(900, 10)
        .from("Bob", "The links work.", 8).reply("Fine too.", 9).own("Last.", 10).reply("Yes.", 11);
      feed.view.element().style.height = "4000px";
      await feed.openAsync();
      await feed.view.settleAsync();
      const check = new LightRowCheck(feed);

      const rows = check.slots().map(t => `${t.getAttribute("data-nol-row")} ${check.compare(t)}`);
      const icons = feed.all(".stats-button").map(t => t.matches(".nol-icon-button"));

      expect(rows).toEqual(["0 light", "1 light", "2 light", "3 light", "4 light", "5 light", "6 full", "7 light", "9 light", "10 light", "11 full"]);
      expect(icons).toEqual([!isShown, !isShown, !isShown, !isShown, true]);
    });

  it("look as the full rows do for stopped replies, and say so", async () => {
    feed = new OtherChatsFeed("420px");
    const statuses = [MessageStatus.Cancelled, MessageStatus.Interrupted];
    statuses.flatMap(t => [t, t]).forEach((t, i) => feed.own(`Question ${i}.`, 2 * i)
      .replyWith([SampleData.detail(0, DetailKind.Text, `I start with part ${i} of it. `.repeat(3 * i + 1))], 2 * i + 1, t));
    feed.own("Last.", 10).reply("Yes.", 11);
    feed.view.element().style.height = "4000px";
    await feed.openAsync();
    await feed.view.settleAsync();
    const check = new LightRowCheck(feed);

    const rows = check.slots().map(t => `${t.getAttribute("data-nol-row")} ${check.compare(t)}`);
    const chips = check.slots().slice(0, -1).filter((_, i) => i % 2 === 1).map(t => check.light(t)?.element.querySelector(".header-chip")?.textContent);

    expect(rows).toEqual(check.slots().map((_, i, all) => `${i} ${i === all.length - 1 ? "full" : "light"}`));
    expect(chips).toEqual(["Cancelled", "Cancelled", "Interrupted", "Interrupted"]);
  });

  it("look as the full rows do for failed replies, with their errors, and one that offers something or stopped a hand-off stays full", async () => {
    const errors = ["The provider's turn failed.",
      "The connection was lost while the reply was written, and three more tries didn't bring it back. Send the message again."];
    const step = new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash" }, SampleData.timestamp);
    feed = new OtherChatsFeed("420px").set(Resources.showLastTextOnlySetting, true);
    errors.forEach((t, i) => feed.own(`Question ${i}.`, 4 * i)
      .replyWith([SampleData.detail(0, DetailKind.Text, `Part ${i}.`), SampleData.detail(1, DetailKind.Error, t)], 4 * i + 1, MessageStatus.Failed)
      .own("Again.", 4 * i + 2).replyWith([step, SampleData.detail(1, DetailKind.Error, t)], 4 * i + 3, MessageStatus.Failed));
    [{ action: ReplyAction.SignIn }, { action: ReplyAction.NewSession }, { usedUp: true }, { stopped: true }].forEach((t, i) => feed.own("And now?", 10 + 2 * i)
      .replyWith([new MessageDetail(0, DetailKind.Error, "It failed.", t, SampleData.timestamp)], 11 + 2 * i, MessageStatus.Failed));
    feed.own("Last.", 20).reply("Yes.", 21);
    feed.view.element().style.height = "6000px";
    await feed.openAsync();
    await feed.view.settleAsync();
    const check = new LightRowCheck(feed);

    const rows = check.slots().map(t => `${t.getAttribute("data-nol-row")} ${check.compare(t)}`);
    const shown = check.slots().slice(0, 8).filter((_, i) => i % 2 === 1).map(t => check.light(t)?.element.querySelector(".reply-error-text")?.textContent);

    expect(rows).toEqual(check.slots().map((_, i) => `${i} ${[9, 11, 13, 15, 17].includes(i) ? "full" : "light"}`));
    expect(shown).toEqual(errors.flatMap(t => [t, t]));
  });

  it("look as the full rows do for replies without a text, with what they did last and their closed files card", async () => {
    const titles = ["Run the tests", "Run the much longer script that has an option and another one"];
    const edited = new FileChangeSummary("src/a.ts", "update", 12, 3, true);
    feed = new OtherChatsFeed("420px").set(Resources.showLastTextOnlySetting, true);
    titles.map(t => new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash", title: t }, SampleData.timestamp)).forEach((t, i) => feed
      .own(`Question ${i}.`, 4 * i).replyWith([t], 4 * i + 1).own("Again.", 4 * i + 2).shortened([t], 4 * i + 3, [edited]));
    feed.own("Last.", 10).reply("Yes.", 11);
    feed.view.element().style.height = "4000px";
    await feed.openAsync();
    await feed.view.settleAsync();
    const check = new LightRowCheck(feed);
    const outcome = Resources.lightOutcomeSelector;

    const rows = check.slots().map(t => `${t.getAttribute("data-nol-row")} ${check.compare(t)}`);
    const wanted = check.slots().slice(0, 8).filter((_, i) => i % 2 === 1).map(t => t.querySelector(outcome)?.textContent);
    const shown = check.slots().slice(0, 8).filter((_, i) => i % 2 === 1).map(t => check.light(t)?.element.querySelector(outcome)?.textContent);

    expect(rows).toEqual(check.slots().map((_, i, all) => `${i} ${i === all.length - 1 ? "full" : "light"}`));
    expect(shown).toEqual(wanted);
    expect(wanted).toEqual(titles.flatMap(t => [t, t]));
  });

  it("stay full for a reply with a message sent into it, and look as the full rows do beside it", async () => {
    feed = new OtherChatsFeed("700px").own("First.", 0).reply("First answer.", 1).own("Second.", 2);
    const into = `m${feed.count()}`;
    feed.replyWith([SampleData.detail(0, DetailKind.Text, "I start."), SampleData.detail(1, DetailKind.Text, "And I end.")], 3).steer("Please hurry.", 4, into)
      .own("Third.", 5).reply("Third answer.", 6).own("Last.", 7).reply("Yes.", 8);
    feed.view.element().style.height = "4000px";
    await feed.openAsync();
    await feed.view.settleAsync();
    const check = new LightRowCheck(feed);

    const rows = check.slots().map(t => `${t.getAttribute("data-nol-row")} ${check.compare(t)}`);

    expect(feed.view.element().querySelectorAll(".earlier-section")).toHaveLength(1);
    expect(rows).toEqual(["0 light", "1 light", "2 light", "3 full", "5 light", "6 light", "7 light", "8 full"]);
  });

  it("are drawn by a fast scroll and give way to full rows of the same height at the same places once it rests", async () => {
    feed = new OtherChatsFeed("900px");
    for (let pair = 0; pair < 35; pair++)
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
    feed = new OtherChatsFeed("900px").set(Resources.showLastTextOnlySetting, true);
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
    feed = new OtherChatsFeed("900px");
    for (let pair = 0; pair < 30; pair++)
      feed.own(`Question ${pair}, please.`, pair).reply(`Answer ${pair}.`, pair);
    await feed.openAsync();
    feed.showAll();
    await feed.view.settleAsync();
    const viewport = Required.of(feed.view.viewport());
    const scroll = new FastScroll(viewport);
    const held = Required.of(viewport.querySelector<HTMLElement>("[data-nol-row] [role=article]"));
    held.focus();

    await scroll.flickAsync(5, -480);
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
