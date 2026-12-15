/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class NotedTab {
  public readonly name: string;
  public readonly note: string;
  public readonly instance: string | undefined;

  public constructor(name: string, note: string, instance: string | undefined) {
    this.name = name;
    this.note = note;
    this.instance = instance;
  }
}
