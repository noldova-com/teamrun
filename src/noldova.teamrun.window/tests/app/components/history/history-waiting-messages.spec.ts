/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageStatus } from "@noldova/teamrun.protocol";

import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartShifts } from "../../../fixtures/part-shifts.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { WatchedPart } from "../../../fixtures/watched-part.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent with messages that wait for their turn in several places", () => {
  const button = ":is(.work-waiting, .line-waiting)";
  const places: ReadonlyMap<string, readonly [string, number]> = new Map([["a chat that fits the view", ["1200px", 0]], ["a chat that scrolls", ["400px", 8]]]);
  let feed: OtherChatsFeed;
  let next: number;

  beforeEach(() => {
    feed = new OtherChatsFeed();
    next = 0;
  });

  afterEach(() => feed.release());

  const add = (count: number, change: () => unknown): void => {
    change();
    next += count;
  };
  const answered = (text: string): void => add(2, () => feed.own(text, 0).reply(`${text} Done.`, 0));
  const waitingLine = (name: string, count: number): void => {
    add(1, () => feed.from(name, `${name} reports.`, 1));
    for (let index = 0; index < count; index++)
      add(2, () => feed.from(name, `${name} asks ${String(index)}.`, 2).put(next + 1, `m${String(next)}`, [], MessageStatus.Pending, 2));
  };
  const start = (place: string): void => {
    const [height, earlier] = Required.of(places.get(place));
    feed.view.element().style.height = height;
    for (let index = 0; index < earlier; index++)
      answered(`Earlier ${String(index)}.`);
  };
  const removed = (): readonly string[] => feed.all(".work-entry").filter(t => !Object.isNull(t.querySelector(".work-remove"))).map(t => t.querySelector(".work-text")?.textContent.trim() ?? String.empty);
  const states = (): readonly string[] => feed.all(button).map(t => `${t.textContent.trim()} ${String(t.getAttribute("aria-expanded"))}`);
  const pressAsync = (index: number): Promise<readonly string[]> => {
    const pressed = Required.of(feed.all(button)[index]);
    const above = feed.all("nol-teamrun-history-message, nol-teamrun-work-line, .work-open").filter(t => t.getBoundingClientRect().top <= pressed.getBoundingClientRect().top);
    return PartShifts.inWindowAsync([new WatchedPart("button", () => feed.all(button)[index]),
      ...above.map((t, at) => new WatchedPart(`row ${String(at)}`, () => t))], () => feed.clickAsync(button, index));
  };
  const still = (shifts: readonly string[]): readonly string[] => shifts.filter(t => !t.endsWith(" 0 px"));

  describe.each([...places.keys()])("in %s", place => {
    it("opens and closes only the messages of the pressed line, and moves nothing above the button", async () => {
      start(place);
      waitingLine("Bob", 2);
      answered("Build it.");
      waitingLine("Carol", 3);
      await feed.openAsync();
      await feed.scrollToEndAsync();
      const [bob, carol] = ["2 waiting from Bob", "3 waiting from Carol"];
      const seen = [states()];
      const shifts: string[] = [];
      const opened: (readonly string[])[] = [];
      for (const index of [1, 0, 1, 0]) {
        shifts.push(...still(await pressAsync(index)));
        seen.push(states());
        opened.push(removed().map(t => t.includes("Bob") ? "Bob" : "Carol"));
      }

      expect(seen).toEqual([[`${bob} false`, `${carol} false`], [`${bob} false`, `${carol} true`], [`${bob} true`, `${carol} true`],
        [`${bob} true`, `${carol} false`], [`${bob} false`, `${carol} false`]]);
      expect(opened).toEqual([["Carol", "Carol", "Carol"], ["Bob", "Bob", "Carol", "Carol", "Carol"], ["Bob", "Bob"], []]);
      expect(shifts).toEqual([]);
    });

    it.each([true, false])("opens from a working reply's name row only the messages that wait after it, with only the last text shown: %s", async isLastTextOnly => {
      feed.set(Resources.showLastTextOnlySetting, isLastTextOnly);
      start(place);
      waitingLine("Bob", 6);
      add(2, () => feed.own("Build it.", 3).put(next + 1, `m${String(next)}`, [WorkingGroup.testing], MessageStatus.Running, 3));
      add(2, () => feed.from("Carol", "Carol asks.", 4).put(next + 1, `m${String(next)}`, [], MessageStatus.Pending, 4));
      await feed.openAsync();
      await feed.scrollToEndAsync();
      const before = states();
      const shifts = [...still(await pressAsync(1))];
      const opened = [states(), removed().length];
      shifts.push(...still(await pressAsync(1)));

      expect([before, opened, states(), removed().length]).toEqual([["6 waiting from Bob false", "1 waiting from Carol false"], [["6 waiting from Bob false", "1 waiting from Carol true"], 1],
        ["6 waiting from Bob false", "1 waiting from Carol false"], 0]);
      expect(shifts).toEqual([]);
    });
  });

  it("keeps the open messages open, a new one too, as the reply they wait for ends and the first of them starts", async () => {
    add(2, () => feed.own("Build it.", 0).put(1, "m0", [WorkingGroup.testing], MessageStatus.Running, 0));
    add(2, () => feed.from("Carol", "Carol asks.", 1).put(3, "m2", [], MessageStatus.Pending, 1));
    await feed.openAsync();
    await feed.clickAsync(button);
    const shown = [removed().length];
    feed.from("Bob", "Bob asks.", 2);
    await feed.receiveAsync();
    await feed.putAsync(5, "m4", [], MessageStatus.Pending, 2);
    shown.push(removed().length);
    await feed.putAsync(1, "m0", WorkingGroup.answered(1), MessageStatus.Completed, 0);
    await feed.putAsync(3, "m2", [], MessageStatus.Running, 3);
    shown.push(removed().length);

    expect([shown, states()]).toEqual([[1, 2, 1], ["1 waiting from Bob true"]]);
  });
});
