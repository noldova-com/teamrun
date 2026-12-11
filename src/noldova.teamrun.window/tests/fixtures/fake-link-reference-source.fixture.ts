/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { type ILinkReferenceSource, type LinkReference, LinkReferenceMatch } from "@noldova/ui.components.angular";

export class FakeLinkReferenceSource implements ILinkReferenceSource {
  private readonly references: ReadonlyMap<string, WritableSignal<LinkReference | null>>;
  private readonly marks: ReadonlyMap<string, string>;

  public constructor(references: ReadonlyMap<string, LinkReference> = new Map(), marks: ReadonlyMap<string, string> = new Map()) {
    const found = new Map<string, WritableSignal<LinkReference | null>>();
    for (const [url, reference] of references)
      found.set(url, signal<LinkReference | null>(reference));
    this.references = found;
    this.marks = marks;
  }

  private static matchesOf(text: string, mark: string, url: string): readonly LinkReferenceMatch[] {
    const start = text.indexOf(mark);
    return start < 0 ? [] : [new LinkReferenceMatch(start, mark.length, url)];
  }

  public find(url: string): Signal<LinkReference | null> | null {
    const found = this.references.get(url);
    return Object.isUndefined(found) ? null : found.asReadonly();
  }

  public fail(url: string): void {
    this.references.get(url)?.set(null);
  }

  public findText(text: string): readonly LinkReferenceMatch[] {
    return [...this.marks].flatMap(t => FakeLinkReferenceSource.matchesOf(text, t[0], t[1])).sort((t, u) => t.start - u.start);
  }
}
