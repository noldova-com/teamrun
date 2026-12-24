/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type ILog, type ITimer, Resources as CoreResources, SaveUnfinishedException } from "@noldova/teamrun.core";

import type { IDiskWaitNotice } from "../interfaces/i-disk-wait-notice.js";
import { Resources } from "../resources.js";

export class DiskWaits {
  private readonly timer: ITimer;
  private readonly notice: IDiskWaitNotice | null;
  private readonly log: ILog | null;
  private readonly closing: AbortController = new AbortController();
  private flushing: Promise<void> | null = null;
  private asked: number = 0;
  private late: number = 0;
  private returning: number = 0;

  public constructor(timer: ITimer, notice: IDiskWaitNotice | null = null, log: ILog | null = null) {
    this.timer = timer;
    this.notice = notice;
    this.log = log;
  }

  public now(): number {
    return this.timer.now();
  }

  public noteHold(writer: string, started: number): void {
    const held = this.timer.now() - started;
    if (held > Resources.slowSaveLimit)
      this.log?.write(Resources.formatDatabaseHeld(writer, Math.round(held)));
  }

  public async followAsync<T>(work: Promise<T>, waiter: string): Promise<T> {
    const ended = new AbortController();
    void this.watchAsync(ended.signal);
    void this.logAsync(waiter, ended.signal);
    try {
      return await work;
    }
    finally {
      ended.abort();
    }
  }

  public async followReturnAsync(returned: Promise<void>): Promise<void> {
    this.returning++;
    this.tell();
    try {
      await this.followAsync(returned, Resources.returnWaiter);
    }
    finally {
      this.returning--;
      this.tell();
    }
  }

  public flushAgainAsync(flushAsync: () => Promise<void>): Promise<void> {
    this.asked++;
    this.flushing ??= this.flushAllAsync(flushAsync);
    return this.flushing;
  }

  public close(): void {
    this.closing.abort();
  }

  private async flushAllAsync(flushAsync: () => Promise<void>): Promise<void> {
    let covered = 0;
    try {
      while (covered !== this.asked) {
        const asked = this.asked;
        if (await this.tryAsync(flushAsync))
          covered = asked;
        else
          await this.pauseAsync(Resources.diskRetryPause, this.closing.signal);
      }
    }
    finally {
      this.flushing = null;
    }
  }

  private async tryAsync(flushAsync: () => Promise<void>): Promise<boolean> {
    try {
      await flushAsync();
      return true;
    }
    catch (error) {
      if (this.closing.signal.aborted)
        throw new SaveUnfinishedException(CoreResources.formatFailureReason(error));
      return false;
    }
  }

  private async watchAsync(ended: AbortSignal): Promise<void> {
    await this.pauseAsync(Resources.diskWaitNoticeDelay, ended);
    if (ended.aborted)
      return;
    this.late++;
    if (this.late === 1)
      this.tell();
    ended.addEventListener(Resources.abortEvent, () => {
      this.late--;
      if (this.late === 0)
        this.notice?.hide();
    }, { once: true });
  }

  private async logAsync(waiter: string, ended: AbortSignal): Promise<void> {
    const started = this.timer.now();
    await this.pauseAsync(Resources.slowSaveLimit, ended);
    if (ended.aborted)
      return;
    this.log?.write(Resources.formatSaveWaits(waiter, Resources.slowSaveLimit));
    ended.addEventListener(Resources.abortEvent, () => this.log?.write(Resources.formatSaveWaited(waiter, Math.round(this.timer.now() - started))), { once: true });
  }

  private tell(): void {
    if (this.late > 0)
      this.notice?.show(this.returning > 0);
  }

  private async pauseAsync(milliseconds: number, signal: AbortSignal): Promise<void> {
    await this.timer.delayAsync(milliseconds, signal).catch(() => undefined);
  }
}
