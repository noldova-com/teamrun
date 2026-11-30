/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FoldWidths } from "../../../src/app/models/fold-widths";

describe("FoldWidths", () => {
  it("gives its full width unfolded and its folded width folded", () => {
    const widths = new FoldWidths(240, 48);

    expect([widths.widthAt(false), widths.widthAt(true)]).toEqual([240, 48]);
  });
});
