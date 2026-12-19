/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal } from "@angular/core";
import type { JsonValue } from "@noldova/context.json";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus, ObservedSettings, Provenance, RequestedSettings } from "@noldova/teamrun.protocol";

import { ReplyGroups } from "../../../src/app/models/reply-groups";
import { FormatterService } from "../../../src/app/services/formatter.service";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("ReplyGroups", () => {
  const provenance = new Provenance("a1", new RequestedSettings("claude", null, null), new ObservedSettings("claude", null, null, null), "s1", false);
  const note = (payload: JsonValue): MessageDetail => new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", payload, SampleData.timestamp);
  const reply = (id: string, sequence: number, inReplyTo: string | null, details: readonly MessageDetail[] = [], teammateId: string = "ada"): Message =>
    new Message(id, "c1", sequence, MessageAuthor.Provider, inReplyTo, MessageStatus.Completed, details, provenance, SampleData.timestamp, SampleData.timestamp,
      SampleData.timestamp, [], teammateId, teammateId);
  const woken = (id: string, sequence: number, inReplyTo: string): Message => reply(id, sequence, inReplyTo, [note({ source: "wake" })]);
  const asked = (id: string, sequence: number, details: readonly MessageDetail[] = []): Message =>
    new Message(id, "c1", sequence, MessageAuthor.User, null, MessageStatus.Completed, details, null, SampleData.timestamp, null, SampleData.timestamp);
  const chatWake = (id: string, sequence: number, origin: JsonValue, started: boolean = true): Message =>
    asked(id, sequence, [note(null), note({ source: "chatWake", wakeSourceMessageId: origin, ...started ? { wakeReplyId: "w" } : {} })]);
  const received = (id: string, sequence: number, inReplyTo: string | null): Message => reply(id, sequence, inReplyTo, [note({ source: "wakeReceived" })]);
  const heldAt = (rows: readonly Message[]): ((sequence: number) => Message | null) => (sequence: number): Message | null =>
    rows.find(row => row.sequence === sequence) ?? null;
  const keepsName = (_: Message, message: Message): boolean => message.status === MessageStatus.Failed;
  const groupsOf = (...rows: readonly Message[]): ReplyGroups =>
    new ReplyGroups(heldAt(rows), signal(0), t => FormatterService.startsTurn(t), keepsName, () => false);
  const hidingAsked = (...rows: readonly Message[]): ReplyGroups =>
    new ReplyGroups(heldAt(rows), signal(0), t => t.author === MessageAuthor.User, keepsName, () => false);

  it("continues a reply with each wake its session starts, lists them after it, and names it as their head", () => {
    const question = asked("m1", 0);
    const first = reply("r1", 1, "m1");
    const wakes = [woken("w1", 2, "r1"), woken("w2", 3, "w1"), woken("w3", 4, "r1")];
    const groups = groupsOf(question, first, ...wakes);

    expect([question, first, ...wakes].map(t => groups.continues(t))).toEqual([false, false, true, true, true]);
    expect([groups.followersOf(first), groups.followersOf(question)]).toEqual([wakes, []]);
    expect([first, ...wakes].map(t => groups.headOf(t).id)).toEqual(["r1", "r1", "r1", "r1"]);
  });

  it("passes over the wakes that show no row, joins what follows them, and counts them among the group's workers", () => {
    const first = reply("r1", 0, null);
    const [quiet, quieter, shown, last] = [woken("w1", 1, "r1"), woken("w2", 2, "w1"), woken("w3", 3, "w2"), woken("w4", 4, "w3")];
    const rows = [first, quiet, quieter, shown, last];
    const groups = new ReplyGroups(heldAt(rows), signal(0), t => ["w1", "w2", "w4"].includes(t.id), keepsName, t => ["w1", "w2"].includes(t.id));

    expect([groups.continues(shown), groups.headOf(shown).id]).toEqual([true, "r1"]);
    expect([groups.followersOf(first), groups.workersAfter(first)].map(t => t.map(u => u.id))).toEqual([["w3"], ["w1", "w2", "w3"]]);
  });

  it("starts a new message for a wake after a person's message or another teammate's reply", () => {
    const first = reply("r1", 0, null);
    const other = reply("b1", 1, null, [], "bea");
    const afterPerson = woken("w1", 2, "r1");
    const afterOther = woken("w1", 2, "r1");
    const otherWoken = woken("b2", 2, "b1");
    const afterOtherGroup = woken("w1", 3, "r1");

    expect(groupsOf(first, asked("m2", 1), afterPerson).continues(afterPerson)).toBe(false);
    expect(groupsOf(first, other, afterOther).continues(afterOther)).toBe(false);
    expect(groupsOf(first, other, otherWoken, afterOtherGroup).continues(afterOtherGroup)).toBe(false);
    expect(groupsOf(first, other, otherWoken, afterOtherGroup).continues(otherWoken)).toBe(true);
  });

  it("continues a reply that a TeamRun task's wake started, through the hidden message that woke it", () => {
    const first = reply("r1", 0, null);
    const later = received("w1", 2, "h1");
    const last = received("w2", 4, "h2");
    const groups = groupsOf(first, chatWake("h1", 1, "r1"), later, chatWake("h2", 3, "r1"), last);

    expect([first, later, last].map(t => groups.continues(t))).toEqual([false, true, true]);
    expect(groups.followersOf(first)).toEqual([later, last]);
    expect(groups.headOf(last)).toBe(first);
  });

  it("starts a new message when what the wake continues isn't held, is gone, isn't named or is a person's message", () => {
    const unread = woken("w1", 3, "r1");
    const first = reply("r1", 0, null);
    const atTop = received("w1", 1, "h1");
    const unnamed = received("w1", 2, "h1");
    const notStarted = received("w1", 2, "h1");
    const elsewhere = received("w1", 2, "h9");
    const unaddressed = received("w2", 2, null);
    const fromPerson = received("w1", 2, "h1");

    expect(groupsOf(unread).continues(unread)).toBe(false);
    expect(groupsOf(chatWake("h1", 0, "r1"), atTop).continues(atTop)).toBe(false);
    expect(groupsOf(first, chatWake("h1", 1, 7), unnamed).continues(unnamed)).toBe(false);
    expect(groupsOf(first, chatWake("h1", 1, "r1", false), notStarted).continues(notStarted)).toBe(false);
    expect(hidingAsked(first, chatWake("h1", 1, "r1", false), notStarted).continues(notStarted)).toBe(false);
    expect(groupsOf(first, chatWake("h1", 1, "r1"), elsewhere).continues(elsewhere)).toBe(false);
    expect(groupsOf(first, chatWake("h1", 1, "r1"), unaddressed).continues(unaddressed)).toBe(false);
    expect(groupsOf(asked("m1", 0), chatWake("h1", 1, "m1"), fromPerson).continues(fromPerson)).toBe(false);
    expect(groupsOf(unread).headOf(unread)).toBe(unread);
  });

  it("starts a new group at a wake's reply that isn't plain, such as a failed one, and continues that group with the plain ones after it", () => {
    const first = reply("r1", 0, null);
    const failed = new Message("w1", "c1", 1, MessageAuthor.Provider, "r1", MessageStatus.Failed, [note({ source: "wake" })], provenance, SampleData.timestamp,
      SampleData.timestamp, SampleData.timestamp, [], "ada", "ada");
    const later = woken("w2", 2, "r1");
    const groups = groupsOf(first, failed, later);

    expect([first, failed, later].map(t => groups.continues(t))).toEqual([false, false, true]);
    expect([groups.followersOf(first), groups.followersOf(failed)]).toEqual([[], [later]]);
    expect([groups.headOf(failed), groups.headOf(later)]).toEqual([failed, failed]);
  });

  it("reads the rows again once the history changes", () => {
    const rows: Message[] = [reply("r1", 0, null), woken("w1", 1, "r0")];
    const revision = signal(0);
    const groups = new ReplyGroups(heldAt(rows), revision, t => FormatterService.startsTurn(t), keepsName, () => false);
    const before = groups.continues(woken("w1", 1, "r0"));
    rows.unshift(reply("r0", 0, null));
    rows.splice(1, 1);
    const unchanged = groups.continues(woken("w1", 1, "r0"));
    revision.set(1);

    expect([before, unchanged, groups.continues(woken("w1", 1, "r0"))]).toEqual([false, false, true]);
  });

  it("never continues a person's message or a reply no wake started", () => {
    const person = asked("m1", 1);
    const plain = reply("r2", 2, "r1", [note("text")]);
    const groups = groupsOf(reply("r1", 0, null), person, plain);

    expect([groups.continues(person), groups.continues(plain)]).toEqual([false, false]);
  });
});
