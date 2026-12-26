/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageShape, MessageShapes } from "@noldova/teamrun.protocol";

import { RowShapes } from "../../../src/app/models/row-shapes";

describe("RowShapes", () => {
  const block = (start: number, length: number): MessageShapes => new MessageShapes(start, Array.from({ length }, (_, index) => new MessageShape("t", start + index, null)));

  it("gives a row's shape once its block is read, and tells that it came", () => {
    const shapes = new RowShapes();
    const before = [shapes.at(120), shapes.revision()];
    shapes.hold(block(100, 50), 150);

    expect(before).toEqual([null, 0]);
    expect([shapes.at(120)?.length, shapes.at(150), shapes.at(20), shapes.revision()]).toEqual([120, null, null, 1]);
  });

  it("asks for its blocks from the newest to the first, and again for the last one once the chat has grown", () => {
    const shapes = new RowShapes();
    const asked = [shapes.newestUnread(0), shapes.newestUnread(150)];
    shapes.hold(block(100, 50), 150);
    asked.push(shapes.newestUnread(150), shapes.newestUnread(151));
    shapes.hold(block(0, 100), 150);

    expect(asked).toEqual([null, 1, 0, 1]);
    expect([shapes.newestUnread(150), shapes.isRead(1, 150), shapes.isRead(1, 151)]).toEqual([null, true, false]);
  });

  it("forgets the blocks from a changed row on", () => {
    const shapes = new RowShapes();
    shapes.hold(block(0, 100), 250);
    shapes.hold(block(100, 100), 250);
    shapes.hold(block(200, 50), 250);
    shapes.dropFrom(120);

    expect([shapes.at(5)?.length, shapes.at(110), shapes.at(210), shapes.newestUnread(250)]).toEqual([5, null, null, 2]);
  });
});
