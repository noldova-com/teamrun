/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ILeftGit, LeftProcess } from "@noldova/teamrun.providers";

export class RecordingLeftGit implements ILeftGit {
  private readonly answer: Promise<void>;

  public readonly asked: LeftProcess[] = [];

  public constructor(answer: Promise<void> = Promise.resolve()) {
    this.answer = answer;
  }

  public askToStopAsync(left: LeftProcess): Promise<void> {
    this.asked.push(left);
    return this.answer;
  }
}
