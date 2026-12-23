/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with an opened thought's first line", () => {
  const { Completed: ended, Running: running } = MessageStatus;
  const line = "The merge waits for the next green run of main.";
  const rest = "Then the branch can go.";
  const thought = SampleData.detail(0, DetailKind.Reasoning, `${line}\n${rest}`);
  const command = new MessageDetail(1, DetailKind.Command, "> ls", { tool: "Bash", toolUseId: "b1", title: "List the files" }, SampleData.timestamp);
  const done = SampleData.detail(9, DetailKind.Text, "Done.");
  const body = ".call-thought";
  let feed: OtherChatsFeed;
  const sizedAsync = async (width: number): Promise<void> => {
    feed.view.element().style.width = `${String(width)}px`;
    await feed.view.settleAsync();
  };
  const places = [
    { name: "on the live line", toggle: ".step-live-toggle", openAsync: async (): Promise<void> => {
      feed.own("Go.", 0).put(1, "m0", [thought], running, 0);
      await feed.openAsync();
    } },
    { name: "in its own row", toggle: ".run-toggle", openAsync: async (): Promise<void> => {
      feed.own("Go.", 0).put(1, "m0", [thought, done], ended, 0);
      await feed.openAsync();
    } },
    { name: "in the list of a run", toggle: '[data-step="0"] > button.call-row', openAsync: async (): Promise<void> => {
      feed.own("Go.", 0).put(1, "m0", [thought, command, done], ended, 0);
      await feed.openAsync();
      await Wait.until(() => expect(feed.all(".run-toggle")).toHaveLength(1));
      await feed.clickAsync(".run-toggle");
    } }
  ];

  beforeEach(() => {
    feed = new OtherChatsFeed("900px").set(Resources.showLastTextOnlySetting, false);
  });

  afterEach(() => feed.release());

  it.each(places)("leaves it out $name while the title shows it whole, and only then", async ({ toggle, openAsync }) => {
    await openAsync();
    await Wait.until(() => expect(feed.all(toggle)).toHaveLength(1));
    await feed.clickAsync(toggle);
    await Wait.until(() => expect(feed.shownTexts(body).join()).toContain(rest), MarkdownWait.coldImport);
    const read: (readonly string[])[] = [feed.shownTexts(body)];
    for (const [width, hasLine] of [[300, true], [900, false]] as const) {
      await sizedAsync(width);
      await Wait.until(() => expect(feed.shownTexts(body).map(t => t.includes(line))).toEqual([hasLine]));
      read.push(feed.shownTexts(body).map(t => t.replace(line, `${line} `).replaceAll(/\s+/gu, " ")));
    }

    expect(read).toEqual([[rest], [`${line} ${rest}`], [rest]]);
  });

  it("keeps it in a line's list, where the opened text takes the title's place", async () => {
    feed.from("Bob", "Is it merged?", 3).awaits("m1").put(1, "m0", [thought], ended, 3);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    await feed.clickAsync("button.work-row");
    await Wait.until(() => expect(feed.shownTexts(".work-message").join()).toContain(rest), MarkdownWait.coldImport);

    expect(feed.shownTexts(".work-message").map(t => t.includes(line))).toEqual([true]);
  });

  it("leaves it out once the second line of a thought still coming has come", async () => {
    feed.own("Go.", 0).put(1, "m0", [SampleData.detail(0, DetailKind.Reasoning, `${line}\nThen`)], running, 0);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".step-live-toggle")).toHaveLength(1));
    await feed.clickAsync(".step-live-toggle");
    await Wait.until(() => expect(feed.shownTexts(body)).toEqual(["Then"]), MarkdownWait.coldImport);
    await feed.putAsync(1, "m0", [thought], running, 0);

    await Wait.until(() => expect(feed.shownTexts(body)).toEqual([rest]));
  });
});
