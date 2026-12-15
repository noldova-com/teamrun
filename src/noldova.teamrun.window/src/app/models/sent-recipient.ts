/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Teammate } from "@noldova/teamrun.protocol";

export class SentRecipient {
  public readonly teammateId: string | null;
  public readonly name: string;

  public constructor(teammateId: string | null, name: string) {
    this.teammateId = teammateId;
    this.name = name;
  }

  public nameIn(teammates: readonly Teammate[]): string {
    return teammates.find(t => t.id === this.teammateId)?.name ?? this.name;
  }
}
