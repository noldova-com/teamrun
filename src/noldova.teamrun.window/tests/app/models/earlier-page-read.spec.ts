/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { EarlierPageRead } from "../../../src/app/models/earlier-page-read";

describe("EarlierPageRead", () => {
  it("is aborted once everyone who joined it has left, not when one leaves as another joins", async () => {
    const read = new EarlierPageRead(60, 90);
    const [first, second] = [new AbortController(), new AbortController()];

    read.join(90, first.signal);
    first.abort();
    read.join(61, second.signal);
    await Promise.resolve();
    const joined = read.abort.aborted;
    second.abort();
    await Promise.resolve();

    expect([joined, read.abort.aborted]).toEqual([false, true]);
  });

  it("isn't held by a row it doesn't read, nor by one already left", async () => {
    const read = new EarlierPageRead(60, 90);
    const [wanting, left, apart] = [new AbortController(), new AbortController(), new AbortController()];
    left.abort();

    read.join(90, wanting.signal);
    read.join(90, left.signal);
    read.join(60, apart.signal);
    read.join(91, apart.signal);
    wanting.abort();
    await Promise.resolve();

    expect(read.abort.aborted).toBe(true);
  });

  it("tells everyone waiting when it ends", async () => {
    const read = new EarlierPageRead(60, 90);
    const ended = Promise.all([read.ended, read.ended]);

    read.end();

    await expect(ended).resolves.toEqual([undefined, undefined]);
  });
});
