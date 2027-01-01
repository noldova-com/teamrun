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
import type { IHeldTime } from "../../interfaces/i-held-time.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import type { FolderCheckTimings } from "../../models/folder-check-timings.js";
import { LinkedFileTurn } from "../../models/linked-file-turn.js";
import { PictureRead } from "../../models/picture-read.js";
import { PictureTurn } from "../../models/picture-turn.js";
import type { ReachedFolder } from "../../models/reached-folder.js";
import { ReadProgress } from "../../models/read-progress.js";
import { Resources } from "../../resources.js";
import { StepPace } from "../step-pace.js";
import { LinkedFileHead } from "./linked-file-head.js";
import { PictureFile } from "./picture-file.js";
import { ShareWalk } from "./share-walk.js";

export class FolderProbe {
  private readonly statAsync: (path: string) => Promise<{ isDirectory(): boolean }>;
  private readonly lstatAsync: (path: string) => Promise<{ isDirectory(): boolean; isSymbolicLink(): boolean }>;
  private readonly readFileAsync: (path: string, within: string) => Promise<LinkedFile | null>;
  private readonly readPictureFileAsync: (path: string, within: string) => Promise<PictureRead>;
  private readonly walk: ShareWalk;
  private readonly timings: FolderCheckTimings;
  private readonly timer: ITimer;
  private readonly held: IHeldTime;
  private readonly stuck: Map<string, Promise<FolderState>> = new Map();
  private readonly stuckWalks: Map<string, Promise<ReachedFolder>> = new Map();
  private readonly pictures: Map<string, PictureTurn> = new Map();
  private readonly stuckFolders: Set<string> = new Set();
  private readonly linkedTurns: (() => void)[] = [];
  private linkedRunning: number = 0;
  private linkedStuck: number = 0;
  private lastFileRead: Promise<void> = Promise.resolve();

  public constructor(statAsync: (path: string) => Promise<{ isDirectory(): boolean }>, timings: FolderCheckTimings, timer: ITimer,
    lstatAsync: (path: string) => Promise<{ isDirectory(): boolean; isSymbolicLink(): boolean }> = lstat,
    readFileAsync: (path: string, within: string) => Promise<LinkedFile | null> = LinkedFileHead.readAsync,
    readPictureFileAsync: (path: string, within: string) => Promise<PictureRead> = PictureFile.readAsync,
    walk: ShareWalk = new ShareWalk(), held: IHeldTime = Resources.neverHeld) {
    this.statAsync = statAsync;
    this.lstatAsync = lstatAsync;
    this.readFileAsync = readFileAsync;
    this.readPictureFileAsync = readPictureFileAsync;
    this.walk = walk;
    this.timings = timings;
    this.timer = timer;
    this.held = held;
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

  public async followAsync(path: string, folders: readonly string[]): Promise<ReachedFolder | null> {
    const key = JSON.stringify([path, ...folders]);
    const walk = this.stuckWalks.get(key) ?? this.walk.followAsync(path, folders);
    const reached = await this.withinAsync<ReachedFolder | null>(walk, this.timings.deadline, null);
    if (Object.isNull(reached) && !this.stuckWalks.has(key))
      this.stuckWalks.set(key, walk.finally(() => this.stuckWalks.delete(key)));
    return reached;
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
    return await this.readInTurnAsync(new LinkedFileTurn(), () => this.readFileAsync(path, within).catch(() => null), null) ?? null;
  }

  public async readPictureAsync(path: string, within: string, stopping: AbortSignal): Promise<PictureRead> {
    if (this.stuckFolders.has(within))
      return PictureRead.unread;
    for (let ahead = this.pictures.get(within); !Object.isUndefined(ahead); ahead = this.pictures.get(within))
      if (ahead.isLate || !await this.withinAsync(ahead.ended.promise.then(() => true), this.timings.deadline, false, stopping))
        return PictureRead.unread;
    const turn = new PictureTurn();
    this.pictures.set(within, turn);
    try {
      return await this.readInTurnAsync(turn, () => this.readPictureFileAsync(path, within), stopping) ?? PictureRead.unread;
    }
    finally {
      if (!turn.isLate || Object.isNull(turn.read))
        this.endPicture(within, turn);
      else
        void turn.read.then(() => this.endPicture(within, turn), () => this.endPicture(within, turn));
    }
  }

  public async readFileInTurnAsync<T extends object | null>(within: string, readAsync: (progress: ReadProgress) => Promise<T>,
    stopping: AbortSignal): Promise<T | undefined> {
    const ahead = this.lastFileRead;
    const turn = Promise.withResolvers<void>();
    this.lastFileRead = turn.promise;
    await ahead;
    try {
      return await this.readWhileItAdvancesAsync(within, readAsync, stopping);
    }
    finally {
      turn.resolve();
    }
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

  private async readInTurnAsync<T>(turn: LinkedFileTurn, readAsync: () => Promise<T>, stopping: AbortSignal | null): Promise<T | undefined> {
    if (this.linkedStuck >= Resources.maximumLinkedFolderChecks)
      return undefined;
    const check = this.takeLinkedTurn() ? this.startInTurn(turn, readAsync) : this.waitLinkedTurnAsync().then(() => {
      if (!turn.isLate)
        return this.startInTurn(turn, readAsync);
      this.passLinkedTurn();
      return undefined;
    });
    const result = await this.withinAsync<T | undefined>(check, this.timings.deadline, undefined, stopping);
    if (!Object.isUndefined(result))
      return result;
    turn.isLate = true;
    if (!Object.isNull(turn.read)) {
      this.linkedStuck += 1;
      void turn.read.then(() => this.endStuck(), () => this.endStuck());
    }
    return undefined;
  }

  private async readWhileItAdvancesAsync<T extends object | null>(within: string, readAsync: (progress: ReadProgress) => Promise<T>,
    stopping: AbortSignal): Promise<T | undefined> {
    if (this.isFolderStuck(within) || this.linkedStuck >= Resources.maximumLinkedFolderChecks || !await this.takeFileTurnAsync(stopping))
      return undefined;
    if (stopping.aborted || this.isFolderStuck(within)) {
      this.passLinkedTurn();
      return undefined;
    }
    const progress = new ReadProgress();
    const read = readAsync(progress).finally(() => this.passLinkedTurn());
    let steps = -1;
    while (!stopping.aborted && progress.steps > steps) {
      steps = progress.steps;
      const result = await this.withinAsync<T | undefined>(read, this.timings.deadline, undefined, stopping);
      if (!Object.isUndefined(result))
        return result;
    }
    this.linkedStuck += 1;
    this.stuckFolders.add(within);
    void read.then(() => this.endStuckFolder(within), () => this.endStuckFolder(within));
    return undefined;
  }

  private async takeFileTurnAsync(stopping: AbortSignal): Promise<boolean> {
    if (this.takeLinkedTurn())
      return true;
    const turn = this.waitLinkedTurnAsync();
    if (await this.withinAsync(turn.then(() => true), this.timings.deadline, false, stopping))
      return true;
    void turn.then(() => this.passLinkedTurn());
    return false;
  }

  private isFolderStuck(within: string): boolean {
    return this.stuckFolders.has(within) || this.pictures.get(within)?.isLate === true;
  }

  private endStuckFolder(within: string): void {
    this.stuckFolders.delete(within);
    this.endStuck();
  }

  private startInTurn<T>(turn: LinkedFileTurn, readAsync: () => Promise<T>): Promise<T> {
    const read = readAsync().finally(() => this.passLinkedTurn());
    turn.read = read;
    return read;
  }

  private endStuck(): void {
    this.linkedStuck -= 1;
  }

  private endPicture(within: string, turn: PictureTurn): void {
    this.pictures.delete(within);
    turn.ended.resolve();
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

  private async withinAsync<T>(work: Promise<T>, milliseconds: number, late: T, stopping: AbortSignal | null = null): Promise<T> {
    const waited = new AbortController();
    const signal = Object.isNull(stopping) ? waited.signal : AbortSignal.any([waited.signal, stopping]);
    const elapsed = this.passAsync(milliseconds, signal).then(() => late, () => late);
    try {
      return await Promise.race([work, elapsed]);
    }
    finally {
      waited.abort();
    }
  }

  private async passAsync(milliseconds: number, signal: AbortSignal): Promise<void> {
    let counted = this.held.heldTime;
    await this.timer.delayAsync(milliseconds, signal);
    for (let held = this.held.heldTime; held > counted; held = this.held.heldTime) {
      const missed = held - counted;
      counted = held;
      await this.timer.delayAsync(missed, signal);
    }
    await StepPace.yieldAsync();
  }
}
