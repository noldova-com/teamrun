/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Required } from "./required.fixture";
import { WatchedPart } from "./watched-part.fixture";

export class AnchoredPart extends WatchedPart {
  public constructor(name: string, find: () => Element | null | undefined, private readonly anchor: () => Element | null | undefined) {
    super(name, find);
  }

  public override placeIn(bounds: DOMRectReadOnly): number {
    return bounds.top - Required.of(this.anchor()).getBoundingClientRect().top;
  }
}
