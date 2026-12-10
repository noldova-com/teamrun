/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatResponder, Teammate } from "@noldova/teamrun.protocol";

export class UsableResponder {
  public readonly responder: ChatResponder;
  public readonly teammate: Teammate | null;

  public constructor(responder: ChatResponder, teammate: Teammate | null) {
    this.responder = responder;
    this.teammate = teammate;
  }
}
