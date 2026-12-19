/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import { DetailKind, type MessageDetail } from "@noldova/teamrun.protocol";
import { userEvent } from "vitest/browser";

import { Resources } from "../../../../src/resources";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartShifts } from "../../../fixtures/part-shifts.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WatchedPart } from "../../../fixtures/watched-part.fixture";

describe("HistoryComponent with the empty replies of a line", () => {
  const check = "nol-teamrun-work-line .empty-reply";
  let feed: OtherChatsFeed;
  const listed = (): readonly string[] => feed.shownTexts(".work-entry .work-text");
  const state = (): readonly (string | null)[] => feed.all(`${check}, .work-open`).map(t => t.getAttribute("aria-expanded"));
  const stepped = (minute: number): readonly MessageDetail[] => [...LineSteps.timed(LineSteps.ran, minute), SampleData.detail(9, DetailKind.Text, ".")];

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]);
  });

  afterEach(() => feed.release());

  it.each([1, 2, 4, 20])("shows one check for %s messages whose replies were all empty, which opens and closes the group with each in its place", async count => {
    for (let index = 0; index < count; index++)
      feed.from("Bob", `Ping ${String(index)}?`, index).reply(index % 2 === 0 ? "." : "", index);
    await feed.openAsync();
    const closed = [feed.all(check).length, feed.all(check)[0]?.getAttribute("aria-label"), state(), feed.messageIds().length];
    const shifts = await PartShifts.inWindowAsync([new WatchedPart("check", () => feed.all(check)[0]),
      new WatchedPart("line", () => feed.all(".work-open")[0])], () => feed.clickAsync(check));
    const opened = [listed(), state(), feed.messageIds().length];
    await feed.clickAsync(check);

    expect(closed).toEqual([1, count === 1 ? "1 empty reply" : `${String(count)} empty replies`, ["false", "false"], 0]);
    expect(opened).toEqual([Array.from({ length: count }, (_, index) => [`From Bob · Ping ${String(index)}?`, "Lead · Empty reply"]).flat(),
      ["true", "true"], 0]);
    expect([listed(), state()]).toEqual([[], ["false", "false"]]);
    expect(shifts.filter(t => !t.endsWith(" 0 px"))).toEqual([]);
  });

  it("lists in its tooltip every empty reply, who answered, when and for how long, and not one that ran steps", async () => {
    feed.from("Bob", "One?", 1).reply(".", 2).from("Alice", "Two?", 3).replyWith(LineSteps.timed(LineSteps.ran, 3), 3).from("Carol", "Three?", 4).reply("", 5);
    await feed.openAsync();
    const shown = feed.all(check);
    await userEvent.hover(Required.of(shown[0]));
    const tooltip = (): string | undefined => document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim();
    await Wait.until(() => expect(tooltip()).toContain("Lead · 12:02 PM · 1s"));

    expect([shown.length, tooltip()]).toEqual([1, ["Lead · 12:02 PM · 1s", "Lead · 12:05 PM · 1s"].join(Resources.teammateDocumentSeparator)]);
  });

  it("lists an empty reply's thought before it in the opened group, and the steps of a reply that ended on an empty text alone", async () => {
    feed.from("Bob", "One?", 1).thought(".", 1).from("Alice", "Two?", 2).replyWith(stepped(2), 2).from("Carol", "Three?", 3).reply(".", 3);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    const rows = listed();

    expect(rows.map(t => [t.startsWith("From "), t === "Lead · Empty reply"])).toEqual([[true, false], [false, false], [false, true], [true, false],
      [false, false], [true, false], [false, true]]);
    expect(rows.filter(t => t === "." || t.endsWith("· ."))).toEqual([]);
    expect([feed.all(check).length, feed.messageIds()]).toEqual([1, []]);
  });

  it("shows the check on the line of a background command whose reply says nothing", async () => {
    feed.own("Run the tests.", 0).reply("They run.", 0).taskWake(".", 3);
    await feed.openAsync();
    const closed = feed.all(check).length;
    await feed.clickAsync(check);

    expect([closed, state(), listed().at(-1)]).toEqual([1, ["true", "true"], "Lead · Empty reply"]);
  });
});
