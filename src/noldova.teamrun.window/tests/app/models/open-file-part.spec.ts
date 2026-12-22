/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DiffLine, DiffLineKind } from "@noldova/teamrun.protocol";

import { OpenFilePart } from "../../../src/app/models/open-file-part";

describe("OpenFilePart", () => {
  const line = new DiffLine(DiffLineKind.Added, "one");
  const unread = new OpenFilePart("a.ts", "m1", [], false);
  const first = new OpenFilePart("a.ts", "m1", [line], true);
  const second = new OpenFilePart("a.ts", "m2", [line], true);
  const other = new OpenFilePart("b.ts", "m2", [line], true);

  it("keeps what a part showed until it is read whole, and then shows the read one", () => {
    const read = new OpenFilePart("a.ts", "m1", [line, line], true);

    expect([OpenFilePart.shownOf([unread], [first]), OpenFilePart.shownOf([read], [first])]).toEqual([[first], [read]]);
    expect(OpenFilePart.shownOf([unread], [first])[0]).toBe(first);
  });

  it("holds a new part back while an earlier one of its file shows nothing yet, but no other file's, and none it showed before", () => {
    expect(OpenFilePart.shownOf([unread, second, other], [])).toEqual([other]);
    expect(OpenFilePart.shownOf([unread, second], [second])).toEqual([second]);
  });

  it("drops what no longer is open", () => {
    expect(OpenFilePart.shownOf([other], [first, other])).toEqual([other]);
  });
});
