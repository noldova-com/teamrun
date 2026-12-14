/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class WatchedPart {
  public constructor(public readonly name: string, public readonly find: () => Element | null | undefined, public readonly isEnd: boolean = false) {
  }

  public placeIn(bounds: DOMRectReadOnly, view: DOMRectReadOnly): number {
    return this.isEnd ? bounds.bottom - view.bottom : bounds.top - view.top;
  }
}
