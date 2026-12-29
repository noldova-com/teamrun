/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { EventName, MessageStatus, MethodName, WorkCheck, WorkChecksPayload, WorkCheckState } from "@noldova/teamrun.protocol";

import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { JoinedFiles } from "../../../fixtures/joined-files.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with the checks of replies' work", () => {
  const edit = JoinedFiles.edit("a.ts", "@@ -1 +1 @@\n-one\n+two\n");
  const later = JoinedFiles.edit("b.ts", "new\n", "add");
  let feed: OtherChatsFeed;
  let joined: JoinedFiles;

  beforeEach(() => {
    feed = new OtherChatsFeed().own("Fix the link.", 0);
    joined = new JoinedFiles(feed);
    feed.context.answer(MethodName.WorkCheckList, () => new WorkChecksPayload("c1", [], true).toJson());
  });

  afterEach(() => feed.release());

  const checkOf = (messageId: string): WorkCheck =>
    new WorkCheck("c1", messageId, "ben", "Ben", "Codex", "Lead", WorkCheckState.Done, SampleData.timestamp);
  const shown = (): readonly string[] => feed.all("nol-teamrun-work-check").map(t => [
    t.closest<HTMLElement>("[data-message-id]")?.dataset["messageId"], Object.isNull(t.querySelector("nol-checked-card")) ? t.textContent.trim() : "card"
  ].join(" "));
  const tellAsync = async (checks: readonly WorkCheck[], isOffered: boolean): Promise<void> => {
    feed.context.emit(EventName.WorkChecksChanged, new WorkChecksPayload("c1", checks, isOffered).toJson());
    await feed.view.settleAsync();
  };

  it("offers a check under each finished reply that changed files, and under no other", async () => {
    joined.reply("I fixed it.", 1, edit);
    feed.own("Is it live?", 2).reply("It is.", 3).own("Now the other.", 4).replyWith([later, JoinedFiles.said("I look.")], 5, MessageStatus.Running);
    await feed.openAsync();
    await Wait.until(() => expect(shown()).toEqual(["m1 Have it checked"]));

    await tellAsync([], false);

    expect(shown()).toEqual(["m1 "]);
    expect(feed.all("nol-teamrun-work-check").map(t => t.getBoundingClientRect().height)).toEqual([0]);
  });

  it("offers one check for replies that share a files card, from the first that changed files on, and keeps its card there", async () => {
    joined.reply("I looked.", 1).reply("I fixed it.", 2, edit).reply("I added a file.", 3, later).reply("All done.", 4);
    feed.context.answer(MethodName.WorkCheckRead, () => new DeferredResponse().promise);
    await feed.openAsync();
    await Wait.until(() => expect(shown()).toEqual(["m4 Have it checked"]));
    await feed.clickAsync("nol-teamrun-work-check button");
    const asked = feed.context.requests.filter(t => t.method.endsWith("workCheckRead")).map(t => t.parameters);

    await tellAsync([checkOf("m3")], true);

    expect(asked).toEqual([{ messageId: "m2" }]);
    expect(shown()).toEqual(["m4 card"]);
  });

  it("opens the whole list of files when the card is asked for the change", async () => {
    joined.reply("I fixed it.", 1, ...["a", "b", "c", "d", "e", "f", "g", "h"].map((t, i) => JoinedFiles.edit(`${t}.ts`, "new\n", "add", i)));
    feed.context.answer(MethodName.WorkCheckList, () => new WorkChecksPayload("c1", [checkOf("m1")], true).toJson());
    await feed.openAsync();
    await Wait.until(() => expect(shown()).toEqual(["m1 card"]));

    feed.all("nol-checked-card button").find(t => t.textContent.trim() === "Show the change")?.click();
    await feed.view.settleAsync();

    expect(joined.files).toHaveLength(8);
  });
});
