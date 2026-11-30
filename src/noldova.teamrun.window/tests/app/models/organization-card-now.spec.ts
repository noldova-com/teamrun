/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OrganizationCardNow } from "../../../src/app/models/organization-card-now";

describe("OrganizationCardNow", () => {
  it("keeps the icon, the text and how long it has lasted, which may be missing", () => {
    const now = [new OrganizationCardNow("edit", "Writing a reply", "2m"), new OrganizationCardNow("schedule", "Waiting", null)];

    expect(now.map(t => [t.icon, t.text, t.lasted])).toEqual([["edit", "Writing a reply", "2m"], ["schedule", "Waiting", null]]);
  });
});
