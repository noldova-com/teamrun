/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IGitLinkReferences } from "@noldova/git.window";
import type { ILinkReferenceSource } from "@noldova/ui.components.angular";

export class FakeGitLinkReferences implements IGitLinkReferences {
  public readonly folders: (string | null)[] = [];
  private readonly source: ILinkReferenceSource;

  public constructor(source: ILinkReferenceSource) {
    this.source = source;
  }

  public referencesFor(folder: string | null): ILinkReferenceSource | null {
    this.folders.push(folder);
    return this.source;
  }
}
