/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TestContext } from "vitest";

import { Resources } from "../../../../src/resources";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { RestyledElements } from "../../../fixtures/restyled-elements.fixture";

describe("HistoryComponent restyling the rows it draws", () => {
  const prepare = (messages: number, height: string, { onTestFinished }: TestContext): [OtherChatsFeed, RestyledElements] => {
    const feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["ok"]);
    onTestFinished(() => feed.release());
    const restyled = new RestyledElements("nol-virtual-list");
    onTestFinished(() => restyled.release());
    for (let index = 0; index < messages; index++)
      feed.own("Text.", 0);
    feed.view.element().style.height = height;
    return [feed, restyled];
  };

  const watchAsync = async (messages: number, height: string, context: TestContext): Promise<[OtherChatsFeed, RestyledElements]> => {
    const [feed, restyled] = prepare(messages, height, context);
    await feed.openAsync();
    context.signal.throwIfAborted();
    restyled.watch();
    return [feed, restyled];
  };

  const inside = (parts: readonly HTMLElement[], selector: string): HTMLElement[] => parts.flatMap(t => [...t.querySelectorAll<HTMLElement>(selector)]);

  const watchOpeningAsync = async (messages: number, drawing: number, selector: string,
    context: TestContext): Promise<[number, HTMLElement[], RestyledElements]> => {
    const [feed, restyled] = prepare(messages, "2000px", context);
    let rows: HTMLElement[] = [];
    let elements: HTMLElement[] = [];
    let drawings = 0;
    const observer = new MutationObserver(() => {
      const drawn = feed.all(".nol-virtual-list-slot");
      if (drawings === drawing || drawn.length === rows.length)
        return;
      rows = drawn;
      drawings++;
      if (drawings < drawing)
        return;
      elements = inside(rows, selector);
      restyled.watch();
    });
    context.onTestFinished(() => observer.disconnect());
    observer.observe(feed.view.element(), { childList: true, subtree: true });
    await feed.openAsync();
    context.signal.throwIfAborted();
    observer.disconnect();
    expect(drawings).toBe(drawing);
    expect(feed.all(".nol-virtual-list-slot").length).toBeGreaterThan(rows.length);
    expect(rows.every(t => t.isConnected)).toBe(true);
    return [rows.length, elements, restyled];
  };

  const countRows = (feed: OtherChatsFeed): number => feed.all("nol-teamrun-history-message").length;

  const countReplaced = (elements: readonly HTMLElement[]): number => elements.filter(t => !t.isConnected).length;

  const countRestyled = (restyled: RestyledElements, elements: readonly HTMLElement[]): number => {
    const changed = Required.of(elements.find(t => t.isConnected));
    changed.style.order = "1";
    const found = new Set(restyled.found());
    expect(found.has(changed)).toBe(true);
    return elements.filter(t => t !== changed && found.has(t)).length;
  };

  it.for([60, 240])("renews at most as many elements in its first texts as there are texts while a chat of %s messages opens", async (messages, context) => {
    const [rows, inTexts, restyled] = await watchOpeningAsync(messages, 1, ".nol-message-content *", context);

    expect(countReplaced(inTexts)).toBeLessThanOrEqual(rows);
    expect(countRestyled(restyled, inTexts)).toBeLessThanOrEqual(rows);
  });

  it.for([60, 240])("restyles fewer elements in its first two drawings than they have rows while a chat of %s messages opens", async (messages, context) => {
    const [rows, inRows, restyled] = await watchOpeningAsync(messages, 2, "*", context);

    expect(countReplaced(inRows)).toBe(0);
    expect(countRestyled(restyled, inRows)).toBeLessThan(rows);
  });

  it.for([60, 240])("restyles fewer elements in its kept rows' texts than it keeps rows while a chat of %s messages draws more", async (messages, context) => {
    const [feed, restyled] = await watchAsync(messages, "600px", context);
    const rows = new Map<HTMLElement, HTMLElement[]>(feed.all(".nol-virtual-list-slot").map(t => [t, inside([t], ".nol-message-content *")]));
    expect(rows.size).toBeLessThan(30);
    expect([...rows.values()].every(t => t.length > 0)).toBe(true);

    feed.view.element().style.height = "3000px";
    await feed.view.settleAsync();
    context.signal.throwIfAborted();
    const kept = [...rows].filter(([row]) => row.isConnected);
    const inTexts = kept.flatMap(([, texts]) => texts);

    expect(countRows(feed)).toBeGreaterThan(40);
    expect(kept.length).toBeGreaterThan(rows.size / 2);
    expect(countReplaced(inTexts)).toBe(0);
    expect(countRestyled(restyled, inTexts)).toBeLessThan(kept.length);
  });

  it("restyles of what it has drawn only the row whose style changes when another comes after the last one", async context => {
    const [feed, restyled] = await watchAsync(60, "3000px", context);
    expect(countRows(feed)).toBeGreaterThan(40);

    const slot = Required.of(feed.all(".nol-virtual-list-slot").at(-1));
    slot.after(document.importNode(slot, true));
    slot.style.order = "1";

    expect(restyled.found().map(t => t.className)).toEqual([slot.className]);
  });
});
