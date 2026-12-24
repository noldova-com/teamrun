/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class GroupMember {
  public readonly processId: number;
  public readonly group: number;
  public readonly start: number;
  public readonly program: string;

  public constructor(processId: number, group: number, start: number, program: string) {
    this.processId = processId;
    this.group = group;
    this.start = start;
    this.program = program;
  }
}
