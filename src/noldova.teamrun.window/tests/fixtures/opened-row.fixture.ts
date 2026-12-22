/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class OpenedRow {
  public readonly title: string;
  public readonly isExpanded: boolean;
  public readonly body: string;

  public constructor(title: string, isExpanded: boolean, body: string) {
    this.title = title;
    this.isExpanded = isExpanded;
    this.body = body;
  }
}
