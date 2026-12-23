/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SourceChoices } from "../../../src/app/models/source-choices";

describe("SourceChoices", () => {
  it("keeps one open request for each line, and drops a closed request from every line that shows it, and only that one", () => {
    const choices = new SourceChoices();
    const read = (): readonly (string | null)[] => ["m1", "m2", "m3"].map(t => choices.requestOf(t));
    const seen = [read()];
    choices.chooseRequest("m1", "q1");
    choices.chooseRequest("m2", "q1");
    choices.chooseRequest("m3", "q2");
    seen.push(read());
    choices.dropRequest("q1");
    seen.push(read());
    choices.chooseRequest("m3", null);
    seen.push(read());

    expect(seen).toEqual([[null, null, null], ["q1", "q1", "q2"], [null, null, "q2"], [null, null, null]]);
  });

  it("opens a message while one of its entries is open, and neither another message nor one whose entry closed with a step open in it", () => {
    const choices = new SourceChoices();
    choices.expansionFor("m1:steps").activity.set(new Set([0]));
    choices.entries.set(new Set(["m1:steps", "m22:steps"]));
    const opened = ["m1", "m2", "m22"].map(t => choices.opens(t));
    choices.entries.set(new Set(["m22:steps"]));

    expect([opened, choices.opens("m1")]).toEqual([[true, false, true], false]);
  });

  it("keeps one expansion for each entry", () => {
    const choices = new SourceChoices();
    const first = choices.expansionFor("m1:files");

    expect([choices.expansionFor("m1:files") === first, choices.expansionFor("m2:files") === first]).toEqual([true, false]);
  });
});
