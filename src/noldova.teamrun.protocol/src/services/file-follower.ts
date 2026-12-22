/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { FileBirth } from "../enums/file-birth.js";
import type { TreeComparison } from "../enums/tree-comparison.js";
import type { FileChangeSummary } from "../models/file-change-summary.js";
import type { FileEdit } from "../models/file-edit.js";
import { FilePast } from "../models/file-past.js";
import { FilePathKey } from "../models/file-path-key.js";
import type { FileTrail } from "../models/file-trail.js";
import { Resources } from "../resources.js";
import { FollowedFile } from "./followed-file.js";
import { TakenPlaces } from "./taken-places.js";

export class FileFollower<T extends FileEdit | FileChangeSummary> {
  private readonly files: Set<FollowedFile<T>> = new Set();
  private readonly byPath: Map<string, FollowedFile<T>> = new Map();
  private readonly byLeftPath: Map<string, FollowedFile<T>> = new Map();
  private readonly claimed: Set<string> = new Set();
  private readonly written: Map<string, number> = new Map();
  private count: number = 0;

  public static trailsOf<T extends FileEdit | FileChangeSummary>(groups: readonly (readonly T[])[], names: readonly string[]): readonly FileTrail<T>[] {
    const follower = new FileFollower<T>();
    for (const [index, rows] of groups.entries())
      follower.joinRows(rows, names[index] ?? String(index));
    return [...follower.files].filter(t => !t.isUnchanged).toSorted((a, b) => a.firstOrder - b.firstOrder).map(t => t.toTrail());
  }

  public get trails(): readonly FileTrail<T>[] {
    return [...this.files].toSorted((a, b) => a.firstOrder - b.firstOrder).map(t => t.toTrail());
  }

  public addTogether(changes: readonly T[], comparisons: ReadonlyMap<T, TreeComparison>): void {
    const first = this.count;
    this.count += changes.length;
    const arriving = new Set<FollowedFile<T>>();
    for (const leaves of [true, false])
      for (const [index, change] of changes.entries()) {
        if (FileFollower.leaves(change) !== leaves)
          continue;
        const file = this.fileOf(change);
        file.note(first + index, change, comparisons.get(change) ?? null);
        if (change.earlierPaths.length > 0) {
          this.depart(file, change);
          arriving.add(file);
        }
      }

    for (const file of arriving) {
      this.arrive(file);
      this.claim(file, FilePathKey.of(file.path));
    }
  }

  private joinRows(rows: readonly T[], name: string): void {
    const first = this.count;
    this.count += rows.length;
    const held = rows.map(t => new TakenPlaces<T, T>(t, this.placesOf(t)));
    for (const key of held.flatMap(t => t.keys))
      this.byPath.delete(key);

    const joined = held.map((places, index) => {
      const row = places.owner;
      const file = this.joinedFileOf(row, places, name);
      file.join(first + index, row);
      if (row.earlierPaths.length > 0)
        file.moveThrough(row.earlierPaths, row.path);
      for (const key of row.past.replaced)
        if (Object.isUndefined(places.fileAt(key)))
          file.replace(key);
      return places.ownedBy(file);
    });
    for (const places of joined)
      this.keepLeftPaths(places.owner);
    for (const places of joined)
      for (const other of places.files)
        this.merge(places.owner, other);
    for (const places of joined)
      if (this.files.has(places.owner))
        this.arrive(places.owner);
  }

  private placesOf(row: T): ReadonlyMap<string, FollowedFile<T>> {
    const places = new Map<string, FollowedFile<T>>();
    for (const key of row.past.origins) {
      const file = this.byPath.get(key);
      if (!Object.isUndefined(file))
        places.set(key, file);
    }
    return places;
  }

  private fileOf(change: T): FollowedFile<T> {
    const key = FilePathKey.of(change.startPath);
    const birth = FilePast.birthOf(change.kind);
    const known = this.byPath.get(key) ?? (birth === FileBirth.Written ? undefined : this.byLeftPath.get(key));
    if (!Object.isUndefined(known))
      return known;
    const count = (this.written.get(key) ?? 0) + (birth === FileBirth.Written ? 1 : 0);
    this.written.set(key, count);
    const file = new FollowedFile<T>(change.startPath, change.kind, birth, FilePast.identityOf(birth, change.startPath, count));
    this.files.add(file);
    this.byPath.set(key, file);
    this.claim(file, key);
    return file;
  }

  private joinedFileOf(row: T, places: TakenPlaces<T, T>, name: string): FollowedFile<T> {
    const key = FilePathKey.of(row.startPath);
    const isInItsPlace = row.past.isNew && row.past.replaced.includes(key);
    const known = isInItsPlace ? undefined : places.fileAt(key) ?? (row.past.isNew ? undefined : this.byLeftPath.get(key));
    if (!Object.isUndefined(known))
      return known;
    const file = new FollowedFile<T>(row.startPath, row.kind, row.past.birth, row.past.identityIn(name));
    this.files.add(file);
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
    if (!Object.isUndefined(replaced))
      this.merge(file, replaced);
    this.byPath.set(key, file);
  }

  private merge(file: FollowedFile<T>, other: FollowedFile<T>): void {
    if (file === other || !this.files.delete(other))
      return;
    file.absorb(other);
    this.keepLeftPaths(file);
  }

  private claim(file: FollowedFile<T>, key: string): void {
    if (this.claimed.has(key))
      return;
    this.claimed.add(key);
    file.claim(key);
  }

  private keepLeftPaths(file: FollowedFile<T>): void {
    for (const path of file.earlierPaths)
      this.byLeftPath.set(FilePathKey.of(path), file);
  }

  private static leaves(change: FileEdit | FileChangeSummary): boolean {
    return change.earlierPaths.length > 0 && change.kind !== Resources.addKind;
  }
}
