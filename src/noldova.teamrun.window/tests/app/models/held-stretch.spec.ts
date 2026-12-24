/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Message, MessageAuthor, MessageSender, MessageStatus } from "@noldova/teamrun.protocol";

import { HeldStretch } from "../../../src/app/models/held-stretch";
import { Resources } from "../../../src/resources";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("HeldStretch", () => {
  const at = SampleData.timestamp;
  const block = Resources.stretchLength;
  const asked = (sequence: number, sender: MessageSender | null = null): Message =>
    new Message(`m${sequence}`, "c1", sequence, MessageAuthor.User, null, MessageStatus.Completed, [], null, at, null, at, [], null, null, [], sender);
  const reply = (sequence: number): Message =>
    new Message(`m${sequence}`, "c1", sequence, MessageAuthor.Provider, null, MessageStatus.Completed, [], SampleData.provenance, at, at, at);
  const rows = (start: number, end: number, own: readonly number[] = []): Message[] =>
    Array.from({ length: end - start }, (_, index) => own.includes(start + index) ? asked(start + index) : reply(start + index));
  const placesOf = (stretches: readonly HeldStretch[]): readonly string[] => stretches.map(t => `${t.start}-${t.end}`);

  it("cuts the held messages where one is missing, and gives none for none", () => {
    expect(HeldStretch.split([], [])).toEqual([]);
    expect(placesOf(HeldStretch.split([...rows(0, 3), ...rows(7, 9)], []))).toEqual(["0-3", "7-9"]);
  });

  it("cuts an unbroken run at the first message the person wrote in each block, and at none a teammate sent", () => {
    const own = [1, 3, block + 2, block + 4];

    expect(placesOf(HeldStretch.split(rows(0, block * 2, own), []))).toEqual(["0-1", `1-${block + 2}`, `${block + 2}-${block * 2}`]);
    expect(placesOf(HeldStretch.split([reply(0), asked(1, new MessageSender("c2", "bob", "Bob")), reply(2)], []))).toEqual(["0-3"]);
  });

  it("gives the same stretch again while its messages stay, and a new one only where a message changed", () => {
    const held = [...rows(0, 3), ...rows(10, 12)];
    const known = HeldStretch.split(held, []);
    const later = HeldStretch.split([...held.slice(0, 4), reply(11), ...rows(20, 21)], known);

    expect([later[0] === known[0], later[1] === known[1]]).toEqual([true, false]);
    expect(placesOf(later)).toEqual(["0-3", "10-12", "20-21"]);
  });

  it("finds its messages by their place, and tells which blocks it reaches", () => {
    const [stretch] = HeldStretch.split(rows(block - 1, block + 1), []);

    expect([stretch?.at(block)?.id, stretch?.at(block + 1), stretch?.at(0)]).toEqual([`m${block}`, null, null]);
    expect([0, 1, 2].map(t => stretch?.isIn(t))).toEqual([true, true, false]);
    expect([0, block - 1, block].map(t => HeldStretch.blockOf(t))).toEqual([0, 0, 1]);
  });
});
