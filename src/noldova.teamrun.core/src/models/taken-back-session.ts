/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ForkRequest } from "./fork-request.js";

export class TakenBackSession {
  public readonly teammateId: string;
  public readonly isContinued: boolean;
  public readonly request: ForkRequest | null;

  public constructor(teammateId: string, isContinued: boolean, request: ForkRequest | null) {
    this.teammateId = teammateId;
    this.isContinued = isContinued;
    this.request = request;
  }
}
