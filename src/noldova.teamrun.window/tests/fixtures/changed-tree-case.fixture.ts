/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Organization } from "@noldova/teamrun.protocol";

export class ChangedTreeCase {
  public readonly name: string;
  public readonly handle: () => HTMLElement;
  public readonly target: () => HTMLElement;
  public readonly share: number;
  public readonly changed: Organization | null;

  public constructor(name: string, handle: () => HTMLElement, target: () => HTMLElement, share: number, changed: Organization | null) {
    this.name = name;
    this.handle = handle;
    this.target = target;
    this.share = share;
    this.changed = changed;
  }
}
