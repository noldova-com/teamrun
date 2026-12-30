/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { OwnedText } from "../../../fixtures/owned-text.fixture";
import { PointerPath } from "../../../fixtures/pointer-path.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SentShape } from "../../../fixtures/sent-shape.fixture";
import { StepsPointer } from "../../../fixtures/steps-pointer.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent keeping a sent message's buttons in the pointer's reach", () => {
  const { Completed: ended, Pending: pending, Running: running } = MessageStatus;
  const short = "I will be away.";
  const step = 4;
  const stride = 12;
  const text = (sequence: number, body: string, minute: number): MessageDetail => new MessageDetail(sequence, DetailKind.Text, body, null, OtherChatsFeed.at(minute));
  const pairs: ReadonlyMap<string, (feed: OtherChatsFeed, words: string) => OtherChatsFeed> = new Map([
    ["a reply", (feed, words) => feed.own(words, 1).replyWith([WorkingGroup.tested, text(2, "Enjoy it.", 2)], 2)],
    ["a reply that goes on", (feed, words) => feed.own("Go.", 0).put(1, "m0", [text(0, "I start.", 1), text(1, "I go on.", 5)], ended, 1).steer(words, 3, "m1")],
    ["a line of work", (feed, words) => feed.own("Go.", 0).reply("Done.", 0).own(words, 1).from("Bob", "Any news?", 2).replyWith(LineSteps.timed(LineSteps.ran, 2), 2)],
    ["another sent message", (feed, words) => feed.own(words, 1).own("Back soon.", 2)],
    ["a message that waits", (feed, words) => feed.own("Go.", 0).put(1, "m0", [WorkingGroup.testing], running, 0).own(words, 3).put(3, "m2", [], pending, 3)
      .own("Back soon.", 4).put(5, "m4", [], pending, 4)],
    ["the chat's end", (feed, words) => feed.own("Go.", 0).reply("Done.", 0).own(words, 1)],
    ["the end of a chat whose reply it was sent into", (feed, words) => feed.own("Go.", 0)
      .put(1, "m0", [text(0, "I start.", 1)], ended, 1).steer(words, 3, "m1")]
  ]);
  const cases: readonly SentShape[] = [
    ...[...pairs.keys()].map(t => new SentShape("a short message", t, short)),
    new SentShape("a long message", "a reply", `${short} ${"It takes a while, so go on without me. ".repeat(12).trim()}`),
    new SentShape("a narrow chat", "a reply", short, "320px"),
    new SentShape("larger text", "a reply", short, "900px", "24px")
  ];
  let feed: OtherChatsFeed;
  let pointer: PointerPath;

  const bubble = (): HTMLElement => Required.of(feed.all("nol-message.nol-message-bubble").find(t => t.textContent.includes(short)));
  const partOf = (selector: string): HTMLElement => Required.of(bubble().querySelector<HTMLElement>(selector));
  const footer = (): HTMLElement => partOf(".nol-message-footer");
  const placesOf = (): readonly number[] => feed.all("nol-message, nol-teamrun-work-line").map(t => t.getBoundingClientRect().top);
  const openAsync = async (): Promise<void> => {
    await feed.openAsync();
    await Wait.until(() => expect(feed.all("nol-message.nol-message-bubble .nol-markdown-view").some(t => t.textContent.includes(short))).toBe(true), MarkdownWait.coldImport);
    await feed.view.settleAsync();
  };
  const goDownAsync = async (x: number, from: number, to: number): Promise<readonly string[]> => {
    const lost: string[] = [];
    for (let y = from; y < to + step; y += step) {
      await pointer.toAsync(x, Math.min(y, to));
      if (!bubble().matches(":hover") || !bubble().contains(pointer.hit()))
        lost.push(`${String(Math.round(Math.min(y, to) - footer().getBoundingClientRect().top))}px into the buttons: ${pointer.hit()?.className ?? "nothing"}`);
    }
    return lost;
  };

  const joined = (): OtherChatsFeed => new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).own("Go.", 0).reply("I look.", 1)
    .put(2, "m0", [text(0, "I start.", 2), text(1, "I go on.", 5)], ended, 2).steer(short, 3, "m2").reply("All done.", 6);
  const shown = (): readonly (string | undefined)[] => [...new Set(feed.all(":is(.nol-message-footer, .work-tools) button").filter(t => StepsPointer.isSeen(t))
    .map(t => t.closest<HTMLElement>("[data-message-id]")?.dataset["messageId"]))];
  const pointAtAsync = async (body: string): Promise<void> => {
    const box = Required.of(feed.all(".nol-markdown-paragraph").find(t => t.textContent.trim() === body)).getBoundingClientRect();
    await pointer.toAsync(box.left + Math.min(box.width / 2, 20), box.top + box.height / 2);
  };

  beforeEach(() => {
    pointer = new PointerPath();
  });

  afterEach(async () => {
    await pointer.toAsync(0, 0);
    document.documentElement.style.fontSize = String.empty;
    feed.release();
  });

  it.each(cases)("holds them from the box down to their lower edge and along them, and takes a press on each, in $name before $next", async ({ next, words, width, size }) => {
    document.documentElement.style.fontSize = size;
    feed = Required.of(pairs.get(next))(new OtherChatsFeed(width).set(Resources.showLastTextOnlySetting, false), words);
    await openAsync();
    const places = placesOf();
    const buttons = [...footer().querySelectorAll<HTMLElement>("button")].filter(t => t.checkVisibility());
    const lost: string[] = [];
    const pressed: (Element | null)[] = [];
    for (const button of buttons) {
      const box = partOf(".nol-message-content").getBoundingClientRect();
      const target = button.getBoundingClientRect();
      lost.push(...await goDownAsync(target.left + target.width / 2, box.bottom - 4, target.bottom - 1));
      pressed.push(await pointer.pressAsync());
    }
    const row = footer().getBoundingClientRect();
    for (let x = row.right - 1; x > row.left; x -= stride) {
      await pointer.toAsync(x, row.bottom - 1);
      if (!bubble().contains(pointer.hit()))
        lost.push(`${String(Math.round(row.right - x))}px along the buttons: ${pointer.hit()?.className ?? "nothing"}`);
    }
    await Wait.until(() => expect(getComputedStyle(footer()).opacity).toBe("1"));

    expect(buttons.length).toBeGreaterThan(0);
    expect(lost).toEqual([]);
    expect(pressed).toEqual(buttons);
    expect(placesOf()).toEqual(places);
  });

  it.each(["a reply", "a line of work", "another sent message"])("leaves the pointer to %s below them, and where it covers them while the pointer comes from there", async name => {
    feed = Required.of(pairs.get(name))(new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false), short);
    await openAsync();
    const row = footer().getBoundingClientRect();
    const distances = [1, -2];
    const seen: boolean[] = [];
    for (const distance of distances) {
      await pointer.toAsync(row.left + row.width / 2, row.bottom + distance);
      seen.push(bubble().matches(":hover"));
    }

    expect(seen).toEqual(distances.map(() => false));
  });

  it.each(["a reply", "a line of work", "another sent message"])("leaves the pointer to %s below them after a press on one, once they're hidden again", async name => {
    feed = Required.of(pairs.get(name))(new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false), short);
    await openAsync();
    const copy = partOf(".nol-message-copy");
    const target = copy.getBoundingClientRect();
    const row = footer().getBoundingClientRect();
    await goDownAsync(target.left + target.width / 2, partOf(".nol-message-content").getBoundingClientRect().bottom - 4, target.top + target.height / 2);
    const pressed = await pointer.pressAsync();
    await pointer.toAsync(target.left + target.width / 2, row.bottom + 4);
    await Wait.until(() => expect(getComputedStyle(footer()).opacity).toBe("0"));
    await pointer.toAsync(target.left + target.width / 2, row.bottom - 2);

    expect([pressed, document.activeElement]).toEqual([copy, copy]);
    expect([bubble().matches(":hover"), bubble().contains(pointer.hit())]).toEqual([false, false]);
  });

  it("shows only the buttons of the message under the pointer when one stands inside a reply that shares its buttons with the replies around it", async () => {
    feed = joined();
    await openAsync();
    const seen: unknown[] = [];
    const texts = [new OwnedText("I look.", "m1"), new OwnedText("I start.", "m1"), new OwnedText(short, "m3"), new OwnedText("I go on.", "m2"), new OwnedText("All done.", "m2"),
      new OwnedText(short, "m3")];
    for (const { text: body, owner } of texts) {
      await pointAtAsync(body);
      await feed.view.settleAsync();
      await Wait.until(() => expect(shown()).toEqual([owner]));
      seen.push(shown());
    }
    const copy = partOf(".nol-message-copy").getBoundingClientRect();
    for (let y = partOf(".nol-message-content").getBoundingClientRect().bottom - 4; y < copy.bottom; y += step) {
      await pointer.toAsync(copy.left + copy.width / 2, y);
      await feed.view.settleAsync();
      seen.push(shown());
    }

    expect(seen.slice(6).length).toBeGreaterThan(5);
    expect(seen.slice(6).filter(t => String(t) !== "m3")).toEqual([]);
  });

  it.each(["All done.", "I look."])("hides the buttons beside \"%s\" once the pointer goes on to another message, after a press on one", async body => {
    feed = joined();
    await openAsync();
    await pointAtAsync(body);
    const owner = body === "I look." ? "m1" : "m2";
    await Wait.until(() => expect(shown()).toEqual([owner]));
    const copy = Required.of(feed.all(".nol-message-copy").find(t => StepsPointer.isSeen(t)));
    const place = copy.getBoundingClientRect();
    await pointer.toAsync(place.left + place.width / 2, place.top + place.height / 2);
    const pressed = await pointer.pressAsync();
    await pointAtAsync(short);

    expect([pressed, document.activeElement]).toEqual([copy, copy]);
    await Wait.until(() => expect(shown()).toEqual(["m3"]));
  });

  it("holds them over the head of an opened line of work", async () => {
    feed = Required.of(pairs.get("a line of work"))(new OtherChatsFeed("320px").set(Resources.showLastTextOnlySetting, false), short);
    await openAsync();
    await feed.clickAsync(".work-open");
    const target = partOf(".nol-message-copy").getBoundingClientRect();
    const lost = await goDownAsync(target.left + target.width / 2, partOf(".nol-message-content").getBoundingClientRect().bottom - 4, target.bottom - 1);

    expect([lost, await pointer.pressAsync()]).toEqual([[], partOf(".nol-message-copy")]);
  });

  it("keeps everything in the rows under the list's own button to the latest message", async () => {
    feed = new OtherChatsFeed().own(short, 1);
    await openAsync();

    expect(getComputedStyle(Required.of(feed.all(".nol-virtual-list-rows")[0])).isolation).toBe("isolate");
  });
});
