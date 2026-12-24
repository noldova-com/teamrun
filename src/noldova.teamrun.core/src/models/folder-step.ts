/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class FolderStep {
  public readonly after: number;
  public readonly replies: number;

  public constructor(after: number, replies: number) {
    this.after = after;
    this.replies = replies;
  }
}
