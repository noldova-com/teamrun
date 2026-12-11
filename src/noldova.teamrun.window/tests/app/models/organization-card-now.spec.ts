/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TeammateStatus } from "../../../src/app/enums/teammate-status";
import { OrganizationCardNow } from "../../../src/app/models/organization-card-now";

describe("OrganizationCardNow", () => {
  it("keeps the icon or the status its dot shows, the text and how long it has lasted, which may be missing", () => {
    const now = [new OrganizationCardNow(null, TeammateStatus.Working, "Writing a reply", "2m"), new OrganizationCardNow("schedule", null, "Waiting", null)];

    expect(now.map(t => [t.icon, t.status, t.text, t.lasted])).toEqual([[null, TeammateStatus.Working, "Writing a reply", "2m"], ["schedule", null, "Waiting", null]]);
  });
});
