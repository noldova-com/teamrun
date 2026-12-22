/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { FileBirth } from "../enums/file-birth.js";
import { TreeComparison } from "../enums/tree-comparison.js";
import type { FileChangeSummary } from "../models/file-change-summary.js";
import type { FileEdit } from "../models/file-edit.js";
import { FilePast } from "../models/file-past.js";
import { FilePathKey } from "../models/file-path-key.js";
import { FileTrail } from "../models/file-trail.js";
import { Resources } from "../resources.js";

export class FollowedFile<T extends FileEdit | FileChangeSummary> {
  private readonly start: string;
  private readonly identity: string;
  private readonly left: string[] = [];
  private readonly origins: Set<string> = new Set();
  private readonly replaced: Set<string> = new Set();
  private changes: Map<number, T> = new Map();
  private counted: Set<number> = new Set();
  private current: string;
  private firstKind: string;
  private birth: FileBirth;
  private isCompared: boolean = false;
  private isMovedAway: boolean = false;
  private isDeleted: boolean = false;

  public constructor(path: string, kind: string, birth: FileBirth, identity: string) {
    this.start = path;
    this.current = path;
    this.firstKind = kind;
    this.birth = birth;
    this.identity = identity;
  }

  public get path(): string {
    return this.current;
  }

  public get earlierPaths(): readonly string[] {
    return this.left;
  }

  public get firstOrder(): number {
    return Math.min(...this.changes.keys());
  }

  public get isUnchanged(): boolean {
    return this.left.length > 0 && !this.isMoved
      && [...this.changes.values()].every(t => FollowedFile.onlyMoves(t) && t.additions + t.deletions === 0);
  }

  public note(order: number, change: T, comparison: TreeComparison | null): void {
    const isLeft = this.isLeft(change);
    const isKnown = this.changes.size > 0;
    this.changes.set(order, change);
    if (!Object.isNull(comparison) && this.isHalfOfMove(change.kind, isLeft))
      return;
    const isFirstComparison = !Object.isNull(comparison) && !this.isCompared;
    if (isKnown && isFirstComparison && comparison === TreeComparison.Cut)
      return;

    if (isKnown && isFirstComparison) {
      this.counted.clear();
      this.replaced.clear();
      this.firstKind = change.kind;
      this.birth = FilePast.birthOf(change.kind);
      this.isDeleted = false;
      this.current = isLeft ? this.current : change.startPath;
    }
    this.counted.add(order);
    this.isCompared ||= isFirstComparison;
    this.isMovedAway ||= change.kind === Resources.moveKind;
    if (!isLeft)
      this.turn(change.kind, change.kind === Resources.addKind && this.isDeleted);
  }

  public join(order: number, row: T): void {
    const isLeft = this.isLeft(row);
    this.changes.set(order, row);
    this.counted.add(order);
    this.isMovedAway ||= row.kind === Resources.moveKind;
    if (!isLeft)
      this.turn(row.kind, row.past.birth === FileBirth.Recreated || row.past.birth === FileBirth.Written && this.isDeleted);
  }

  public claim(key: string): void {
    this.origins.add(key);
  }

  public replace(key: string): void {
    this.replaced.add(key);
  }

  public moveThrough(paths: readonly string[], path: string): void {
    for (const earlier of [this.current, ...paths])
      if (!this.left.includes(earlier))
        this.left.push(earlier);
    this.current = path;
  }

  public absorb(other: FollowedFile<T>): void {
    this.changes = new Map([...this.changes, ...other.changes].toSorted(([a], [b]) => a - b));
    this.counted = new Set([...this.counted, ...other.counted]);
    for (const key of other.origins)
      this.origins.add(key);
    for (const key of other.birth === FileBirth.Existing ? [...other.replaced, FilePathKey.of(other.start)] : other.replaced)
      this.replaced.add(key);
    this.moveThrough(other.left, this.current);
  }

  public toTrail(): FileTrail<T> {
    const changes = [...this.changes];
    const { kind } = this;
    const isTouched = kind === Resources.moveKind && changes.some(([, t]) => t.additions + t.deletions === 0 && !FollowedFile.onlyMoves(t));
    return new FileTrail(this.current, kind, this.left, changes.map(([, change]) => change),
      changes.filter(([order]) => this.counted.has(order)).map(([, change]) => change),
      new FilePast(this.birth, [...this.origins], [...this.replaced], this.identity, isTouched));
  }

  private get isMoved(): boolean {
    return this.left.length === 0 ? this.isMovedAway : FilePathKey.slashed(this.start) !== FilePathKey.slashed(this.current);
  }

  private get kind(): string {
    if (this.isDeleted)
      return Resources.deleteKind;
    if (this.birth !== FileBirth.Existing)
      return this.replaced.has(FilePathKey.of(this.current)) ? Resources.updateKind : Resources.addKind;
    if (this.isMoved || this.isUnchanged)
      return Resources.moveKind;
    return [Resources.moveKind, Resources.deleteKind].includes(this.firstKind) ? Resources.updateKind : this.firstKind;
  }

  private isLeft(change: T): boolean {
    return FilePathKey.of(change.startPath) !== FilePathKey.of(this.current);
  }

  private turn(kind: string, isRecreated: boolean): void {
    if (isRecreated) {
      if (this.birth === FileBirth.Existing)
        this.replaced.add(FilePathKey.of(this.start));
      this.birth = FileBirth.Recreated;
    }
    this.isDeleted = kind === Resources.deleteKind;
  }

  private isHalfOfMove(kind: string, isLeft: boolean): boolean {
    return isLeft ? kind === Resources.deleteKind : kind === Resources.addKind && this.left.length > 0 && this.birth !== FileBirth.Written;
  }

  private static onlyMoves(change: FileEdit | FileChangeSummary): boolean {
    return change.kind === Resources.moveKind && !change.past.isTouched;
  }
}
