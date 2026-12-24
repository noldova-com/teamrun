/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { type MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { page } from "vitest/browser";

import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PlainWordsCase } from "../../../fixtures/plain-words-case.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WaitingPlace } from "../../../fixtures/waiting-place.fixture";
import { WaitingShapesCase } from "../../../fixtures/waiting-shapes-case.fixture";
import { WidthRange } from "../../../fixtures/width-range.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent with the words of messages that wait for their turn", () => {
  const button = ":is(.work-waiting, .line-waiting)";
  const long = "The patch for item 2 is ready, and the tests for it pass on every system that the release names, also on the oldest one.";
  const task: JsonObject = { kind: "command", name: "Build the package", ending: "exited with code 0", text: "It ended." };
  const testing = (feed: OtherChatsFeed, sequence: number): OtherChatsFeed =>
    feed.put(sequence, `m${String(sequence - 1)}`, [WorkingGroup.testing], MessageStatus.Running, 2);
  const woken: readonly MessageDetail[] = [WorkingGroup.woke, ...LineSteps.timed(LineSteps.ran, 2).slice(1, 2)];
  const places: Readonly<Record<string, WaitingPlace>> = {
    "a line": new WaitingPlace(true, ".work-open", t => t.from("Bob", "Bob reports.", 1)),
    "a name row": new WaitingPlace(true, ".activity-toggle", t => testing(t.own("Build it.", 1), 1)),
    "a line over the working reply": new WaitingPlace(false, ".work-open", t => testing(t.own("Build it.", 1).reply("I build it.", 1).from("Bob", "Bob reports.", 1), 3)),
    "a line over the working reply to the person": new WaitingPlace(false, ".work-open", t =>
      t.own("Build it.", 1).reply("I build it.", 1).from("Bob", "Bob reports.", 1).put(3, "m0", [WorkingGroup.testing], MessageStatus.Running, 2)),
    "a name row whose earlier reply was there first": new WaitingPlace(true, ".activity-toggle", t =>
      t.own("Build it.", 1).replyWithStep("I build it.", 1).put(2, "m0", [WorkingGroup.testing], MessageStatus.Running, 2)),
    "a line under a name row": new WaitingPlace(true, "nol-teamrun-work-line .work-open", t => t.own("Build it.", 1).replyWithStep("I build it.", 1).put(2, "m1", woken, MessageStatus.Running, 2))
  };
  let feed: OtherChatsFeed;
  let next: number;

  beforeEach(() => {
    feed = new OtherChatsFeed();
    next = 0;
  });

  afterEach(() => feed.release());

  const waits = (name: string, text: string = `${name} asks.`, isUrgent: boolean = false): void => {
    (isUrgent ? feed.urgent(name, text, 3, null) : feed.from(name, text, 3)).put(next + 1, `m${String(next)}`, [], MessageStatus.Pending, 3);
    next += 2;
  };
  const startAt = (place: string): WaitingPlace => {
    const start = Required.of(places[place]);
    start.build(feed.set(Resources.showLastTextOnlySetting, start.isLastTextOnly));
    next = feed.count();
    return start;
  };
  const counts = (): readonly string[] => feed.all(button).map(t => `${t.textContent.trim()} ${String(t.getAttribute("aria-expanded"))}`);
  const rows = (): readonly string[] => feed.all(".work-entry:has(> .work-remove)").map(t => Required.of(t.querySelector(".work-text")).textContent.trim());
  const tooltip = (): string | undefined => document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim();
  const isShownWhole = (part: Element): boolean => {
    const { left, right, top, bottom } = part.getBoundingClientRect();
    const around = Required.of(part.closest(button)).getBoundingClientRect();
    return left >= around.left - 0.5 && right <= around.right + 0.5 && top >= around.top - 0.5 && bottom <= around.bottom + 0.5;
  };
  const shownCount = (): readonly string[] => [...Required.of(feed.all(button)[0]).querySelectorAll(".words > span")].filter(t => isShownWhole(t)).map(t => t.textContent.trim());

  describe.each(Object.keys(places))("on %s", place => {
    it("counts whose messages wait while it's closed, and has them in view, each saying that it waits, without a count while it's open", async () => {
      const { opener } = startAt(place);
      waits("Carol");
      await feed.openAsync();
      const seen = [[counts(), rows()]];
      for (const pressed of [button, button, opener, opener, button, opener, opener, button]) {
        await feed.clickAsync(pressed);
        seen.push([counts(), rows()]);
      }
      const row = ["From Carol · waiting · Carol asks."];
      const closed = [["1 waiting from Carol false"], []];
      const alone = [["1 waiting from Carol true"], row];
      const open = [[], row];

      expect(seen).toEqual([closed, alone, closed, open, closed, alone, open, alone, closed]);
    });

    it("has a message that comes to wait while it's open in view at once", async () => {
      const { opener } = startAt(place);
      await feed.openAsync();
      await feed.clickAsync(opener);
      feed.from("Carol", "Carol asks.", 3);
      await feed.receiveAsync();
      await feed.putAsync(next + 1, `m${String(next)}`, [], MessageStatus.Pending, 3);

      expect([counts(), rows()]).toEqual([[], ["From Carol · waiting · Carol asks."]]);
    });
  });

  it.each([
    new PlainWordsCase("bold", "**The patch is ready.** Look", "The patch is ready. Look"),
    new PlainWordsCase("bold around code", "**The patch for `item-2` is ready.** Look", "The patch for item-2 is ready. Look"),
    new PlainWordsCase("italic", "The *patch* is _ready_", "The patch is ready"),
    new PlainWordsCase("code", "Run `npm test`", "Run npm test"),
    new PlainWordsCase("links", "Read [the `plan` page](docs/PLAN.md)", "Read the plan page"),
    new PlainWordsCase("headings", "## The patch\n\nIt is ready", "The patch It is ready"),
    new PlainWordsCase("list marks", "- One\n- Two\n1. Three", "One Two Three"),
    new PlainWordsCase("signs that aren't marks", "2 * 3 * 4, a_b_c and #12", "2 * 3 * 4, a_b_c and #12")
  ])("shows $kind of a message as plain words, in its waiting row and in its folded row", async ({ text, plain }) => {
    feed.from("Bob", text, 1).set(Resources.showLastTextOnlySetting, true);
    next = 1;
    waits("Carol", text);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    const said = feed.all(".work-entry .work-row").map(t => t.textContent.trim());

    expect(said).toHaveLength(2);
    expect(said[0]).toContain(`From Bob · ${plain}`);
    expect(said[1]).toContain(`From Carol · waiting · ${plain}`);
  });

  it.each([
    { names: ["Carol"], words: "1 waiting from Carol", tip: undefined },
    { names: ["Carol", "Carol"], words: "2 waiting from Carol", tip: undefined },
    { names: ["Carol", "Alice"], words: "2 waiting from Carol and Alice", tip: undefined },
    { names: ["Carol", "Alice", "Dan"], words: "3 waiting", tip: "From Carol, Alice and Dan" }
  ])("says $words when messages from $names wait", async ({ names, words, tip }) => {
    startAt("a line");
    names.forEach(t => waits(t));
    await feed.openAsync();
    const count = Required.of(feed.all(button)[0]);
    count.dispatchEvent(new PointerEvent("pointerenter"));
    await feed.passAsync(2_000);
    await (Object.isUndefined(tip) ? feed.view.settleAsync() : Wait.until(() => expect(tooltip()).toBe(tip)));

    expect([count.textContent.trim(), shownCount().join(" "), tooltip()]).toEqual([words, words, tip]);
  });

  it.each(["a line", "a name row"])("leaves the names out of the count on %s when they don't fit, never the number, and names them in the tooltip", async place => {
    startAt(place);
    waits("Alexandria Montgomery");
    waits("Bartholomew Featherstone");
    await feed.openAsync();
    const names = "from Alexandria Montgomery and Bartholomew Featherstone";
    const seen = new Set<string>();
    const wrong: string[] = [];
    for (let width = 900; width >= 260; width -= 20) {
      feed.view.element().style.width = `${String(width)}px`;
      await feed.view.settleAsync();
      const shown = shownCount().join(" ");
      seen.add(shown);
      const count = Required.of(feed.all(button)[0]);
      if (count.scrollWidth > count.clientWidth === shown.includes("from") || count.getBoundingClientRect().right > feed.view.element().getBoundingClientRect().right)
        wrong.push(`${String(width)}px: ${shown}`);
    }
    const count = Required.of(feed.all(button)[0]);
    count.dispatchEvent(new PointerEvent("pointerenter"));

    await Wait.until(() => expect(tooltip()).toBe(`F${names.slice(1)}`));
    expect([[...seen], wrong, count.textContent.trim()]).toEqual([[`2 waiting ${names}`, "2 waiting"], [], `2 waiting ${names}`]);
  });

  it("counts a command's end that waits without a name, and says on its row that it waits", async () => {
    feed.own("Build it.", 0).tasksEnded([task], 1, "m0", [], MessageStatus.Pending);
    await feed.openAsync();
    const closed = counts();
    await feed.clickAsync(button);

    expect([closed, rows()]).toEqual([["1 waiting false"], [expect.stringMatching(/^Build the package · waiting/u)]]);
  });

  it("says that a program's message waits", async () => {
    feed.fromProgram("Release script", "The build is out.", 1).put(1, "m0", [], MessageStatus.Pending, 1);
    await feed.openAsync();

    await Wait.until(() => expect(feed.shownTexts(".turn-waiting")).toEqual([Resources.waitingTurnWord]), MarkdownWait.coldImport);
  });

  describe.each(WidthRange.between(900, 580, 260))("in a chat from $widest px down to $narrowest px wide", range => it.each([
    new WaitingShapesCase("Mira", false, ["From Mira · waiting · text", "From Mira · waiting · text…", "From Mira · waiting", "Mira · waiting", "Mira… · waiting"]),
    new WaitingShapesCase("Mira", true, ["From Mira · waiting · Urgent · text", "From Mira · waiting · Urgent · text…", "From Mira · waiting · Urgent",
      "Mira · waiting · Urgent", "From Mira · waiting", "Mira · waiting", "Mira… · waiting"]),
    new WaitingShapesCase("Alexandria Montgomery-Featherstone", false, ["From Alexandria Montgomery-Featherstone · waiting · text…",
      "From Alexandria Montgomery-Featherstone · waiting", "Alexandria Montgomery-Featherstone · waiting", "Alexandria Montgomery-Featherstone… · waiting"])
  ])("leaves out the text first, then From, and cuts the name $name last, never the word, as the chat gets narrower, urgent: $isUrgent", async ({ name, isUrgent, shapes }) => {
    startAt("a line");
    waits(name, name === "Mira" ? "The patch for item 2 is ready, and its tests pass on every system." : long, isUrgent);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    const seen = new Set<string>();
    const wrong: string[] = [];
    for (let width = range.widest; width >= range.narrowest; width -= 4) {
      feed.view.element().style.width = `${String(width)}px`;
      await feed.view.settleAsync();
      const text = Required.of(Required.of(feed.all(".work-waits")[0]).closest<HTMLElement>(".work-text"));
      const around = text.getBoundingClientRect();
      const shown = [".work-from-word", ".work-name", ".work-waits", ".work-urgent", ".work-rest"].flatMap(t => [...text.querySelectorAll<HTMLElement>(t)])
        .filter(t => t.checkVisibility() && t.getBoundingClientRect().top < around.bottom - 1);
      const words = shown.map(t => `${t.matches(".work-rest") ? " · text" : t.textContent}${t.scrollWidth > t.clientWidth ? "…" : String.empty}`).join(String.empty);
      seen.add(words);
      const isWhole = words.startsWith("From") && words.endsWith("text");
      const hasArrow = !Object.isNull(Required.of(text.parentElement).querySelector(".work-arrow"));
      const isInRoom = shown.every(t => t.getBoundingClientRect().right <= around.right + 0.5 && t.getBoundingClientRect().left >= around.left - 0.5);
      if (hasArrow === isWhole || !isInRoom || around.height > 24)
        wrong.push(`${String(width)}px: ${words}, arrow ${String(hasArrow)}, in room ${String(isInRoom)}, ${String(around.height)} px high`);
    }

    const start = range.isFirst ? 0 : shapes.indexOf(Required.of([...seen][0]));
    const end = range.isLast ? shapes.length : start + seen.size;
    expect([[...seen], wrong]).toEqual([shapes.slice(start, end), []]);
    await expect.element(page.getByRole("button", { name: new RegExp(`From\\s+${name}\\s+·\\s+waiting`, "u") })).toHaveAttribute("aria-expanded", "false");
  }));

  describe.each(WidthRange.between(900, 568, 240))("in a chat from $widest px down to $narrowest px wide", range => it.each([true, false])(
    "keeps the time worked whole on an open line beside its Stop at every width, with a message that waits: %s", async hasWaiting => {
    feed.set(Resources.showLastTextOnlySetting, true).own("Build it.", 1).reply("I asked Mira.", 1).from("Mira", "It is ready.", 2);
    feed.put(3, "m2", LineSteps.timed(LineSteps.ran.slice(0, 2), 2), MessageStatus.Running, 2);
    next = feed.count();
    if (hasWaiting)
      waits("Carol");
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    const wrong: string[] = [];
    for (let width = range.widest; width >= range.narrowest; width -= 4) {
      feed.view.element().style.width = `${String(width)}px`;
      await feed.view.settleAsync();
      const time = Required.of(feed.all(".work-last .work-fixed")[0]);
      const stop = Required.of(feed.all(".work-stop")[0]).getBoundingClientRect();
      const words = Required.of(feed.all(".work-open")[0]).getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(time);
      if (range.getBoundingClientRect().width - time.getBoundingClientRect().width > 0.02 || words.right > stop.left + 0.5 || words.bottom <= stop.top)
        wrong.push(`${String(width)}px: ${time.innerText}, ${String(words.right)} to ${String(stop.left)}`);
    }

    const said = range.isLast ? /^working for \S+$/u : /working for \S+$/u;
    expect([wrong, Required.of(feed.all(".work-head .sent-toggle")[0]).innerText.trim()]).toEqual([[], expect.stringMatching(said)]);
  }));

  it("reads the word once, on the row and not on its Remove", async () => {
    startAt("a line");
    waits("Carol");
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    const row = Required.of(feed.all(".work-entry:has(> .work-remove)")[0]);
    const remove = Required.of(row.querySelector(".work-remove"));

    expect(row.textContent.match(/waiting/giu)).toHaveLength(1);
    expect([remove.getAttribute("aria-label"), remove.getAttribute("aria-description")]).toEqual([Resources.removeFromQueueLabel, "From Carol, 12:03 PM"]);
  });

  it("takes the word off a row once the message's turn comes, and moves it only by the smaller gap of rows that wait no more", async () => {
    startAt("a line");
    waits("Carol");
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    const read = (): readonly (string | number)[] => {
      const row = Required.of(feed.all(".work-entry").find(t => t.textContent.includes("Carol")));
      const { top, height } = row.getBoundingClientRect();
      return [top, height, Required.of(row.querySelector(".work-text")).getBoundingClientRect().left];
    };
    const [top, ...place] = read();
    await feed.putAsync(next - 1, `m${String(next - 2)}`, [], MessageStatus.Running, 3);
    const [moved, ...after] = read();

    expect([feed.all(".work-waits").length, after]).toEqual([0, place]);
    AppearanceFixture.expectPixels(Number(top) - Number(moved), AppearanceFixture.measureLook("space-1") - AppearanceFixture.measureLook("row-gap"));
    expect(feed.shownTexts(".work-text")).toContain("From Carol · Carol asks.");
  });

  it("has the messages that wait for a later reply in view when its name row was opened before that reply came", async () => {
    feed.set(Resources.showLastTextOnlySetting, true).own("Build it.", 1).replyWithStep("I build it.", 1);
    await feed.openAsync();
    await feed.clickAsync(".activity-toggle");
    await feed.putAsync(2, "m0", [WorkingGroup.testing], MessageStatus.Running, 2);
    feed.from("Carol", "Carol asks.", 3);
    await feed.receiveAsync();
    await feed.putAsync(4, "m3", [], MessageStatus.Pending, 3);

    expect([counts(), rows()]).toEqual([[], ["From Carol · waiting · Carol asks."]]);
  });

  it("keeps the waiting messages in view while their name row is open and the reply they wait for has ended", async () => {
    const { opener } = startAt("a name row");
    waits("Carol");
    await feed.openAsync();
    await feed.clickAsync(opener);
    await feed.putAsync(1, "m0", WorkingGroup.answered(1), MessageStatus.Completed, 2);
    const ended = [counts(), rows()];
    await feed.clickAsync(opener);

    expect(ended).toEqual([[], ["From Carol · waiting · Carol asks."]]);
    expect(rows()).toEqual([]);
  });

  describe.each(["a name row", "a line over the working reply to the person"])("on %s that was open when its reply ended and the next message's turn came", place => {
    const row = (name: string): string => `From ${name} · waiting · ${name} asks.`;
    const pressLineAsync = async (): Promise<void> => {
      Required.of(feed.all(".work-open").at(-1)).click();
      await feed.view.settleAsync();
    };
    const arriveAsync = async (name: string): Promise<void> => {
      const sequence = feed.count();
      feed.from(name, `${name} asks.`, 3);
      await feed.receiveAsync();
      await feed.putAsync(sequence + 1, `m${String(sequence)}`, [], MessageStatus.Pending, 3);
    };

    beforeEach(async () => {
      const { opener } = startAt(place);
      const first = next;
      waits("Carol");
      waits("Dan");
      await feed.openAsync();
      await feed.clickAsync(opener);
      await feed.putAsync(first - 1, "m0", WorkingGroup.answered(1), MessageStatus.Completed, 2);
      expect([counts(), rows()]).toEqual([[], [row("Carol"), row("Dan")]]);
      await feed.putAsync(first + 1, `m${String(first)}`, [], MessageStatus.Running, 3);
    });

    it("has the new line alone decide about the messages that still wait", async () => {
      const seen = [[counts(), rows()]];
      for (let press = 0; press < 3; press++) {
        await pressLineAsync();
        seen.push([counts(), rows()]);
      }
      const closed = [["1 waiting from Dan false"], []];
      const open = [[], [row("Dan")]];

      expect(seen).toEqual([closed, open, closed, open]);
    });

    it("counts a message that comes to wait later on the closed line, and has it in view on the open one", async () => {
      await arriveAsync("Alice");
      const closed = [counts(), rows()];
      await pressLineAsync();

      expect([closed, [counts(), rows()]]).toEqual([[["2 waiting from Dan and Alice false"], []], [[], [row("Dan"), row("Alice")]]]);
    });

    it("counts the messages of a separate later line there", async () => {
      feed.own("And this?", 3);
      await feed.receiveAsync();
      feed.reply("That too.", 3);
      await feed.receiveAsync();
      await arriveAsync("Alice");
      const closed = [counts(), rows()];
      await pressLineAsync();

      expect([closed, [counts(), rows()]]).toEqual([[["1 waiting from Dan false", "1 waiting from Alice false"], []], [["1 waiting from Alice false"], [row("Dan")]]]);
    });
  });
});
