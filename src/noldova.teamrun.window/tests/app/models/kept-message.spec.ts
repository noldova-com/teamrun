/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Draft, DraftState, DraftWrite, MessageAttachment } from "@noldova/teamrun.protocol";

import { ComposerDraft } from "../../../src/app/models/composer-draft";
import { KeptMessage } from "../../../src/app/models/kept-message";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("KeptMessage", () => {
  const stateOf = (text: string, revision: number, write: string | null = null, writeRevision: number = revision): DraftState => new DraftState(revision,
    new Draft("c1", text, [new MessageAttachment("a.txt", "text/plain", 1, "D:/a.txt")], [], revision, SampleData.timestamp),
    Object.isNull(write) ? null : new DraftWrite(write, writeRevision, []));
  const put = (kept: KeptMessage, state: DraftState, draft: ComposerDraft = Object.isNull(state.draft) ? new ComposerDraft("c1", "", []) : ComposerDraft.from(state.draft)): string =>
    kept.on(draft, state).text;

  it("takes the place of the draft it was changed from, with that draft's files, also when its own last save is what the disk holds", () => {
    const changed = new KeptMessage("a red car", 3, "w1").on(ComposerDraft.from(new Draft("c1", "a small red car", [new MessageAttachment("a.txt", "text/plain", 1, "D:/a.txt")], [], 3,
      SampleData.timestamp)), stateOf("a small red car", 3));

    expect([changed.text, changed.attachments.map(t => t.name)]).toEqual(["a red car", ["a.txt"]]);
    expect(put(new KeptMessage("a red car", 3, "w1"), stateOf("a small red car", 4, "w1"))).toBe("a red car");
    expect(put(new KeptMessage("one line", 3, null), stateOf("one line\nremoved", 3))).toBe("one line");
  });

  it("goes below a draft that something else has changed since", () => {
    const kept = new KeptMessage("a red car", 3, "w1");

    expect([
      put(kept, stateOf("a small red car", 4)),
      put(kept, stateOf("a small red car", 4, "w2")),
      put(kept, stateOf("a small red car", 5, "w1", 4)),
      put(new KeptMessage("a red car", 3, null), stateOf("a small red car", 4, "w1")),
      put(kept, stateOf("a small red car", 3), new ComposerDraft("c1", "another window's", []))
    ]).toEqual([...Array.from({ length: 4 }, () => "a small red car\n\na red car"), "another window's\n\na red car"]);
  });

  it("isn't added to a draft that holds its lines, takes the place of one whose lines it holds, and is no part of a longer word", () => {
    expect([
      put(new KeptMessage("two\n", 1, null), stateOf("one\ntwo\nthree", 4)),
      put(new KeptMessage("one\ntwo", 1, null), stateOf("two", 4)),
      put(new KeptMessage("ok", 1, null), stateOf("look", 4)),
      put(new KeptMessage("kept", 0, null), new DraftState(0, null, null))
    ]).toEqual(["one\ntwo\nthree", "one\ntwo", "look\n\nok", "kept"]);
  });

  it("adds nothing when it is blank, and is read back as it was written", () => {
    expect(put(new KeptMessage(" \n", 3, null), stateOf("stored", 3))).toBe("stored");
    expect([new KeptMessage("a \"b\"\nc", 3, "w1"), new KeptMessage("", 0, null)].map(t => KeptMessage.parse(t.toString())))
      .toEqual([new KeptMessage("a \"b\"\nc", 3, "w1"), new KeptMessage("", 0, null)]);
  });
});
