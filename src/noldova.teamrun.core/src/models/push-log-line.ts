/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PushLogLine {
  public readonly commit: string;
  public readonly seconds: number;

  public constructor(commit: string, seconds: number) {
    this.commit = commit;
    this.seconds = seconds;
  }
}
