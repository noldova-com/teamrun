/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Message, MessageAuthor, MessageStatus } from "@noldova/teamrun.protocol";

import { HeldMessages } from "../../../src/app/models/held-messages";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("HeldMessages", () => {
  const message = (id: string, sequence: number): Message => new Message(id, "c1", sequence, MessageAuthor.User, null,
    MessageStatus.Completed, [], null, SampleData.timestamp, null, SampleData.timestamp);

  it("finds a message by its place and by its id, and lists them by their places however they came", () => {
    const held = new HeldMessages();
    expect(held.all).toEqual([]);
    const [first, second, third] = [message("a", 0), message("b", 1), message("c", 2)];
    [third, first, second].forEach(t => held.hold(t));
    expect(held.size).toBe(3);
    expect(held.at(1)).toBe(second);
    expect(held.at(3)).toBeNull();
    expect(held.find("c")).toBe(third);
    expect(held.find("d")).toBeNull();
    expect(held.all).toEqual([first, second, third]);
    expect(held.all).toBe(held.all);
  });

  it("lists a message that comes to an empty place after the list was read", () => {
    const held = new HeldMessages();
    held.hold(message("b", 1));
    expect(held.all.map(t => t.id)).toEqual(["b"]);
    held.hold(message("a", 0));
    expect(held.all.map(t => t.id)).toEqual(["a", "b"]);
  });

  it("gives a message's newer copy in its place, and forgets the message another one took the place of", () => {
    const held = new HeldMessages();
    [message("a", 0), message("b", 1)].forEach(t => held.hold(t));
    expect(held.all).toHaveLength(2);
    const newer = message("a", 0);
    held.hold(newer);
    expect(held.find("a")).toBe(newer);
    expect(held.all.at(0)).toBe(newer);
    const other = message("d", 1);
    held.hold(other);
    expect(held.find("b")).toBeNull();
    expect(held.find("d")).toBe(other);
    expect(held.size).toBe(2);
  });

  it("still finds messages that moved up or down by a place, one after the other", () => {
    const held = new HeldMessages();
    [message("a", 0), message("b", 1), message("c", 2)].forEach(t => held.hold(t));
    [message("new", 0), message("a", 1), message("b", 2), message("c", 3)].forEach(t => held.hold(t));
    expect(["new", "a", "b", "c"].map(t => held.find(t)?.sequence)).toEqual([0, 1, 2, 3]);
    [message("a", 0), message("b", 1), message("c", 2)].forEach(t => held.hold(t));
    held.drop(3);
    expect(["new", "a", "b", "c"].map(t => held.find(t)?.sequence)).toEqual([undefined, 0, 1, 2]);
    expect(held.all.map(t => t.id)).toEqual(["a", "b", "c"]);
  });

  it("forgets a dropped message, leaves the others when nothing stands at a place, and forgets all of them at once", () => {
    const held = new HeldMessages();
    [message("a", 0), message("b", 1)].forEach(t => held.hold(t));
    held.drop(0);
    held.drop(5);
    expect(held.find("a")).toBeNull();
    expect(held.at(0)).toBeNull();
    expect(held.all.map(t => t.id)).toEqual(["b"]);
    held.clear();
    expect(held.size).toBe(0);
    expect(held.find("b")).toBeNull();
    expect(held.all).toEqual([]);
  });
});
