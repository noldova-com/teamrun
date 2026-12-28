/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, Message, MessageAuthor, MessageStatus, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { SampleData } from "../../fixtures/sample-data.fixture";
import { WorkEntryKind } from "../../../src/app/enums/work-entry-kind";
import { ActivityEntry } from "../../../src/app/models/activity-entry";
import { WorkEntry } from "../../../src/app/models/work-entry";
import { WorkRun } from "../../../src/app/models/work-run";
import { WorkTally } from "../../../src/app/models/work-tally";

describe("WorkRun", () => {
  const asked = new Message("m1", "c1", 1, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Check the links.")], null,
    SampleData.timestamp, null, SampleData.timestamp);
  const follower = new Message("m2", "c1", 2, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Thanks.")], null,
    SampleData.timestamp, null, SampleData.timestamp);
  const quiet = new WorkEntry("m1:0", WorkEntryKind.From, asked, SampleData.timestamp, "1 message from Bob", String.empty);
  const said = new WorkEntry("m1:1", WorkEntryKind.From, asked, SampleData.timestamp, "1 message from Bob", String.empty, "Check the links.");
  const followed = new WorkEntry("m2:0", WorkEntryKind.From, follower, SampleData.timestamp, "1 message from Bob", String.empty, "The links work.");

  it("opens the entry with the word rather than a longer word that contains it", () => {
    const earlier = new WorkEntry("m1:2", WorkEntryKind.From, asked, SampleData.timestamp, "Bob", String.empty, "Other");
    const run = new WorkRun(asked, [asked], true, () => [earlier, said]);

    expect(run.entryHolding(["m1"], null, " the ")?.key).toBe("m1:1");
  });

  it("sorts a line's entries into messages from other chats, sent messages, commands, empty replies, notes, notices and answered requests", () => {
    expect(Object.values(WorkEntryKind)).toEqual(["From", "To", "Command", "Empty", "Note", "Notice", "Request"]);
  });

  it("holds a search hit without words in its message's entry with a text, else in its first entry", () => {
    expect([new WorkRun(asked, [asked], true, () => [quiet, said]).entryHolding(["m1"], null, null)?.key,
      new WorkRun(asked, [asked], true, () => [quiet]).entryHolding(["m1"], null, null)?.key]).toEqual(["m1:1", "m1:0"]);
  });

  it("holds a search hit in a step in the entry that lists the step", () => {
    const step = new ActivityEntry(SampleData.detail(4, DetailKind.Command, "> npm test"), null);
    const ran = new WorkEntry("m1:steps", WorkEntryKind.Command, asked, SampleData.timestamp, "Ran npm test", String.empty, null, null, [step]);

    expect([new WorkRun(asked, [asked], true, () => [said, ran]).entryHolding(["m1"], 4, "links")?.key,
      new WorkRun(asked, [asked], true, () => [said, ran]).entryHolding(["m1"], 5, null)?.key]).toEqual(["m1:steps", "m1:1"]);
  });

  it("counts a reply's steps rows as one command, and holds a lone step that opens nothing in its own row", () => {
    const step = new ActivityEntry(SampleData.detail(4, DetailKind.Command, "> npm test"), null);
    const ran = new WorkEntry("m1:steps", WorkEntryKind.Command, asked, SampleData.timestamp, "Ran npm test", String.empty, null, null, [step]);
    const lone = new WorkEntry("m1:steps:7", WorkEntryKind.Command, asked, SampleData.timestamp, "Open the page", String.empty, null, null, [], [], false, false,
      [], null, "m1:steps", 7);
    const run = new WorkRun(asked, [asked], true, () => [said, ran, lone]);

    expect([new WorkTally(run.entries).commands, run.entryHolding(["m1"], 7, null)?.key, run.entryHolding(["m1"], 4, null)?.key]).toEqual([1, "m1:steps:7", "m1:steps"]);
  });

  it("counts the background tasks that failed, and no failed command of a reply", () => {
    const entries = [true, false, true].map((isFailed, index) => new WorkEntry(`m1:wake:${index}`, WorkEntryKind.Command, asked, SampleData.timestamp, "Build",
      "Failed (exit code 1)", null, null, [], [], false, false, [], null, `m1:wake:${index}`, null, null, ProtocolResources.wakeCommandTask, isFailed));

    expect([new WorkTally(entries).failedTasks, new WorkTally([said]).failedTasks]).toEqual([2, 0]);
  });

  it("lists no empty reply beside another entry, and lists it when there is nothing else", () => {
    const empty = new WorkEntry("m2:empty", WorkEntryKind.Empty, follower, SampleData.timestamp, "Lead", "Empty reply");
    const mixed = new WorkRun(asked, [asked, follower], true, () => [quiet, said, empty]);
    const alone = new WorkRun(follower, [follower], true, () => [empty]);

    expect([mixed.listed, mixed.entries]).toEqual([[quiet, said], [quiet, said, empty]]);
    expect(alone.listed).toEqual([empty]);
  });

  it("holds a search hit in an empty reply in the entry listed before it, else in the first one, and in the reply's own when it's all there is", () => {
    const empty = new WorkEntry("m2:empty", WorkEntryKind.Empty, follower, SampleData.timestamp, "Lead", "Empty reply");
    const holding = (entries: readonly WorkEntry[]): string | null => new WorkRun(asked, [asked, follower], true, () => entries).entryHolding(["m2"], null, "ok")?.key ?? null;

    expect([holding([said, empty]), holding([empty]), holding([empty, said])]).toEqual(["m1:1", "m2:empty", "m1:1"]);
  });

  it("reads its entries once for a jump, with the same id twice, with a second id to fall back on and under many entries", () => {
    const empty = new WorkEntry("m2:empty", WorkEntryKind.Empty, follower, SampleData.timestamp, "Lead", "Empty reply");
    const jump = (ids: readonly string[], above: number): readonly [string | undefined, number] => {
      const entries = [...Array.from({ length: above }, () => said), empty];
      const read = vi.fn(() => entries);
      const found = new WorkRun(asked, [asked, follower], true, read).entryHolding(ids, null, null);
      return [found?.key, read.mock.calls.length];
    };

    expect([jump(["m2", "m2"], 1), jump(["m2", "m2"], 50), jump(["m1", "m2"], 50), jump(["m9", "m2"], 50)])
      .toEqual([["m1:1", 1], ["m1:1", 1], ["m1:1", 1], ["m1:1", 1]]);
  });

  it("holds no entry for a search hit in a message the line has no entry of", () => {
    expect(new WorkRun(asked, [asked], true, () => [said]).entryHolding(["m9", null], null, "links")).toBeNull();
  });

  it("leaves every jump to the joined follower to the follower's own row, also to words its entry holds", () => {
    const run = new WorkRun(asked, [asked], true, () => [said, followed], [], follower);

    expect([run.entryHolding(["m2"], null, null), run.entryHolding(["m2"], null, "links")]).toEqual([null, null]);
  });
});
