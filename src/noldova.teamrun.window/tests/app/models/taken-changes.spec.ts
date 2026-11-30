/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TakenChanges } from "../../../src/app/models/taken-changes";

describe("TakenChanges", () => {
  it("keeps a message and which of its changes were taken", () => {
    const changed = new Set([0, 2]);
    const taken = new TakenChanges("m1", changed);

    expect([taken.messageId, taken.changed]).toEqual(["m1", changed]);
  });
});
