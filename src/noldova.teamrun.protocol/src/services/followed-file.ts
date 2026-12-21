/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { TreeComparison } from "../enums/tree-comparison.js";
import type { FileChangeSummary } from "../models/file-change-summary.js";
import type { FileEdit } from "../models/file-edit.js";
import { FilePathKey } from "../models/file-path-key.js";
import { FileTrail } from "../models/file-trail.js";
import { Resources } from "../resources.js";

export class FollowedFile<T extends FileEdit | FileChangeSummary> {
  private readonly left: string[] = [];
  private changes: Map<number, T> = new Map();
  private counted: Set<number> = new Set();
  private current: string;
  private firstKind: string;
  private lastKind: string;
  private isCompared: boolean = false;
  private isMovedAway: boolean = false;

  public constructor(path: string, kind: string) {
    this.current = path;
    this.firstKind = kind;
    this.lastKind = kind;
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

  public get isNew(): boolean {
    return this.firstKind === Resources.addKind;
  }

  public get isUnchanged(): boolean {
    return this.left.length > 0 && !this.isMoved
      && [...this.changes.values()].every(t => t.kind === Resources.moveKind && t.additions + t.deletions === 0);
  }

  public note(order: number, change: T, comparison: TreeComparison | null): void {
    const isLeft = FilePathKey.of(change.startPath) !== FilePathKey.of(this.current);
    const isKnown = this.changes.size > 0;
    this.changes.set(order, change);
    if (!Object.isNull(comparison) && this.isHalfOfMove(change.kind, isLeft))
      return;
    const isFirstComparison = !Object.isNull(comparison) && !this.isCompared;
    if (isKnown && isFirstComparison && comparison === TreeComparison.Cut)
      return;

    if (isKnown && isFirstComparison) {
      this.counted.clear();
      this.firstKind = change.kind;
      this.current = isLeft ? this.current : change.startPath;
    }
    this.counted.add(order);
    this.isCompared ||= isFirstComparison;
    this.isMovedAway ||= change.kind === Resources.moveKind;
    if (!isLeft)
      this.lastKind = change.kind;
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
    this.moveThrough(other.left, this.current);
  }

  public takeOver(other: FollowedFile<T>): void {
    this.absorb(other);
    this.lastKind = Resources.updateKind;
  }

  public toTrail(): FileTrail<T> {
    const changes = [...this.changes];
    return new FileTrail(this.current, this.kind, this.left, changes.map(([, change]) => change),
      changes.filter(([order]) => this.counted.has(order)).map(([, change]) => change));
  }

  private get isMoved(): boolean {
    const [start] = this.left;
    return Object.isUndefined(start) ? this.isMovedAway : FilePathKey.slashed(start) !== FilePathKey.slashed(this.current);
  }

  private get kind(): string {
    const kind = [this.firstKind, this.lastKind].includes(Resources.deleteKind) ? this.lastKind : this.firstKind;
    if ([Resources.addKind, Resources.deleteKind].includes(kind))
      return kind;
    if (this.isMoved)
      return Resources.moveKind;
    return kind === Resources.moveKind ? Resources.updateKind : kind;
  }

  private isHalfOfMove(kind: string, isLeft: boolean): boolean {
    return isLeft ? kind === Resources.deleteKind : kind === Resources.addKind && this.left.length > 0 && !this.isNew;
  }
}
