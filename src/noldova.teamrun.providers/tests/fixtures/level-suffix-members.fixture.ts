/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { AcpModelMember } from "@noldova/teamrun.providers";

export class LevelSuffixMembers {
  private static readonly idPattern: RegExp = /^(.+)-(high|medium|low)$/u;
  private static readonly namePattern: RegExp = /^(.+) \((High|Medium|Low)\)$/u;

  public static memberOf(value: string, name: string): AcpModelMember | null {
    const id = LevelSuffixMembers.idPattern.exec(value);
    const label = LevelSuffixMembers.namePattern.exec(name);
    if (Object.isNull(id) || Object.isNull(label) || id[2] !== label[2]!.toLowerCase())
      return null;
    return new AcpModelMember(id[1]!, label[1]!, label[2]!);
  }
}
