/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus, MethodName, ProviderKind } from "@noldova/teamrun.protocol";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { MarkdownWait } from "../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../fixtures/other-chats-feed.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { Resources } from "../../src/resources";

describe("the messages page's docs shot of Steer on waiting messages from other chats", () => {
  let feed: OtherChatsFeed;

  beforeEach(() => {
    DocsShot.showColumn();
    feed = new OtherChatsFeed("426px", "Trail notes").set(Resources.showLastTextOnlySetting, false);
    const kind = ProviderKind.fromJson({ ...SampleData.codex.toJson(), abilities: SampleData.abilities().toJson() });
    feed.context.answer(MethodName.ProviderKindList, () => [kind.toJson(), SampleData.claude.toJson()]);
    feed.view.element().style.zoom = "2";
  });

  afterEach(() => {
    DocsShot.hideColumn();
    feed.release();
  });

  it("shows a message on its way into the running reply above one that waits with its Steer button, in light and dark", async () => {
    feed.own("Update the trail notes for Saturday.", 0)
      .put(1, "m0", [new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "tests", title: "Check the links in the trail notes" }, OtherChatsFeed.at(1))],
        MessageStatus.Running, 1)
      .fromWith("Mira", [new MessageDetail(0, DetailKind.Text, "Add the lake detour to Saturday's notes, please.", { steered: true }, OtherChatsFeed.at(2))], 2)
      .put(3, "m2", [], MessageStatus.Pending, 2).from("Bob", "The map of the ridge is new, too.", 3).put(5, "m4", [], MessageStatus.Pending, 3);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".work-remove, .work-waiting, .line-waiting").length).toBeGreaterThan(0), MarkdownWait.coldImport);
    if (feed.all(".work-remove").length === 0)
      await feed.clickAsync(":is(.work-waiting, .line-waiting)");
    await Wait.until(() => expect(feed.all(".work-steer").map(t => t.getAttribute("aria-disabled"))).toEqual(["true", null]));
    await feed.scrollToEndAsync();

    await DocsShot.takeAsync("messages-steer-waiting", Required.of(feed.all(".nol-virtual-list-rows")[0]), true);
  });
});
