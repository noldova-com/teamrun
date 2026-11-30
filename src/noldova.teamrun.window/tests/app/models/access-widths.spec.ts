/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AccessWidths } from "../../../src/app/models/access-widths";

describe("AccessWidths", () => {
  it("keeps the labelled, short and glyph widths", () => {
    const widths = new AccessWidths(120, 80, 32);

    expect([widths.labelled, widths.short, widths.glyph]).toEqual([120, 80, 32]);
  });
});
