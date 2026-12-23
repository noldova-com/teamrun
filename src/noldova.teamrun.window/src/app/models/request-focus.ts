/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources";
import { CommandTargetsService } from "../services/command-targets.service";

export class RequestFocus {
  public static moveOn(context: IWindowPartContext, chatId: string, places: readonly (Element | null)[]): boolean {
    const next = places.map(t => t?.querySelector<HTMLElement>(Resources.answerLineNextSelector)).find(t => !Object.isNullOrUndefined(t));
    if (!Object.isNullOrUndefined(next)) {
      next.focus();
      return true;
    }
    const targets = CommandTargetsService.of(context);
    if (!targets.canFocusComposer(chatId))
      return false;
    targets.focusComposer(chatId);
    return true;
  }
}
