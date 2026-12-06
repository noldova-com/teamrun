/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ToolCall, ToolFailure, ToolFailureCode, ToolFailureException } from "@noldova/desktop.runtime";
import { Resources as CoreResources } from "@noldova/teamrun.core";

import { Resources } from "../resources.js";

export class ToolScope {
  public readonly chatId: string;
  public readonly teammateId: string | null;

  private constructor(chatId: string, teammateId: string | null) {
    this.chatId = chatId;
    this.teammateId = teammateId;
  }

  public static of(call: ToolCall): ToolScope {
    const at = call.scope.indexOf(CoreResources.toolScopeSeparator);
    if (at < 0)
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.unscopedCallRefused));
    const scoped = call.scope.slice(at + CoreResources.toolScopeSeparator.length);
    return new ToolScope(call.scope.slice(0, at), scoped === CoreResources.defaultToolScope ? null : scoped);
  }
}
