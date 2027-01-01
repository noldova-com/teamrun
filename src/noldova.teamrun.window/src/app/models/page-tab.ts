/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IWindowPartContext } from "@noldova/desktop.window";
import type { IconName } from "@noldova/ui.components.angular";

export class PageTab {
  public readonly name: string;
  public readonly instance: string;
  public readonly icon: IconName;

  public constructor(name: string, instance: string, icon: IconName) {
    this.name = name;
    this.instance = instance;
    this.icon = icon;
  }

  public open(context: IWindowPartContext, title: string): void {
    context.openDocument(this.name, this.instance, title, { imageGlyph: this.icon });
  }

  public showIcon(context: IWindowPartContext): void {
    context.updateDocument(this.name, this.instance, { imageGlyph: this.icon });
  }
}
