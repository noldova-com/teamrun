/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AnsweredHistory } from "../../../src/app/models/answered-history";
import { AnsweredText } from "../../../src/app/models/answered-text";
import { Resources } from "../../../src/resources";
import { SampleFlags } from "../../fixtures/sample-flags.fixture";

describe("AnsweredHistory", () => {
  const flags = SampleFlags.answered(SampleFlags.of("f1", "Which branch?"));

  it("goes to the nearest text an undo or redo shows, also past others, and to none it never had", () => {
    const history = new AnsweredHistory(new AnsweredText("a", flags)).edited("b", []).edited("a", []).edited("c", flags);

    const nearest = history.undone("a");
    const first = nearest?.undone("a");

    expect([nearest, first, first?.redone("a"), first?.redone("c")].map(t => t?.current.flags)).toEqual([[], flags, [], flags]);
    expect([history.undone("d"), history.redone("a"), first?.undone("a")]).toEqual([null, null, null]);
  });

  it("has nothing to redo after an edit", () => {
    const undone = new AnsweredHistory(new AnsweredText("a", flags)).edited("b", []).undone("a");

    expect([undone?.redone("b")?.current.text, undone?.edited("c", []).redone("b")]).toEqual(["b", null]);
  });

  it("lets go of its oldest texts once they are too long together", () => {
    const long = "x".repeat(Resources.answeredHistoryLength - 1);
    const history = new AnsweredHistory(new AnsweredText("ab", flags)).edited("c", flags).edited(long, []).edited("", []);

    expect([history.undone(long)?.undone("c")?.current.flags, history.undone("c")?.current.flags, history.undone("ab")]).toEqual([flags, flags, null]);
  });
});
