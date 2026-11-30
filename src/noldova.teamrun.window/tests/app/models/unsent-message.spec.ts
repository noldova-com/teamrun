/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { UnsentMessage } from "../../../src/app/models/unsent-message";

describe("UnsentMessage", () => {
  it("keeps an unsent message's provider and teammate, or none", () => {
    const made = new UnsentMessage("a1", null);

    expect([made.providerId, made.teammateId]).toEqual(["a1", null]);
  });
});
