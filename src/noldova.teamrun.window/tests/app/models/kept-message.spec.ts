/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { KeptText } from "@noldova/desktop.protocol";
import { AnsweredFlag, Draft, DraftState, DraftWrite, MessageAttachment } from "@noldova/teamrun.protocol";

import { ComposerDraft } from "../../../src/app/models/composer-draft";
import { KeptMessage } from "../../../src/app/models/kept-message";
import { Required } from "../../fixtures/required.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("KeptMessage", () => {
  const stateOf = (text: string, revision: number, write: string | null = null, last: DraftWrite | null = null): DraftState => new DraftState(revision,
    new Draft("c1", text, [new MessageAttachment("a.txt", "text/plain", 1, "D:/a.txt")], [], revision, SampleData.timestamp, [], write), last);
  const message = (text: string, revision: number, writeId: string | null, held: readonly string[] = [], key: string = "k1"): KeptMessage => new KeptMessage(key, "c1", text, revision, writeId, held);
  const put = (kept: KeptMessage, state: DraftState, draft: ComposerDraft = Object.isNull(state.draft) ? new ComposerDraft("c1", "", []) : ComposerDraft.from(state.draft)): string =>
    kept.on(draft, state).text;

  it("takes the place of the draft it was changed from, with that draft's files, also when a save of its own window stored that one", () => {
    const changed = message("a red car", 3, "w1").on(ComposerDraft.from(new Draft("c1", "a small red car", [new MessageAttachment("a.txt", "text/plain", 1, "D:/a.txt")], [], 3,
      SampleData.timestamp)), stateOf("a small red car", 3));

    expect([changed.text, changed.attachments.map(t => t.name)]).toEqual(["a red car", ["a.txt"]]);
    expect(put(message("a red car", 3, "w1"), stateOf("a small red car", 4, "w1"))).toBe("a red car");
    expect(put(message("one line", 3, null), stateOf("one line\nremoved", 3))).toBe("one line");
    expect(put(message("one line", 3, "w1"), stateOf("one line\nremoved", 4, "w1"))).toBe("one line");
  });

  it("takes the place of a draft that names no save only when its window's last save stored that draft", () => {
    const kept = message("a red car", 3, "w1");
    const below = "a small red car\n\na red car";

    expect([
      put(kept, stateOf("a small red car", 4, null, new DraftWrite("w1", 4, []))),
      put(kept, stateOf("a small red car", 5, null, new DraftWrite("w1", 4, []))),
      put(kept, stateOf("a small red car", 4, "w2", new DraftWrite("w1", 4, [])))
    ]).toEqual(["a red car", below, below]);
  });

  it("takes the place of its draft before the other kept texts join it, in whichever order they were kept", () => {
    const state = stateOf("one line\nremoved", 4, "w1");
    const own = message("one line", 3, "w1");
    const others = [message("first", 1, null, [], "k2"), message("second", 2, "w2", [], "k3")];
    const joined = (kept: readonly KeptMessage[]): string => KeptMessage.allOn(kept, ComposerDraft.from(Required.of(state.draft)), state).text;

    expect([joined([own, ...others]), joined([...others, own])]).toEqual(Array.from({ length: 2 }, () => "one line\n\nfirst\n\nsecond"));
  });

  it.each([["Hello wor", "Hello world"], ["one line\nremoved", "one line"]])(
    "is kept whole and once beside another text that was changed from the same draft %j, in either order", (stored, typed) => {
    const state = stateOf(stored, 1, "w1");
    const own = message(typed, 0, "w1");
    const other = message("other", 1, null, [], "k2");
    const joined = (kept: readonly KeptMessage[]): string => KeptMessage.allOn(kept, ComposerDraft.from(Required.of(state.draft)), state).text;

    expect([joined([own, other]), joined([other, own])]).toEqual([`${typed}\n\nother`, `other\n\n${typed}`]);
  });

  it("goes below a draft that something else has changed since", () => {
    const kept = message("a red car", 3, "w1");

    expect([
      put(kept, stateOf("a small red car", 4)),
      put(kept, stateOf("a small red car", 4, "w2")),
      put(kept, stateOf("a small red car", 5, "w2", new DraftWrite("w1", 4, []))),
      put(message("a red car", 3, null), stateOf("a small red car", 4, "w1")),
      put(kept, stateOf("a small red car", 3), new ComposerDraft("c1", "another window's", []))
    ]).toEqual([...Array.from({ length: 4 }, () => "a small red car\n\na red car"), "another window's\n\na red car"]);
  });

  it("isn't added to a draft that holds its lines, takes the place of one whose lines it holds, and is no part of a longer word", () => {
    expect([
      put(message("two\n", 1, null), stateOf("one\ntwo\nthree", 4)),
      put(message("one\ntwo", 1, null), stateOf("two", 4)),
      put(message("ok", 1, null), stateOf("look", 4)),
      put(message("kept", 0, null), new DraftState(0, null, null))
    ]).toEqual(["one\ntwo\nthree", "one\ntwo", "look\n\nok", "kept"]);
  });

  it("adds nothing when it is blank, and is read back as it was handed over", () => {
    const kept = message("a \"b\"\nc", 3, "w1", ["k2", "k3"]).toKept("its name", true);

    expect(put(message(" \n", 3, null), stateOf("stored", 3))).toBe("stored");
    expect([kept.key, kept.name, kept.hasFiles, KeptMessage.from(kept).keys]).toEqual(["k1", "its name", true, ["k1", "k2", "k3"]]);
    expect(KeptMessage.from(kept)).toEqual(message("a \"b\"\nc", 3, "w1", ["k2", "k3"]));
  });

  it("keeps the flags its text answers beside those of the draft it joins, and is read without them as an earlier version kept it", () => {
    const first = new AnsweredFlag("f1", "Which branch?");
    const answering = (text: string, revision: number): KeptMessage => new KeptMessage("k1", "c1", text, revision, null, [], [first]);
    const on = (kept: KeptMessage, text: string): readonly string[] =>
      kept.on(new ComposerDraft("c1", text, [], [new AnsweredFlag("f2", "Which price?")]), stateOf(text, 3)).answeredFlags.map(t => t.id);
    const kept = answering("one", 3).toKept("its name", false);
    const earlier = new KeptText("k1", "its name", JSON.stringify({ chat: "c1", text: "one", revision: 3, write: null, held: [] }), false);

    expect([on(answering("one", 3), "two"), on(answering("one", 1), "one\ntwo"), on(answering("one\ntwo", 1), "two"), on(answering("one", 1), "two")])
      .toEqual([["f1"], ["f2", "f1"], ["f1", "f2"], ["f2", "f1"]]);
    expect([KeptMessage.from(kept).answeredFlags, KeptMessage.from(earlier).answeredFlags]).toEqual([[first], []]);
  });

  it("is left out when a later message already holds it", () => {
    const all = [message("first", 1, null), message("other", 1, null, [], "k2"), message("first and more", 1, null, ["k1"], "k3")];

    expect(KeptMessage.withoutHeld(all).map(t => t.text)).toEqual(["other", "first and more"]);
  });
});
