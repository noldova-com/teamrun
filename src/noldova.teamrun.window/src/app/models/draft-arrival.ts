/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Draft } from "@noldova/teamrun.protocol";

export class DraftArrival {
  public readonly draft: Draft | null;
  public readonly failure: string | null;

  public constructor(draft: Draft | null, failure: string | null) {
    this.draft = draft;
    this.failure = failure;
  }
}
