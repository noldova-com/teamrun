/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TeammateColumnShares } from "../../../src/app/models/teammate-column-shares";

describe("TeammateColumnShares", () => {
  it("keeps the name, connection, model, effort and actions columns' shares", () => {
    const made = new TeammateColumnShares(0.3, 0.2, 0.2, 0.1, 0.2);

    expect([made.name, made.connection, made.model, made.effort, made.actions]).toEqual([0.3, 0.2, 0.2, 0.1, 0.2]);
  });
});
