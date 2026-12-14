/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ComposerDraft } from "../../../src/app/models/composer-draft";
import { DraftReading } from "../../../src/app/models/draft-reading";

describe("DraftReading", () => {
  it("keeps the last draft typed meanwhile until it is empty or forgotten", () => {
    const reading = new DraftReading();
    const typed = new ComposerDraft("c1", "hello", []);

    const states = [reading.typed];
    reading.keep(typed);
    states.push(reading.typed);
    reading.keep(new ComposerDraft("c1", " ", []));
    states.push(reading.typed);
    reading.keep(typed);
    reading.forget();
    states.push(reading.typed);

    expect(states).toEqual([null, typed, null, null]);
  });

  it("settles once it ends", async () => {
    const reading = new DraftReading();

    reading.end();

    await expect(reading.ended).resolves.toBeUndefined();
  });
});
