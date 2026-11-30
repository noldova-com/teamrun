/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OrganizationSaid } from "../../../src/app/models/organization-said";

describe("OrganizationSaid", () => {
  it("keeps what was said and how long ago", () => {
    const said = new OrganizationSaid("Done", "3m ago");

    expect([said.text, said.ago]).toEqual(["Done", "3m ago"]);
  });
});
