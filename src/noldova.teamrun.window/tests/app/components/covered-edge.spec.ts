/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import {
  BackgroundTask, BackgroundTaskStatus, DetailKind, MessageDetail, MessageStatus, MethodName, SubAgent, SubAgentStatus
} from "@noldova/teamrun.protocol";
import { page, userEvent } from "vitest/browser";

import "@noldova/context.core";
import { DialogService } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { ScratchDialogComponent } from "../../../src/app/components/scratch-dialog/scratch-dialog.component";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { Resources } from "../../../src/resources";
import { CoveredEdge } from "../../fixtures/covered-edge.fixture";
import { EmulatedMediaFixture } from "../../fixtures/emulated-media.fixture";
import { LineSteps } from "../../fixtures/line-steps.fixture";
import { OtherChatsFeed } from "../../fixtures/other-chats-feed.fixture";
import { PaintedPixels } from "../../fixtures/painted-pixels.fixture";
import { PartReads } from "../../fixtures/part-reads.fixture";
import { Required } from "../../fixtures/required.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { ScratchChat } from "../../fixtures/scratch-chat.fixture";
import { ScratchDialogPart } from "../../fixtures/scratch-dialog-part.fixture";
import { Wait } from "../../fixtures/wait.fixture";
import { WaitingMessagesFixture } from "../../fixtures/waiting-messages.fixture";

describe("Rows that stay in place while a list scrolls", () => {
  const viewport = { width: innerWidth, height: innerHeight };

  beforeEach(() => page.viewport(1100, 700));

  afterEach(async () => {
    CoveredEdge.unfade();
    await EmulatedMediaFixture.resetAsync();
    await page.viewport(viewport.width, viewport.height);
  });

  it("show nothing of a scratch folder's items above the list's heading", async () => {
    const chat = new ScratchChat();
    chat.items = Array.from({ length: 40 }, (_, index) => ScratchChat.file(`file-${index}.txt`, 1000 + index));
    const context = SampleData.createContext();
    chat.answerOn(context);
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    const dialog = TestBed.inject(DialogService).open(ScratchDialogComponent, ".nol-teamrun-cancel");
    try {
      for (const [name, value] of Object.entries({ context, store, conversationId: "c1" }))
        dialog.componentRef?.setInput(name, value);
      await ScratchDialogPart.countedAsync();
      const list = PartReads.one(ScratchDialogPart.element(), ".nol-teamrun-scratch-list");
      list.scrollTop = 205;

      const frame = PartReads.one(ScratchDialogPart.element(), ".nol-teamrun-scratch-frame");
      CoveredEdge.expectClearOfScrollbar(frame, list);
      await CoveredEdge.expectTopAsync(list, frame, ".nol-teamrun-scratch-list, .nol-teamrun-scratch-list *");
    }
    finally {
      dialog.close();
      ChatStoreService.release(context);
    }
  });

  it("show nothing of the waiting messages under the strip at their end", async () => {
    const context = SampleData.createContext();
    const list = new WaitingMessagesFixture(context);
    try {
      await list.renderAsync();
      await list.listAsync("c1", ...Array.from({ length: 30 }, (_, index) => WaitingMessagesFixture.waiting(`w${index}`, `Message ${index}`)));
      const section = Required.of(list.section);
      section.scrollTop = 206;

      await CoveredEdge.expectBottomAsync(section, section, ".nol-teamrun-waiting-row");
    }
    finally {
      ChatStoreService.release(context);
    }
  });

  it("cut the waiting messages at the strip at their end in a see-through window, and show the last one whole once it is reached", async () => {
    const context = SampleData.createContext();
    const list = new WaitingMessagesFixture(context);
    try {
      CoveredEdge.fade();
      await list.renderAsync();
      await list.listAsync("c1", ...Array.from({ length: 30 }, (_, index) => WaitingMessagesFixture.waiting(`w${index}`, `Message ${index}`)));
      const section = Required.of(list.section);
      const strip = getComputedStyle(section, "::after");
      section.scrollTop = 206;

      await Wait.until(() => expect([strip.visibility, strip.backgroundColor]).toEqual(["visible", "rgba(0, 0, 0, 0)"]));
      const depth = Math.floor(Number.parseFloat(strip.height)) - 3;
      expect(depth).toBeGreaterThan(20);
      await CoveredEdge.expectBottomAsync(section, section, ".nol-teamrun-waiting-row", depth);

      CoveredEdge.fade();
      section.scrollTop = section.scrollHeight;
      const rows = PartReads.one(section, ".nol-teamrun-waiting-list");
      await Wait.until(() => expect([strip.visibility, getComputedStyle(rows).clipPath]).toEqual(["hidden", "none"]));
    }
    finally {
      ChatStoreService.release(context);
    }
  });

  describe("in the chat, with an opened line", () => {
    let feed: OtherChatsFeed;

    afterEach(() => {
      TestBed.resetTestingModule();
      feed.release();
    });

    const openAsync = async (): Promise<void> => {
      feed.view.element().style.height = "300px";
      for (let index = 0; index < 15; index++)
        feed.from(index % 2 === 0 ? "Bob" : "Alice", `Update ${index + 1}.`, 1 + index).replyWith(LineSteps.timed(LineSteps.ran, 1 + index), 1 + index);
      feed.reply("Here is the summary.", 20);
      await feed.openAsync();
      await feed.clickAsync(".work-open");
      await feed.readAsync(".work-entry", 12, 10);
    };

    it("cover the list's outermost pixels from outside it", async () => {
      feed = new OtherChatsFeed().own("Collect the updates.", 0);
      await openAsync();
      Required.of(feed.all("nol-teamrun-work-line")[0]).classList.add("in-run");
      const viewport = Required.of(feed.view.viewport());

      CoveredEdge.expectClearOfScrollbar(Required.of(viewport.parentElement), viewport);
      await CoveredEdge.expectTopAsync(viewport, feed.view.element(), ".nol-virtual-list-viewport, .nol-virtual-list-viewport *");
    });

    for (const colors of ["none", "active"])
      it(`show nothing of the line's steps above its name right under another line (forced colors: ${colors})`, async () => {
        await EmulatedMediaFixture.emulateAsync("forced-colors", colors);
        feed = new OtherChatsFeed().own("Collect the updates.", 0).woken(["Bob"], 0, ["Bob's answer was cut."]);
        await openAsync();

        expect(feed.all("nol-teamrun-work-line.after-line.opened")).toHaveLength(1);
        await CoveredEdge.expectTopAsync(Required.of(feed.view.viewport()), feed.view.element(), ".work-entry, .work-entries, .work-row", 6);
      });

    it("cut the list's rows at its edge in a see-through window, and nothing of its scrollbar", async () => {
      CoveredEdge.fade();
      feed = new OtherChatsFeed().own("Collect the updates.", 0);
      await openAsync();
      const viewport = Required.of(feed.view.viewport());
      const list = Required.of(viewport.parentElement);

      expect(getComputedStyle(list, "::after").backgroundColor).toBe("rgba(0, 0, 0, 0)");
      CoveredEdge.expectClearOfScrollbar(list, viewport);
      await CoveredEdge.expectTopAsync(viewport, feed.view.element(), ".nol-virtual-list-viewport, .nol-virtual-list-viewport *");
    });

    it("cut the line's steps under its name in a see-through window, and show them whole while nothing is scrolled", async () => {
      CoveredEdge.fade();
      feed = new OtherChatsFeed().own("Collect the updates.", 0).woken(["Bob"], 0, ["Bob's answer was cut."]);
      await openAsync();
      const viewport = Required.of(feed.view.viewport());
      const line = Required.of(feed.all("nol-teamrun-work-line.opened")[0]);
      const entries = PartReads.one(line, ".work-entries");
      const name = PartReads.one(line, ".work-head");
      const depth = Math.floor(name.getBoundingClientRect().bottom - viewport.getBoundingClientRect().top);

      expect(getComputedStyle(line, "::before").backgroundColor).toBe("rgba(0, 0, 0, 0)");
      expect(depth).toBeGreaterThan(15);
      await CoveredEdge.expectTopAsync(viewport, feed.view.element(), ".work-entry, .work-entries, .work-row", depth);

      CoveredEdge.fade();
      await Wait.until(() => {
        const box = entries.getBoundingClientRect();
        const cut = Number.parseFloat(getComputedStyle(entries).clipPath.replace("inset(", "")) / 100;
        const edge = box.top + box.height * cut - viewport.getBoundingClientRect().top;
        expect(edge).toBeGreaterThanOrEqual(depth);
        expect(edge).toBeLessThan(depth + 8);
      });
      await feed.scrollByAsync(-viewport.scrollTop);
      expect(viewport.scrollTop).toBe(0);
      await Wait.until(() => expect(getComputedStyle(entries).clipPath).toBe("none"));
      expect(entries.getBoundingClientRect().top).toBeGreaterThanOrEqual(name.getBoundingClientRect().bottom);
    });

    const agent = new MessageDetail(9, DetailKind.SubAgent, "Search the code",
      new SubAgent("a1", "Explore", "Search the code", null, SubAgentStatus.Running, true, null, null, null).toJson(), OtherChatsFeed.at(16));
    it.each([
      { layout: "one task beside the name", width: "60rem", tasks: 1, agents: [], rows: 1 },
      { layout: "a task and an agent beside the name", width: "60rem", tasks: 1, agents: [agent], rows: 1 },
      { layout: "a task and an agent below the name", width: "38rem", tasks: 1, agents: [agent], rows: 2 },
      { layout: "one task below the name", width: "26rem", tasks: 1, agents: [], rows: 2 },
      { layout: "a step below the time", width: "300px", tasks: 0, agents: [], rows: 2 },
      { layout: "a waiting message, a task and an agent wrapped below the name", width: "200px", tasks: 1, agents: [agent], rows: 3 }
    ])("cut a working line's steps under everything pinned in a see-through window: $layout", async ({ width, tasks, agents, rows }) => {
      CoveredEdge.fade();
      feed = new OtherChatsFeed(width).set(Resources.emptyRepliesSetting, ["."]).own("Collect the updates.", 0);
      if (tasks === 0)
        feed.set(Resources.showLastTextOnlySetting, false).reply("I'll collect them.", 0);
      feed.view.element().style.height = "300px";
      for (let index = 0; index < 30; index++)
        feed.from(index % 2 === 0 ? "Bob" : "Alice", `Update ${index + 1}.`, 1).reply(".", 1);
      feed.from("Bob", "The last update.", 16).replyWith([...LineSteps.timed(LineSteps.ran, 16), ...agents], 16, MessageStatus.Running);
      const reply = feed.messageAt(feed.count() - 1).id;
      if (rows > 2)
        feed.from("Carol", "One more.", 17).put(feed.count(), `m${feed.count() - 1}`, [], MessageStatus.Pending, 17);
      const running = new BackgroundTask("b1", "c1", reply, "codex", "npm test", BackgroundTaskStatus.Running, null, SampleData.timestamp, null, "");
      feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running].slice(0, tasks)));
      await feed.openAsync();
      await feed.passAsync(17 * Resources.minuteMilliseconds + 40_000);
      await feed.clickAsync(".work-open");
      await feed.readAsync(".work-entry", 12, 10);
      const viewport = Required.of(feed.view.viewport());
      const line = Required.of(feed.all("nol-teamrun-work-line.opened")[0]);
      const entries = PartReads.one(line, ".work-entries");
      const boxOf = (selector: string): DOMRect => PartReads.one(line, selector).getBoundingClientRect();
      const lineHeight = AppearanceFixture.measureLook("line-label");
      const isWrapped = (): boolean => boxOf(".work-live").height > lineHeight * 1.5;
      await Wait.until(() => {
        const [head, live] = [boxOf(".work-head"), boxOf(".work-live")];
        expect([feed.shownTexts("nol-teamrun-work-line .nol-chip").length, live.top >= head.bottom - 1, isWrapped()]).toEqual([tasks, rows > 1, rows > 2]);
      });
      const depth = Math.floor(Math.max(boxOf(".work-head").bottom, boxOf(".work-live").bottom) - viewport.getBoundingClientRect().top);

      expect(depth).toBeGreaterThan(rows * lineHeight - 1);
      await Wait.until(() => {
        const box = entries.getBoundingClientRect();
        const cut = Number.parseFloat(getComputedStyle(entries).clipPath.replace("inset(", "")) / 100;
        const edge = box.top + box.height * cut - viewport.getBoundingClientRect().top;
        expect(edge).toBeGreaterThanOrEqual(depth);
        expect(edge).toBeLessThan(depth + 8);
      });
      await CoveredEdge.expectTopAsync(viewport, feed.view.element(), ".work-entry, .work-entries, .work-row", depth);
    });

    it("cover nothing of the line above while nothing is scrolled", async () => {
      feed = new OtherChatsFeed().own("Collect the updates.", 0).woken(["Bob"], 0, ["Bob's answer was cut."])
        .from("Bob", "It passes.", 1).replyWith(LineSteps.timed(LineSteps.ran, 1), 1).reply("Here is the summary.", 2);
      await feed.openAsync();
      const above = Required.of(feed.all("nol-teamrun-reply-line")[0]);
      above.style.background = "rgb(255, 0, 0)";
      const height = Math.floor(above.getBoundingClientRect().height);
      const shown = await PaintedPixels.reddishAtEdgeAsync(above, true, height);

      await feed.clickAsync(".work-open");

      const line = Required.of(feed.all("nol-teamrun-work-line.after-line.opened")[0]);
      expect(line.getBoundingClientRect().top).toBeCloseTo(above.getBoundingClientRect().bottom, 0);
      expect(shown).toBeGreaterThan(0);
      expect(await PaintedPixels.reddishAtEdgeAsync(above, true, height)).toBe(shown);
    });

    for (const colors of ["none", "active"])
      it(`show the whole outline of a focused list (forced colors: ${colors})`, async () => {
        await EmulatedMediaFixture.emulateAsync("forced-colors", colors);
        feed = new OtherChatsFeed().own("Collect the updates.", 0).reply("Here is the summary.", 1);
        await feed.openAsync();
        const viewport = Required.of(feed.view.viewport());
        const unfocused = await PaintedPixels.sideColorsAsync(viewport);
        await userEvent.keyboard("{Shift}");
        viewport.focus();

        const outline = await PaintedPixels.sideColorsAsync(viewport);
        expect(outline).toEqual(outline.map(() => outline[3]));
        expect(outline.filter((t, index) => t === unfocused[index])).toEqual([]);
      });
  });
});
