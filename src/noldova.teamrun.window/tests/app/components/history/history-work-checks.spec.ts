/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { EventName, MessageStatus, MethodName, WorkCheck, WorkCheckChanges, WorkChecksPayload, WorkCheckState } from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { ClockService } from "../../../../src/app/services/clock.service";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { JoinedFiles } from "../../../fixtures/joined-files.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with the checks of replies' work", () => {
  const edit = JoinedFiles.edit("a.ts", "@@ -1 +1 @@\n-one\n+two\n");
  const later = JoinedFiles.edit("b.ts", "new\n", "add");
  let feed: OtherChatsFeed;
  let joined: JoinedFiles;

  beforeEach(() => {
    feed = new OtherChatsFeed().own("Fix the link.", 0);
    joined = new JoinedFiles(feed);
    feed.context.answer(MethodName.WorkCheckList, () => new WorkChecksPayload("c1", [], true).toJson());
  });

  afterEach(() => {
    vi.restoreAllMocks();
    feed.release();
  });

  const checkOf = (messageId: string): WorkCheck =>
    new WorkCheck("c1", messageId, "ben", "Ben", "Codex", "Lead", WorkCheckState.Done, SampleData.timestamp);
  const shown = (): readonly string[] => feed.all("nol-teamrun-work-check").map(t => [
    t.closest<HTMLElement>("[data-message-id]")?.dataset["messageId"], Object.isNull(t.querySelector("nol-checked-card")) ? t.textContent.trim() : "card"
  ].join(" "));
  const tellAsync = async (checks: readonly WorkCheck[], isOffered: boolean): Promise<void> => {
    feed.context.emit(EventName.WorkChecksChanged, new WorkChecksPayload("c1", checks, isOffered).toJson());
    await feed.view.settleAsync();
  };

  it("offers a check under each finished reply that changed files, and under no other", async () => {
    joined.reply("I fixed it.", 1, edit);
    feed.own("Is it live?", 2).reply("It is.", 3).own("Now the other.", 4).replyWith([later, JoinedFiles.said("I look.")], 5, MessageStatus.Running);
    await feed.openAsync();
    await Wait.until(() => expect(shown()).toEqual(["m1 Have it checked"]));

    await tellAsync([], false);

    expect(shown()).toEqual(["m1 "]);
    expect(feed.all("nol-teamrun-work-check").map(t => t.getBoundingClientRect().height)).toEqual([0]);
  });

  it("offers one check for replies that share a files card, from the first that changed files on, and keeps its card there", async () => {
    joined.reply("I looked.", 1).reply("I fixed it.", 2, edit).reply("I added a file.", 3, later).reply("All done.", 4);
    feed.context.answer(MethodName.WorkCheckRead, () => new DeferredResponse().promise);
    await feed.openAsync();
    await Wait.until(() => expect(shown()).toEqual(["m4 Have it checked"]));
    await feed.clickAsync("nol-teamrun-work-check button");
    const asked = feed.context.requests.filter(t => t.method.endsWith("workCheckRead")).map(t => t.parameters);

    await tellAsync([checkOf("m3")], true);

    expect(asked).toEqual([{ messageId: "m2" }]);
    expect(shown()).toEqual(["m4 card"]);
  });

  it.each([
    { what: "button", checks: [], isThere: "m1 Have it checked" }, { what: "card", checks: [checkOf("m1")], isThere: "m1 card" }
  ])("first shows a chat with its $what, so no row moves when the list of checks comes late", async ({ checks, isThere }) => {
    const late = new DeferredResponse();
    const wait = vi.spyOn(ClockService.prototype, "after").mockReturnValue(() => undefined);
    feed.context.answer(MethodName.WorkCheckList, () => late.promise);
    joined.reply("I fixed it.", 1, edit);
    feed.own("Is it live?", 2);
    const tops = (): readonly number[] => feed.all("[data-message-id]").map(t => Math.round(t.getBoundingClientRect().top));
    const opening = feed.openAsync();
    await Wait.until(() => expect(wait).toHaveBeenCalledWith(Resources.checksReadPatienceMilliseconds, expect.anything()));
    await feed.view.fixture().whenStable();
    expect(tops()).toEqual([]);

    late.resolve(new WorkChecksPayload("c1", checks, true).toJson());
    await opening;
    const first = tops();
    expect([first.length > 1, shown()]).toEqual([true, [isThere]]);
    await tellAsync(checks, true);

    expect(tops()).toEqual(first);
  });

  it("opens a chat without asking for a checked file, then asks for the cards in view alone, and moves no row when the answer comes", async () => {
    const late = new DeferredResponse();
    const drawn: string[] = [];
    const asked = (): readonly JsonValue[] => feed.context.allParametersOf(MethodName.WorkCheckChanges);
    const tops = (): readonly number[] => feed.all("[data-message-id], nol-checked-card .row, nol-checked-card button")
      .map(t => Math.round(t.getBoundingClientRect().top * 10));
    joined.reply("I fixed it.", 1, edit);
    feed.own("Go.", 2).reply("A long answer. ".repeat(600), 3).own("Now the other.", 4);
    joined.reply("I added a file.", 5, later);
    feed.view.element().style.height = "400px";
    feed.context.answer(MethodName.WorkCheckList, () => new WorkChecksPayload("c1", [checkOf("m1"), checkOf("m5")], true).toJson());
    feed.context.answer(MethodName.WorkCheckChanges, () => {
      drawn.push(shown().join());
      return late.promise;
    });
    await feed.openAsync();
    await Wait.until(() => expect(asked()).toEqual([{ messageId: "m5" }]));
    const first = tops();
    expect(new Set(feed.all("nol-checked-card .since").map(t => t.textContent.trim()))).toEqual(new Set([""]));

    late.resolve(new WorkCheckChanges("m5", SampleData.timestamp, ["b.ts"], "k1").toJson());
    await Wait.until(() => expect(feed.all("nol-checked-card .since").at(-1)?.textContent).toContain("1 file changed since"));
    await feed.view.settleAsync();

    expect(tops()).toEqual(first);
    expect([asked(), drawn]).toEqual([[{ messageId: "m5" }], [expect.stringContaining("m5 card")]]);
  });

  it.each([true, false])("keeps an open field with its words, and takes no focus, when the row comes back after the chat was left: %s", async isChatLeft => {
    joined.reply("I fixed it.", 1, edit);
    feed.own("Go.", 2).reply("A long answer. ".repeat(600), 3).own("On.", 4).reply("A long answer. ".repeat(600), 5);
    feed.view.element().style.height = "200px";
    feed.context.answer(MethodName.WorkCheckList, () => new WorkChecksPayload("c1", [checkOf("m1")], true).toJson());
    const fields = (): readonly HTMLTextAreaElement[] => feed.all("nol-checked-card textarea").filter(t => t instanceof HTMLTextAreaElement);
    const showAsync = async (): Promise<void> => {
      await feed.scrollByAsync(-Required.of(feed.view.viewport()).scrollHeight);
      await Wait.until(() => expect(shown()).toEqual(["m1 card"]));
    };
    await feed.openAsync();
    await showAsync();
    Required.of(feed.all("nol-checked-card button").find(t => t.textContent.trim() === "Send back")).click();
    await feed.view.settleAsync();
    const field = Required.of(fields()[0]);
    field.value = "Keep the total.";
    field.dispatchEvent(new Event("input"));
    Required.of(feed.view.viewport()).focus();

    if (isChatLeft)
      await feed.reopenAsync();
    else {
      const viewport = Required.of(feed.view.viewport());
      viewport.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
      viewport.scrollTop = viewport.scrollHeight;
      viewport.dispatchEvent(new Event("scroll"));
      await feed.view.settleAsync();
      await Wait.until(() => expect(feed.messageIds()).not.toContain("m1"));
    }
    await showAsync();

    expect(fields().map(t => t.value)).toEqual(["Keep the total."]);
    expect(document.activeElement).not.toBe(fields()[0]);
  });

  it("reads no list again on the window's focus once the chats were let go of", async () => {
    joined.reply("I fixed it.", 1, edit);
    await feed.openAsync();
    window.dispatchEvent(new Event("focus"));
    const asked = feed.context.count(MethodName.WorkCheckList);

    feed.release();
    window.dispatchEvent(new Event("focus"));

    expect(asked).toBeGreaterThan(1);
    expect(feed.context.count(MethodName.WorkCheckList)).toBe(asked);
  });

  it("opens the whole list of files when the card is asked for the change", async () => {
    joined.reply("I fixed it.", 1, ...["a", "b", "c", "d", "e", "f", "g", "h"].map((t, i) => JoinedFiles.edit(`${t}.ts`, "new\n", "add", i)));
    feed.context.answer(MethodName.WorkCheckList, () => new WorkChecksPayload("c1", [checkOf("m1")], true).toJson());
    await feed.openAsync();
    await Wait.until(() => expect(shown()).toEqual(["m1 card"]));

    feed.all("nol-checked-card button").find(t => t.textContent.trim() === "Show the change")?.click();
    await feed.view.settleAsync();

    expect(joined.files).toHaveLength(8);
  });
});
