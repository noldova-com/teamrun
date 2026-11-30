/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ApprovalGroup } from "../../../src/app/models/approval-group";

describe("ApprovalGroup", () => {
  it("keeps its key and the approvals' ids", () => {
    const group = new ApprovalGroup(2, ["a1", "a2"]);

    expect([group.key, group.ids]).toEqual([2, ["a1", "a2"]]);
  });
});
