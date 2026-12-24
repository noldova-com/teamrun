/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Message, MessageDelivery, MethodName, Provenance, RequestedSettings, SteerHold } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { page, userEvent } from "vitest/browser";

import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { DocsShot } from "../fixtures/docs-shot.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { WaitingMessagesFixture } from "../fixtures/waiting-messages.fixture";

describe("the messages page's docs shot of what a steered message waits for", () => {
  let context: FakeWindowPartContext;

  beforeEach(() => {
    DocsShot.showColumn();
    const { reply } = SampleData;
    const claude = new Provenance("a1", new RequestedSettings("claude", "claude-opus-5", "medium"), SampleData.provenance.observed, "s1", false);
    context = SampleData.createContext().answer(MethodName.MessagePage, () => SampleData.page([SampleData.userMessage,
      new Message(reply.id, "c1", 1, reply.author, reply.inReplyTo, reply.status, [], claude, reply.createdAt, reply.startedAt, null)], false, false).toJson());
  });

  afterEach(() => {
    DocsShot.hideColumn();
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("says it in the tip of Waiting, in light and dark", async () => {
    await page.viewport(1800, 900);
    const list = new WaitingMessagesFixture(context);
    await list.renderAsync();
    list.root.style.display = "block";
    list.root.style.boxSizing = "border-box";
    list.root.style.width = "736px";
    list.root.style.zoom = "2";
    list.root.style.padding = "12px 100px 12px 12px";
    list.root.style.backgroundColor = "var(--nol-panel)";
    await list.listAsync("c1", WaitingMessagesFixture.waiting("w1", "Leave out the archived notes, since nobody reads them any more. Check the rest.", MessageDelivery.Steer).withHold(SteerHold.Tool));

    WaitingMessagesFixture.present(list.rows[0]?.querySelector<HTMLElement>(".nol-teamrun-waiting-menu")).focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(list.states[0]);
    await Wait.until(() => expect(WaitingMessagesFixture.tooltip ?? "").toBe("Waits until Claude Code uses a tool or the reply ends."));
    const tip = WaitingMessagesFixture.present(document.querySelector<HTMLElement>(".cdk-overlay-container nol-tooltip"));
    tip.style.transformOrigin = "bottom right";
    tip.style.scale = "2";
    const [shown, root] = [tip.getBoundingClientRect(), list.root.getBoundingClientRect()];
    expect(shown.top).toBeGreaterThanOrEqual(root.top);
    expect(shown.bottom).toBeLessThanOrEqual(WaitingMessagesFixture.box(list.states[0]).top);
    expect(shown.left).toBeGreaterThanOrEqual(root.left);
    expect(shown.right).toBeLessThanOrEqual(root.right);
    await DocsShot.takeAsync("messages-waiting-reason", list.root);
  });
});
