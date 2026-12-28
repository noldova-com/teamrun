/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IconName } from "@noldova/ui.components.angular";

import { Resources } from "../../resources";
import type { SustainHandover } from "./sustain-handover";

export class SustainNote {
  public constructor(public readonly sequence: number, public readonly glyph: IconName, public readonly text: string,
    public readonly about: readonly string[] = [], public readonly handover: SustainHandover | null = null) {
  }

  public get opens(): boolean {
    return this.about.length > 0 || !Object.isNull(this.handover);
  }

  public get label(): string {
    return this.about.length > 0 ? Resources.sustainMoveLabel : Resources.sustainHandoverLabel;
  }

  public toggleOf(isOpen: boolean): string {
    if (this.about.length > 0)
      return isOpen ? Resources.sustainHideMove : Resources.sustainShowMove;
    return isOpen ? Resources.sustainHideHandover : Resources.sustainShowHandover;
  }
}
