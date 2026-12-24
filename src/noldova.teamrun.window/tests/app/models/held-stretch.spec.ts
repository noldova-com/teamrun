/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed } from "@angular/core";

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
  const placesOf = (stretches: readonly HeldStretch[]): readonly string[] => stretches.map(t => `${t.start}-${t.start + t.messages().length}`);

  it("cuts the held messages where one is missing, and gives none for none", () => {
    expect(HeldStretch.split([], [])).toEqual([]);
    expect(placesOf(HeldStretch.split([...rows(0, 3), ...rows(7, 9)], []))).toEqual(["0-3", "7-9"]);
  });

  it("cuts an unbroken run at the first message the person wrote in each block, and at none a teammate sent", () => {
    const own = [1, 3, block + 2, block + 4];

    expect(placesOf(HeldStretch.split(rows(0, block * 2, own), []))).toEqual(["0-1", `1-${block + 2}`, `${block + 2}-${block * 2}`]);
    expect(placesOf(HeldStretch.split([reply(0), asked(1, new MessageSender("c2", "bob", "Bob")), reply(2)], []))).toEqual(["0-3"]);
  });

  it("gives a stretch again as long as one starts there, with the messages it has now, and tells only those whose messages changed", () => {
    const held = [...rows(0, 3), ...rows(10, 12)];
    const known = HeldStretch.split(held, []);
    const worked: number[] = [];
    const lengths = known.map(t => computed(() => {
      worked.push(t.start);
      return t.messages().length;
    }));
    lengths.forEach(t => t());
    const later = HeldStretch.split([...held.slice(0, 4), reply(11), ...rows(20, 21)], known);
    lengths.forEach(t => t());

    expect([later[0] === known[0], later[1] === known[1]]).toEqual([true, true]);
    expect(placesOf(later)).toEqual(["0-3", "10-12", "20-21"]);
    expect(worked).toEqual([0, 10, 10]);
  });

  it("lists the places of its messages", () => {
    expect(HeldStretch.split(rows(block - 1, block + 1), []).map(t => t.places())).toEqual([[block - 1, block]]);
  });
});
