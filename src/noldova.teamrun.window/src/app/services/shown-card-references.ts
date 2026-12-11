/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, signal } from "@angular/core";

import "@noldova/context.core";
import { type ILinkReferenceSource, LinkReference } from "@noldova/ui.components.angular";

export class ShownCardReferences implements ILinkReferenceSource {
  private readonly source: ILinkReferenceSource;
  private readonly url: string;
  private readonly chip: Signal<LinkReference | null>;

  public constructor(source: ILinkReferenceSource, url: string, shown: LinkReference) {
    this.source = source;
    this.url = url;
    this.chip = signal<LinkReference | null>(new LinkReference(shown.reference, shown.kind, shown.icon, {
      mark: shown.mark, isMarkPending: shown.isMarkPending, state: shown.state, title: shown.title, workItemState: shown.workItemState, hasCard: false
    })).asReadonly();
  }

  public find(url: string, text: string): Signal<LinkReference | null> | null {
    return url === this.url ? this.chip : this.source.find(url, text);
  }
}
