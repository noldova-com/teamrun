/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { LocalToolCall } from "./local-tool-call.js";

export class LocalToolCallDraft {
  public id: string = String.empty;
  public name: string = String.empty;
  public arguments: string = String.empty;

  public toCall(index: number): LocalToolCall {
    return new LocalToolCall(this.id.length > 0 ? this.id : `call_${String(index)}`, this.name, this.arguments);
  }
}
