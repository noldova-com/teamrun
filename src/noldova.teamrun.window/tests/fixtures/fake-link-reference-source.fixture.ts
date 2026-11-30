/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Signal } from "@angular/core";

import type { ILinkReferenceSource, LinkReference, LinkReferenceMatch } from "@noldova/ui.components.angular";

export class FakeLinkReferenceSource implements ILinkReferenceSource {
  private readonly url: string;
  private readonly found: Signal<LinkReference | null>;

  public constructor(url: string, found: Signal<LinkReference | null>) {
    this.url = url;
    this.found = found;
  }

  public find(url: string): Signal<LinkReference | null> | null {
    return url === this.url ? this.found : null;
  }

  public findText(): readonly LinkReferenceMatch[] {
    return [];
  }
}
