/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class OpenedThoughtCase {
  public readonly name: string;
  public readonly text: string;
  public readonly title: string;
  public readonly opened: string;

  public constructor(name: string, text: string, title: string, opened: string) {
    this.name = name;
    this.text = text;
    this.title = title;
    this.opened = opened;
  }
}
