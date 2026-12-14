/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class RunningWork {
  public readonly label: string;
  public readonly name: string;
  public readonly tooltip: string;
  public readonly viewName: string;

  public constructor(label: string, name: string, tooltip: string, viewName: string) {
    this.label = label;
    this.name = name;
    this.tooltip = tooltip;
    this.viewName = viewName;
  }
}
