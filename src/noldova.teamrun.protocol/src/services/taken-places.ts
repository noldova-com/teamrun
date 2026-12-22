/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { FileChangeSummary } from "../models/file-change-summary.js";
import type { FileEdit } from "../models/file-edit.js";
import type { FollowedFile } from "./followed-file.js";

export class TakenPlaces<TOwner, T extends FileEdit | FileChangeSummary> {
  private readonly byKey: ReadonlyMap<string, FollowedFile<T>>;

  public readonly owner: TOwner;

  public constructor(owner: TOwner, byKey: ReadonlyMap<string, FollowedFile<T>>) {
    this.owner = owner;
    this.byKey = byKey;
  }

  public get keys(): readonly string[] {
    return [...this.byKey.keys()];
  }

  public get files(): readonly FollowedFile<T>[] {
    return [...this.byKey.values()];
  }

  public fileAt(key: string): FollowedFile<T> | undefined {
    return this.byKey.get(key);
  }

  public ownedBy<TNext>(owner: TNext): TakenPlaces<TNext, T> {
    return new TakenPlaces<TNext, T>(owner, this.byKey);
  }
}
