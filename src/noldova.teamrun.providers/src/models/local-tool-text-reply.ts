/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { LocalToolCall } from "./local-tool-call.js";

export class LocalToolTextReply {
  public readonly text: string;
  public readonly calls: readonly LocalToolCall[];

  public constructor(text: string, calls: readonly LocalToolCall[]) {
    this.text = text;
    this.calls = [...calls];
  }
}
