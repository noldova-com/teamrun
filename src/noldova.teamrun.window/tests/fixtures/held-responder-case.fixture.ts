/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChatResponder } from "@noldova/teamrun.protocol";

export class HeldResponderCase {
  public readonly held: string;
  public readonly responder: ChatResponder | null;

  public constructor(held: string, responder: ChatResponder | null) {
    this.held = held;
    this.responder = responder;
  }
}
