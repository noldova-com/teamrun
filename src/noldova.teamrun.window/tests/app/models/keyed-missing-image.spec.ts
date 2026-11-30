/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { KeyedMissingImage } from "../../../src/app/models/keyed-missing-image";
import { MissingImage } from "../../../src/app/models/missing-image";

describe("KeyedMissingImage", () => {
  it("keeps a missing image with its key", () => {
    const missing = new MissingImage("photo.png", "The file was moved.");
    const keyed = new KeyedMissingImage(2, missing);

    expect([keyed.key, keyed.missing]).toEqual([2, missing]);
  });
});
