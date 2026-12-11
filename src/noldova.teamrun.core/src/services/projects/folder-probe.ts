/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { lstat } from "node:fs/promises";
import { join, relative, sep } from "node:path";

import type { LinkedFile } from "@noldova/teamrun.protocol";

import { FolderState } from "../../enums/folder-state.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import type { FolderCheckTimings } from "../../models/folder-check-timings.js";
import { LinkedFileTurn } from "../../models/linked-file-turn.js";
import { Resources } from "../../resources.js";
import { LinkedFileHead } from "./linked-file-head.js";

export class FolderProbe {
  private readonly statAsync: (path: string) => Promise<{ isDirectory(): boolean }>;
  private readonly lstatAsync: (path: string) => Promise<{ isDirectory(): boolean; isSymbolicLink(): boolean }>;
  private readonly readFileAsync: (path: string, within: string) => Promise<LinkedFile | null>;
  private readonly timings: FolderCheckTimings;
  private readonly timer: ITimer;
  private readonly stuck: Map<string, Promise<FolderState>> = new Map();
  private readonly linkedTurns: (() => void)[] = [];
  private linkedRunning: number = 0;
  private linkedStuck: number = 0;

  public constructor(statAsync: (path: string) => Promise<{ isDirectory(): boolean }>, timings: FolderCheckTimings, timer: ITimer,
    lstatAsync: (path: string) => Promise<{ isDirectory(): boolean; isSymbolicLink(): boolean }> = lstat,
    readFileAsync: (path: string, within: string) => Promise<LinkedFile | null> = LinkedFileHead.readAsync) {
    this.statAsync = statAsync;
    this.lstatAsync = lstatAsync;
    this.readFileAsync = readFileAsync;
    this.timings = timings;
    this.timer = timer;
  }

  public async checkAsync(path: string): Promise<FolderState> {
    const check = this.stuck.get(path) ?? this.readAsync(path);
    const state = await this.withinAsync<FolderState | null>(check, this.timings.deadline, null);
    if (!Object.isNull(state))
      return state;
    if (!this.stuck.has(path))
      this.stuck.set(path, check.finally(() => this.stuck.delete(path)));
    return FolderState.Unreachable;
  }

  public async checkLinkedAsync(path: string, within: string | null = null): Promise<FolderState> {
    const held = this.stuck.get(path);
    if (!Object.isUndefined(held))
      return await this.withinAsync(held, this.timings.deadline, FolderState.Unreachable);
    if (this.linkedStuck >= Resources.maximumLinkedFolderChecks)
      return FolderState.Unreachable;
    const turn: { read: Promise<FolderState> | null; isLate: boolean } = { read: null, isLate: false };
    const read = (): Promise<FolderState> => {
      turn.read = (Object.isNull(within) ? this.readAsync(path) : this.readWithinAsync(path, within)).finally(() => this.passLinkedTurn());
      return turn.read;
    };
    const check = this.takeLinkedTurn() ? read() : this.waitLinkedTurnAsync().then(() => {
      if (!turn.isLate)
        return read();
      this.passLinkedTurn();
      return FolderState.Unreachable;
    });
    const state = await this.withinAsync<FolderState | null>(check, this.timings.deadline, null);
    if (!Object.isNull(state))
      return state;
    turn.isLate = true;
    if (!Object.isNull(turn.read) && !this.stuck.has(path)) {
      this.linkedStuck += 1;
      this.stuck.set(path, turn.read.finally(() => {
        this.linkedStuck -= 1;
        this.stuck.delete(path);
      }));
    }
    return FolderState.Unreachable;
  }

  public async readLinkedFileAsync(path: string, within: string): Promise<LinkedFile | null> {
    if (this.linkedStuck >= Resources.maximumLinkedFolderChecks)
      return null;
    const turn = new LinkedFileTurn();
    const check = this.takeLinkedTurn() ? this.startLinkedFileRead(turn, path, within) : this.waitLinkedTurnAsync().then(() => {
      if (!turn.isLate)
        return this.startLinkedFileRead(turn, path, within);
      this.passLinkedTurn();
      return null;
    });
    const file = await this.withinAsync<LinkedFile | null | undefined>(check, this.timings.deadline, undefined);
    if (!Object.isUndefined(file))
      return file;
    turn.isLate = true;
    if (!Object.isNull(turn.read)) {
      this.linkedStuck += 1;
      void turn.read.finally(() => {
        this.linkedStuck -= 1;
      });
    }
    return null;
  }

  public async withinListWaitAsync(checks: Promise<unknown>): Promise<void> {
    await this.withinAsync(checks, this.timings.listWait, null);
  }

  private readAsync(path: string): Promise<FolderState> {
    return this.statAsync(path).then(t => t.isDirectory() ? FolderState.Present : FolderState.Missing, () => FolderState.Missing);
  }

  private async readWithinAsync(path: string, root: string): Promise<FolderState> {
    let current = root;
    for (const part of relative(root, path).split(sep).filter(t => t.length > 0)) {
      current = join(current, part);
      const entry = await this.lstatAsync(current).catch(() => null);
      if (Object.isNull(entry) || entry.isSymbolicLink() || !entry.isDirectory())
        return FolderState.Missing;
    }
    return current === root ? this.readAsync(root) : FolderState.Present;
  }

  private startLinkedFileRead(turn: LinkedFileTurn, path: string, within: string): Promise<LinkedFile | null> {
    turn.read = this.readFileAsync(path, within).catch(() => null).finally(() => this.passLinkedTurn());
    return turn.read;
  }

  private takeLinkedTurn(): boolean {
    if (this.linkedRunning >= Resources.maximumLinkedFolderChecks)
      return false;
    this.linkedRunning += 1;
    return true;
  }

  private waitLinkedTurnAsync(): Promise<void> {
    return new Promise<void>(resolve => this.linkedTurns.push(resolve));
  }

  private passLinkedTurn(): void {
    const next = this.linkedTurns.shift();
    if (Object.isUndefined(next))
      this.linkedRunning -= 1;
    else
      next();
  }

  private async withinAsync<T>(work: Promise<T>, milliseconds: number, late: T): Promise<T> {
    const waited = new AbortController();
    const elapsed = this.timer.delayAsync(milliseconds, waited.signal).then(() => late, () => late);
    const result = await Promise.race([work, elapsed]);
    waited.abort();
    return result;
  }
}
