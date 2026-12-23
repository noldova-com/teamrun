/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WorkEntryKind } from "../../../src/app/enums/work-entry-kind";
import { WaitingEntry } from "../../../src/app/models/waiting-entry";
import { WorkEntry } from "../../../src/app/models/work-entry";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("WaitingEntry", () => {
  const reply = SampleData.wake("m1", "c1", 1, "Woken.");
  const task = (name: string, hasFailed: boolean = false): WorkEntry => new WorkEntry(`task-${name}`, WorkEntryKind.Command, reply, SampleData.timestamp, name, String.empty,
    null, null, [], [], false, false, [], null, `task-${name}`, null, null, false, hasFailed);
  const from = (name: string, text: string | null): WorkEntry => new WorkEntry(`from-${name}`, WorkEntryKind.From, reply, SampleData.timestamp, `Reply from ${name}`,
    String.empty, text, null, [], [name]);
  const leadOf = (entries: readonly WorkEntry[]): string => {
    const [first, ...others] = entries;
    return Object.isUndefined(first) ? String.empty : new WaitingEntry(first, reply, others).lead;
  };

  it.each([
    ["one task", [task("Build")], "Build"],
    ["tasks", [task("Build"), task("Test")], "2 background tasks ended"],
    ["tasks with a failure", [task("Build"), task("Test", true), task("Lint")], "3 background tasks ended · 1 failed"],
    ["one reply", [from("Bob", "Done.")], "Reply from Bob"],
    ["quoted replies", [from("Bob", "Done."), from("Carol", "Fixed.")], "2 messages from Bob and Carol"],
    ["replies without text", [from("Bob", null), from("Carol", null), from("Dan", null)], "3 messages from Bob, Carol and Dan"],
    ["a quoted reply and one without text", [from("Bob", "Done."), from("Carol", null)], "2 messages from Bob and Carol"],
    ["two replies from one sender", [from("Bob", "Done."), from("Bob", null)], "2 messages from Bob"]
  ])("describes a waiting turn of %s by what it holds", (_, entries, lead) => {
    expect(leadOf(entries)).toBe(lead);
  });

  it("lists every entry in its order, the first one leading", () => {
    const entries = [from("Bob", null), from("Carol", "Fixed.")];

    expect(new WaitingEntry(entries[0] ?? from("None", null), reply, entries.slice(1)).entries).toEqual(entries);
  });

  it.each([
    ["one sender's", [from("Bob", "Done.")], ["Bob"]],
    ["two messages of one sender's", [from("Bob", "Done."), from("Bob", "Fixed.")], ["Bob"]],
    ["two senders'", [from("Bob", "Done."), from("Carol", null)], ["Bob", "Carol"]],
    ["a sender's beside a task's", [from("Bob", "Done."), task("Build")], []],
    ["a task's", [task("Build")], []]
  ])("names the senders of %s waiting turns only when each one has a sender", (_, entries, senders) => {
    expect(WaitingEntry.sendersOf(entries.map(t => new WaitingEntry(t, reply)))).toEqual(senders);
  });
});
