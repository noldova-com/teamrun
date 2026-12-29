/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { OrganizationParent, Teammate } from "@noldova/teamrun.protocol";

import type { OrganizationExplorerDepartment } from "../models/organization-explorer-department";

export interface IOrganizationRows {
  readonly id: string;
  readonly key: string;
  readonly name: string;
  readonly parent: OrganizationParent;
  readonly teammates: readonly Teammate[];
  readonly departments: readonly OrganizationExplorerDepartment[];
}
