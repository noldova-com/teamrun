/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, type Signal } from "@angular/core";
import "@noldova/context.core";

import { Resources } from "../../../resources";
import { PlacedMessageRow } from "./placed-message-row";

export class LightMessageRow extends PlacedMessageRow {
  public readonly card: Signal<string> = computed(() => {
    const checked = this.checkedReply();
    return [!Object.isUndefined(checked) && this.checks.isOffered(checked.chatId), this.checkedWork()?.state, this.checkLook()].join(Resources.shapeSeparator);
  });

  public get end(): string | null {
    return this.rowEnd();
  }
}
