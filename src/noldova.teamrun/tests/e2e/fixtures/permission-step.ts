/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PermissionStep {
  public readonly item: string;
  public readonly title: string;
  public readonly risk: string;
  public readonly event: string;

  public constructor(item: string, title: string, risk: string, event: string) {
    this.item = item;
    this.title = title;
    this.risk = risk;
    this.event = event;
  }
}
