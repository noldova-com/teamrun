/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { TreeComparison } from "../enums/tree-comparison.js";
import type { FileChangeSummary } from "../models/file-change-summary.js";
import type { FileEdit } from "../models/file-edit.js";
import { FilePathKey } from "../models/file-path-key.js";
import type { FileTrail } from "../models/file-trail.js";
import { Resources } from "../resources.js";
import { FollowedFile } from "./followed-file.js";

export class FileFollower<T extends FileEdit | FileChangeSummary> {
  private readonly files: Set<FollowedFile<T>> = new Set();
  private readonly byPath: Map<string, FollowedFile<T>> = new Map();
  private readonly byLeftPath: Map<string, FollowedFile<T>> = new Map();
  private count: number = 0;

  public static trailsOf<T extends FileEdit | FileChangeSummary>(groups: readonly (readonly T[])[]): readonly FileTrail<T>[] {
    const follower = new FileFollower<T>();
    for (const changes of groups)
      follower.addTogether(changes);
    return follower.trails;
  }

  public get trails(): readonly FileTrail<T>[] {
    return [...this.files].filter(t => !t.isUnchanged).toSorted((a, b) => a.firstOrder - b.firstOrder).map(t => t.toTrail());
  }

  public addTogether(changes: readonly T[], comparisons: ReadonlyMap<T, TreeComparison> | null = null): void {
    const first = this.count;
    this.count += changes.length;
    const arriving = new Set<FollowedFile<T>>();
    for (const leaves of [true, false])
      for (const [index, change] of changes.entries()) {
        if (FileFollower.leaves(change) !== leaves)
          continue;
        const file = this.fileOf(change);
        file.note(first + index, change, comparisons?.get(change) ?? null);
        if (change.earlierPaths.length > 0) {
          this.depart(file, change);
          arriving.add(file);
        }
      }

    for (const file of arriving)
      this.arrive(file);
  }

  private fileOf(change: T): FollowedFile<T> {
    const key = FilePathKey.of(change.startPath);
    const known = this.byPath.get(key) ?? (change.kind === Resources.addKind ? undefined : this.byLeftPath.get(key));
    if (!Object.isUndefined(known))
      return known;
    const file = new FollowedFile<T>(change.startPath, change.kind);
    this.files.add(file);
    this.byPath.set(key, file);
    return file;
  }

  private depart(file: FollowedFile<T>, change: T): void {
    const key = FilePathKey.of(file.path);
    if (this.byPath.get(key) === file)
      this.byPath.delete(key);
    file.moveThrough(change.earlierPaths, change.path);
    this.keepLeftPaths(file);
  }

  private arrive(file: FollowedFile<T>): void {
    const key = FilePathKey.of(file.path);
    const replaced = this.byPath.get(key);
    if (Object.isUndefined(replaced)) {
      this.byPath.set(key, file);
      return;
    }

    const [kept, dropped] = file.isNew && !replaced.isNew ? [replaced, file] : [file, replaced];
    if (kept === replaced)
      kept.takeOver(dropped);
    else
      kept.absorb(dropped);
    this.files.delete(dropped);
    this.byPath.set(key, kept);
    this.keepLeftPaths(kept);
  }

  private keepLeftPaths(file: FollowedFile<T>): void {
    for (const path of file.earlierPaths)
      this.byLeftPath.set(FilePathKey.of(path), file);
  }

  private static leaves(change: FileEdit | FileChangeSummary): boolean {
    return change.earlierPaths.length > 0 && change.kind !== Resources.addKind;
  }
}
