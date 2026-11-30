/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OrganizationRecipientRow } from "../../../src/app/models/organization-recipient-row";

describe("OrganizationRecipientRow", () => {
  it("keeps the teammate's id, name and status", () => {
    const row = new OrganizationRecipientRow("ada", "Ada", "Replying");

    expect([row.teammateId, row.name, row.status]).toEqual(["ada", "Ada", "Replying"]);
  });
});
