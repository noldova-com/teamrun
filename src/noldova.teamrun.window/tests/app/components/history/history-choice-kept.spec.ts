/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageStatus } from "@noldova/teamrun.protocol";

import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent's message whose row leaves before its click is drawn", () => {
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().own("Build it.", 0);
  });

  afterEach(() => feed.release());

  async function showAsync(toggle: string): Promise<string | null> {
    await feed.scrollByAsync(-Required.of(feed.view.viewport()).scrollHeight);
    await feed.readAsync(toggle, 0, -100);
    return Required.of(feed.all(toggle)[0]).getAttribute("aria-expanded");
  }

  it.each([
    ["steps", "scrolls on", true, ".activity-toggle", false], ["steps", "leaves the chat", true, ".activity-toggle", true],
    ["run of steps", "scrolls on", false, ".run-toggle", false], ["run of steps", "leaves the chat", false, ".run-toggle", true]
  ])("keeps its %s open, and closed again, when the person clicks its toggle and %s at once", async (_, _leaves, isLastTextOnly, name, isChatLeft) => {
    const toggle = `[data-message-id=m1] ${name}`;
    feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).put(1, "m0", WorkingGroup.answered(1), MessageStatus.Completed, 0);
    feed.own("Go.", 1).reply("A long answer. ".repeat(600), 1);
    feed.view.element().style.height = "200px";
    await feed.openAsync();
    const seen = [await showAsync(toggle)];
    for (let round = 0; round < 2; round++) {
      Required.of(feed.all(toggle)[0]).click();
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
      seen.push(await showAsync(toggle));
    }

    expect(seen).toEqual(["false", "true", "false"]);
  });

  it("keeps a plan that waits for approval folded, and open again, when the person comes back to the chat", async () => {
    const header = "[data-message-id=m1] nol-teamrun-plan-card .header";
    feed.planned("Tidy the cache first.", 1);
    await feed.openAsync();
    const seen = [await showAsync(header)];
    for (let round = 0; round < 2; round++) {
      Required.of(feed.all(header)[0]).click();
      await feed.reopenAsync();
      seen.push(await showAsync(header));
    }

    expect([seen, feed.all(".approve").length]).toEqual([["true", "false", "true"], 1]);
  });
});
