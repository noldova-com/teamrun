/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ThoughtPlaceCase {
  public readonly name: string;
  public readonly toggle: string;
  public readonly openAsync: () => Promise<void>;

  public constructor(name: string, toggle: string, openAsync: () => Promise<void>) {
    this.name = name;
    this.toggle = toggle;
    this.openAsync = openAsync;
  }
}
