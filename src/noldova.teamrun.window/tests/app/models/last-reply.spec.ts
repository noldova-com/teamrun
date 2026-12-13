/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Message, MessageAuthor, MessageStatus, ObservedSettings, Provenance, RequestedSettings } from "@noldova/teamrun.protocol";

import { LastReply } from "../../../src/app/models/last-reply";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("LastReply", () => {
  const asked = new Message("m1", "c1", 3, MessageAuthor.User, null, MessageStatus.Completed, [], null, SampleData.timestamp, null, SampleData.timestamp);
  const unrecorded = new Provenance("a1", new RequestedSettings("codex", null, null), new ObservedSettings(null, null, null, null), null, false);
  const failed = new Message("r1", "c1", 4, MessageAuthor.Provider, "m1", MessageStatus.Failed, [], unrecorded, SampleData.timestamp, null,
    SampleData.timestamp, [], "ada", "ada");

  it("reads a teammate's reply even when it recorded no session or model, and nothing from another author's message", () => {
    expect(LastReply.ofMessage(failed)).toEqual(new LastReply("c1", "ada", 4));
    expect(LastReply.ofMessage(asked)).toBeNull();
  });

  it("keeps the latest reply of each teammate in a chat, and ignores an older one, the same one or none", () => {
    const first = new LastReply("c1", "ada", 4);
    const others = [new LastReply("c1", null, 2), new LastReply("c2", "ada", 1)];
    const all = others.reduce<readonly LastReply[]>((merged, t) => LastReply.merge(merged, t), [first]);

    expect(all).toEqual([first, ...others]);
    expect(LastReply.merge(all, new LastReply("c1", "ada", 3))).toBe(all);
    expect(LastReply.merge(all, new LastReply("c1", "ada", 4))).toBe(all);
    expect(LastReply.merge(all, null)).toBe(all);
    expect(LastReply.merge(all, new LastReply("c1", "ada", 5))).toEqual([...others, new LastReply("c1", "ada", 5)]);
  });
});
