/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, type Signal, signal } from "@angular/core";

import "@noldova/context.core";
import { GitLinkReferences } from "@noldova/git.window";
import type { ILinkReferenceSource, LinkReference, LinkReferenceMatch } from "@noldova/ui.components.angular";

export class ChatLinkReferences implements ILinkReferenceSource {
  private static readonly noFiles: Signal<ILinkReferenceSource | null> = signal(null).asReadonly();
  private readonly sources: readonly ILinkReferenceSource[];

  private constructor(sources: readonly ILinkReferenceSource[]) {
    this.sources = sources;
  }

  public static of(folder: Signal<string | null>,
    files: Signal<ILinkReferenceSource | null> = ChatLinkReferences.noFiles): Signal<ILinkReferenceSource | null> {
    return computed(() => {
      const git = GitLinkReferences.of(folder());
      const file = files();
      return Object.isNull(file) ? git : new ChatLinkReferences(Object.isNull(git) ? [file] : [git, file]);
    });
  }

  public find(url: string, text: string): Signal<LinkReference | null> | null {
    for (const source of this.sources) {
      const found = source.find(url, text);
      if (!Object.isNull(found))
        return found;
    }
    return null;
  }

  public findText(text: string): readonly LinkReferenceMatch[] {
    return this.sources.flatMap(t => Object.isUndefined(t.findText) ? [] : t.findText(text));
  }
}
