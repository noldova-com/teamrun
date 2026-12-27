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
  public static readonly hostScheme: string = "git-azure-devops:";

  public readonly folders: (string | null)[] = [];
  public readonly opened: string[] = [];
  private readonly sourceOf: (folder: string | null) => ILinkReferenceSource;
  private readonly hostPrefix: string;

  public constructor(source: ILinkReferenceSource, sourceOf: (folder: string | null) => ILinkReferenceSource = () => source,
    hostPrefix: string = FakeGitLinkReferences.hostScheme) {
    this.sourceOf = sourceOf;
    this.hostPrefix = hostPrefix;
  }

  public referencesFor(folder: string | null): ILinkReferenceSource | null {
    this.folders.push(folder);
    return this.sourceOf(folder);
  }

  public opens(folder: string, url: string): boolean {
    if (!url.startsWith(this.hostPrefix))
      return false;
    this.opened.push(`${folder} ${url}`);
    return true;
  }
}
