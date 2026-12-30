/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ITurnListener } from "@noldova/teamrun.core";

import type { TaskOutputFollower } from "../services/task-output-follower.js";

export class RunningClaudeTask {
  public readonly command: string;
  public readonly description: string | null;
  public readonly toolUseId: string | undefined;
  public readonly stop: () => Promise<void>;
  public readonly listener: ITurnListener;
  public follower: TaskOutputFollower | null = null;
  private readonly entries: Set<string> = new Set();
  private asked: boolean = false;

  public constructor(command: string, description: string | null, toolUseId: string | undefined, stop: () => Promise<void>, listener: ITurnListener) {
    this.command = command;
    this.description = description;
    this.toolUseId = toolUseId;
    this.stop = stop;
    this.listener = listener;
  }

  public get isStopAsked(): boolean {
    return this.asked;
  }

  public noteEntry(entryId: string): void {
    this.entries.add(entryId);
  }

  public startedBefore(entryId: string): boolean {
    return this.entries.has(entryId);
  }

  public async stopAskedAsync(): Promise<void> {
    this.asked = true;
    try {
      await this.stop();
    }
    catch (error) {
      this.asked = false;
      throw error;
    }
  }
}
