/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { LinkReference, LinkReferenceState } from "@noldova/ui.components.angular";

export class LinkCard {
  public readonly reference: LinkReference;
  public readonly state: LinkReferenceState;

  public constructor(reference: LinkReference, state: LinkReferenceState) {
    this.reference = reference;
    this.state = state;
  }
}
