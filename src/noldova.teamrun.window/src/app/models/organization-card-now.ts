/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TeammateStatus } from "../enums/teammate-status";

export class OrganizationCardNow {
  public readonly icon: string | null;
  public readonly status: TeammateStatus | null;
  public readonly text: string;
  public readonly lasted: string | null;

  public constructor(icon: string | null, status: TeammateStatus | null, text: string, lasted: string | null) {
    this.icon = icon;
    this.status = status;
    this.text = text;
    this.lasted = lasted;
  }
}
