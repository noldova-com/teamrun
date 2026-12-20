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
    for (let page = 0; page < 40 && feed.all(toggle).length === 0; page++)
      await feed.scrollByAsync(-1_500);
    await feed.readAsync(toggle, 0, -100);
    return Required.of(feed.all(toggle)[0]).getAttribute("aria-expanded");
  }

  it.each([
    ["steps", "scrolls on", true, ".activity-toggle", false], ["steps", "leaves the chat", true, ".activity-toggle", true],
    ["run of steps", "scrolls on", false, ".run-toggle", false], ["run of steps", "leaves the chat", false, ".run-toggle", true]
  ])("keeps its %s open, and closed again, when the person clicks its toggle and %s at once", async (_, _leaves, isLastTextOnly, name, isChatLeft) => {
    const toggle = `[data-message-id=m1] ${name}`;
    feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).put(1, "m0", WorkingGroup.answered(1), MessageStatus.Completed, 0);
    for (let minute = 1; minute < 9; minute++)
      feed.own("Go.", minute).reply("A long answer.\n\n".repeat(40), minute);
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
});
