/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { SendPlace } from "../../../src/app/models/send-place";

describe("SendPlace", () => {
  it("is left only once the place before it is left too", async () => {
    const first = new SendPlace(null);
    const second = new SendPlace(first.left);
    const left: string[] = [];
    const both = [first.left.then(() => left.push("first")), second.left.then(() => left.push("second"))];

    second.leave();
    await Promise.resolve();
    const before = [...left];
    first.leave();
    await Promise.all(both);

    expect([first.earlier, second.earlier === first.left, before, left]).toEqual([null, true, [], ["first", "second"]]);
  });
});
