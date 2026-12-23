/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ProcessCommand } from "@noldova/teamrun.providers";

import { CountWaiter } from "./count-waiter.fixture.js";
import { UntimedVersionReader } from "./untimed-version-reader.fixture.js";
import { WatchingProcessStarter } from "./watching-process-starter.fixture.js";

export class StampedVersionReader extends UntimedVersionReader {
  private readonly starter: WatchingProcessStarter;
  private readonly ending: CountWaiter = new CountWaiter();

  public stamp: string | null = "1";
  public ended: number = 0;
  public versions: readonly (string | null)[] = [];
  public given: number = 0;
  public onRead: (() => void) | null = null;
  public beforeAnswerAsync: (() => Promise<void>) | null = null;

  public constructor(starter: WatchingProcessStarter = new WatchingProcessStarter(() => undefined)) {
    super(starter);
    this.starter = starter;
  }

  public get reads(): number {
    return this.starter.started.length;
  }

  public override async read(command: ProcessCommand, environment: NodeJS.ProcessEnv, cancel: AbortSignal | null = null): Promise<string | null> {
    if (this.given < this.versions.length) {
      const version = this.versions[this.given];
      this.given += 1;
      this.onRead?.();
      await this.beforeAnswerAsync?.();
      return Object.isUndefined(version) ? null : version;
    }
    try {
      return await super.read(command, environment, cancel);
    }
    finally {
      this.ended += 1;
      this.ending.add();
    }
  }

  public endedAt(count: number): Promise<void> {
    return this.ending.reach(count);
  }

  public override readStamp(): string | null {
    return this.stamp;
  }
}
