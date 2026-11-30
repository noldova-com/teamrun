/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MissingImage } from "../../../src/app/models/missing-image";

describe("MissingImage", () => {
  it("keeps a missing image's text and why it is missing, by default no reason", () => {
    expect([new MissingImage("photo.png", "The file was moved."), new MissingImage("chart.png")].map(t => [t.text, t.reason]))
      .toEqual([["photo.png", "The file was moved."], ["chart.png", null]]);
  });
});
