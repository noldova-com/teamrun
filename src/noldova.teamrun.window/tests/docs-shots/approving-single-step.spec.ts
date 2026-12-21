/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { MarkdownWait } from "../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../fixtures/other-chats-feed.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { Resources } from "../../src/resources";

describe("A reply's single steps, on the Following and approving page", () => {
  const step = (sequence: number, text: string, payload: ConstructorParameters<typeof MessageDetail>[3]): MessageDetail =>
    new MessageDetail(sequence, DetailKind.Command, text, payload, OtherChatsFeed.at(1));
  const note = (sequence: number, text: string, id: string): MessageDetail => new MessageDetail(sequence, DetailKind.Note, text, { toolUseId: id }, OtherChatsFeed.at(1));
  let feed: OtherChatsFeed;

  beforeEach(() => {
    DocsShot.showColumn();
    feed = new OtherChatsFeed("426px", "Trail notes").set(Resources.showLastTextOnlySetting, false);
    feed.view.element().style.zoom = "2";
    feed.view.element().style.background = "var(--nol-panel)";
  });

  afterEach(() => {
    feed.release();
    DocsShot.hideColumn();
  });

  it("shows a step between two texts under its own title, closed, and opened straight to its input and output", async () => {
    feed.own("Do the tests pass?", 0).put(1, "m0", [SampleData.detail(0, DetailKind.Text, "I'll look at the trail notes first."),
      step(1, "> cat trails.json", { tool: "Bash", toolUseId: "b1", title: "Read the trails" }), note(2, "3 trails", "b1"),
      SampleData.detail(3, DetailKind.Text, "The notes are complete, so I'll run the tests."),
      step(4, "> npm test", { tool: "Bash", toolUseId: "b2", title: "Run the tests" }), note(5, "12 passing", "b2"),
      SampleData.detail(6, DetailKind.Text, "All 12 tests pass.")], MessageStatus.Completed, 1);
    await feed.openAsync();
    await Wait.until(() => expect(feed.shownTexts(".run-text")).toEqual(["Read the trails", "Run the tests"]), MarkdownWait.coldImport);
    await feed.clickAsync(".run-toggle", 1);
    await Wait.until(() => expect(feed.shownTexts("nol-teamrun-activity-block").join(" ")).toContain("12 passing"), MarkdownWait.coldImport);
    await Wait.until(() => expect(feed.shownTexts(".nol-markdown-view").join(" ")).toContain("All 12 tests pass."), MarkdownWait.coldImport);

    await DocsShot.takeAsync("approving-single-step", DocsShot.rowOf(Required.of(feed.all(".run-toggle")[0])), true);
  });
});
