/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import { page } from "vitest/browser";

import "@noldova/context.core";
import { DialogService } from "@noldova/ui.components.angular";

import { ScratchDialogComponent } from "../../../src/app/components/scratch-dialog/scratch-dialog.component";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { CoveredEdge } from "../../fixtures/covered-edge.fixture";
import { EmulatedMediaFixture } from "../../fixtures/emulated-media.fixture";
import { LineSteps } from "../../fixtures/line-steps.fixture";
import { OtherChatsFeed } from "../../fixtures/other-chats-feed.fixture";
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

  describe("in the chat, with an opened line", () => {
    const openAsync = async (place: string): Promise<OtherChatsFeed> => {
      const feed = new OtherChatsFeed();
      feed.view.element().style.height = "500px";
      feed.own("Collect the updates.", 0);
      for (let index = 0; index < 40; index++)
        feed.from(index % 2 === 0 ? "Bob" : "Alice", `Update ${index + 1}.`, 1 + index).replyWith(LineSteps.timed(LineSteps.ran, 1 + index), 1 + index);
      feed.reply("Here is the summary.", 62);
      await feed.openAsync();
      await feed.clickAsync(".work-open");
      await feed.readAsync(".work-entry", 20, 10);
      const line = Required.of(feed.all("nol-teamrun-work-line")[0]);
      for (const name of ["in-run", "after-line"])
        line.classList.toggle(name, name === place);
      return feed;
    };

    it("cover the list's outermost pixels from outside it", async () => {
      const feed = await openAsync("in-run");

      await CoveredEdge.expectTopAsync(Required.of(feed.view.viewport()), feed.view.element(), ".nol-virtual-list-viewport, .nol-virtual-list-viewport *");
    });

    for (const colors of ["none", "active"])
      it(`show nothing of the line's steps above its name after another line (forced colors: ${colors})`, async () => {
        await EmulatedMediaFixture.emulateAsync("forced-colors", colors);
        const feed = await openAsync("after-line");

        await CoveredEdge.expectTopAsync(Required.of(feed.view.viewport()), feed.view.element(), ".work-entry, .work-entries, .work-row", 6);
      });
  });
});
