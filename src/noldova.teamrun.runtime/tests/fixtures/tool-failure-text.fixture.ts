/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IToolHandler, type ToolCall, ToolFailureException } from "@noldova/desktop.runtime";
import { Assert } from "@noldova/context.testing";

export class ToolFailureText {
  public static async ofAsync(tool: IToolHandler, call: ToolCall): Promise<string> {
    const thrown = await Assert.throwsAsync(() => tool.handleAsync(call), ToolFailureException);
    return `${thrown.failure.code} ${thrown.failure.message}`;
  }
}
