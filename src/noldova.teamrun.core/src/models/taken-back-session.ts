/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

import type { ForkRequest } from "./fork-request.js";

export class TakenBackSession {
  public readonly teammateId: string | null;
  public readonly name: string | null;
  public readonly last: Message | null;
  public readonly isUntouched: boolean;
  public readonly request: ForkRequest | null;
  public readonly obstacle: string | null;
  public readonly left: ReadonlyMap<string, string>;
  public readonly isResumed: boolean;

  public constructor(teammateId: string | null, name: string | null, last: Message | null, isUntouched: boolean, request: ForkRequest | null,
    obstacle: string | null, left: ReadonlyMap<string, string>, isResumed: boolean) {
    this.teammateId = teammateId;
    this.name = name;
    this.last = last;
    this.isUntouched = isUntouched;
    this.request = request;
    this.obstacle = obstacle;
    this.left = left;
    this.isResumed = isResumed;
  }

  public get isLost(): boolean {
    return !Object.isNull(this.obstacle);
  }
}
