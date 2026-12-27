/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class GivenIssueNote {
  public readonly groupKey: string;
  public readonly text: string;

  public constructor(groupKey: string, text: string) {
    this.groupKey = groupKey;
    this.text = text;
  }
}
