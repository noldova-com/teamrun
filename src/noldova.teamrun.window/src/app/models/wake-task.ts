/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources";

export class WakeTask {
  public readonly kind: string;
  public readonly name: string | null;
  public readonly ending: string | null;
  public readonly text: string | null;
  public readonly teammateName: string | null;

  public constructor(kind: string, name: string | null, ending: string | null, text: string | null, teammateName: string | null = null) {
    this.kind = kind;
    this.name = name;
    this.ending = ending;
    this.text = text;
    this.teammateName = teammateName;
  }

  public get hasFailed(): boolean {
    return Resources.formatWorkEnding(this.ending).startsWith(Resources.workFailedWord);
  }
}
