/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageDetail } from "@noldova/teamrun.protocol";

export class SpaceAboveCase {
  public constructor(public readonly name: string, public readonly lastTextOnly: boolean, public readonly above: string,
    public readonly detailsAt: (minute: number) => readonly MessageDetail[]) {}
}
