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
    if (Object.isNull(id) || Object.isNull(label) || LevelSuffixMembers.groupOf(id, 2) !== LevelSuffixMembers.groupOf(label, 2).toLowerCase())
      return null;
    return new AcpModelMember(LevelSuffixMembers.groupOf(id, 1), LevelSuffixMembers.groupOf(label, 1), LevelSuffixMembers.groupOf(label, 2));
  }

  private static groupOf(match: RegExpExecArray, index: number): string {
    const group = match[index];
    if (Object.isUndefined(group))
      throw new Error(`The match "${match[0]}" has no group ${String(index)}.`);
    return group;
  }
}
