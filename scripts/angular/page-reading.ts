/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { IActivePage } from "./interfaces/i-active-page.ts";

export class PageReading {
  public readonly id: string;
  public readonly file: string;
  public readonly runningMs: number;
  public readonly sinceReportMs: number;
  public readonly gapMs?: number;
  public readonly frames?: number;
  public readonly frameMs?: number;
  public readonly commands?: readonly string[];

  public constructor(id: string, page: IActivePage, now: number) {
    this.id = id;
    this.file = page.file;
    this.runningMs = now - page.start;
    this.sinceReportMs = now - page.seen;
    if (!Object.isUndefined(page.sample)) {
      this.gapMs = page.sample.gapMs;
      this.frames = page.sample.frames;
      this.frameMs = page.sample.frameMs;
      this.commands = page.sample.commands;
    }
  }
}
