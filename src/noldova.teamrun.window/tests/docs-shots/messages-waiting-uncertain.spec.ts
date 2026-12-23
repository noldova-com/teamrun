/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageDelivery } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { DocsShot } from "../fixtures/docs-shot.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { WaitingMessagesFixture } from "../fixtures/waiting-messages.fixture";

describe("the messages page's docs shot of a steered message TeamRun couldn't tell whether the reply got", () => {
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

  it("shows why in red in its place above a message that waits, in light and dark", async () => {
    const list = new WaitingMessagesFixture(context);
    await list.renderAsync();
    list.root.style.display = "block";
    list.root.style.width = "426px";
    list.root.style.zoom = "2";
    list.root.style.backgroundColor = "var(--nol-panel)";
    await list.listAsync("c1", WaitingMessagesFixture.waiting("w1", "Check the lake detour too.", MessageDelivery.Steer, [],
      "TeamRun couldn't tell whether the reply got this message. Check the reply, then send the message again or remove it."),
    WaitingMessagesFixture.waiting("w2", "Then update the trail map."));

    expect(list.states.map(t => [t.textContent.trim(), t.classList.contains("failed")])).toEqual([
      ["TeamRun couldn't tell whether the reply got this message. Check the reply, then send the message again or remove it.", true], ["Waiting", false]]);
    await DocsShot.takeAsync("messages-waiting-uncertain", list.root);
  });
});
