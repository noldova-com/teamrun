/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IssueName } from "./issue-name.js";

export class IssueMention {
  public readonly teammateId: string;
  public readonly name: IssueName;
  public readonly namedAt: string;

  public constructor(teammateId: string, name: IssueName, namedAt: string) {
    this.teammateId = teammateId;
    this.name = name;
    this.namedAt = namedAt;
  }
}
