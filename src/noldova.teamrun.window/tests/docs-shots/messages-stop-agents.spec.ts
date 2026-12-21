/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { EventName, WaitingMessagesPayload, WaitingNotice, WaitingNoticeKind } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { DocsShot } from "../fixtures/docs-shot.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { WaitingMessagesFixture } from "../fixtures/waiting-messages.fixture";

describe("the messages page's docs shot of what waits while agents are stopped", () => {
  let context: FakeWindowPartContext;

  beforeEach(() => {
    DocsShot.showColumn();
    context = SampleData.createContext();
  });

  afterEach(() => {
    DocsShot.hideColumn();
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows what ended, each waiting for Resume, above a waiting message, in light and dark", async () => {
    const list = new WaitingMessagesFixture(context);
    await list.renderAsync();
    list.root.style.display = "block";
    list.root.style.width = "560px";
    list.root.style.zoom = "2";
    list.root.style.backgroundColor = "var(--nol-panel)";
    const waiting = [WaitingMessagesFixture.waiting("w1", "Then update the trail map.")];
    context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload("c1", waiting, false, [
      new WaitingNotice("n1", WaitingNoticeKind.Command, "Run the release checks"),
      new WaitingNotice("n2", WaitingNoticeKind.SubAgent, "Check the links"),
      new WaitingNotice("n3", WaitingNoticeKind.Chat, "Release notes")]).toJson());
    await list.fixture.whenStable();

    expect(list.notices.length).toBe(3);
    await DocsShot.takeAsync("messages-stop-agents", list.root);
  });
});
