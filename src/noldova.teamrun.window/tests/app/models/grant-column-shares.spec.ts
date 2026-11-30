/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { GrantColumnShares } from "../../../src/app/models/grant-column-shares";

describe("GrantColumnShares", () => {
  it("keeps the app, chat, granted and actions columns' shares", () => {
    const shares = new GrantColumnShares(0.3, 0.3, 0.2, 0.2);

    expect([shares.app, shares.chat, shares.granted, shares.actions]).toEqual([0.3, 0.3, 0.2, 0.2]);
  });
});
