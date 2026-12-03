/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import "@noldova/context.core";
import { Assert } from "@noldova/context.testing";
import { ReplyCheckpoints, WorkFolder } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";

import type { CoreHost } from "./core-host.fixture.js";
import { FakeCheckpoints } from "./fake-checkpoints.fixture.js";

export class CheckpointedFolder {
  public readonly service: FakeCheckpoints = new FakeCheckpoints();
  public readonly timer: ManualTimer = new ManualTimer();
  public readonly checkpoints: ReplyCheckpoints = new ReplyCheckpoints(this.service, this.timer);
  public readonly folder: WorkFolder;

  public constructor(host: CoreHost) {
    const path = join(host.directory.path, "work");
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, "notes.md"), "first\n");
    this.folder = new WorkFolder("work", path);
  }

  public async captureAsync(): Promise<string> {
    const captured = await this.checkpoints.captureAsync(this.folder, "r1");
    Assert.isNotNull(captured.checkpoint);
    return captured.checkpoint.id;
  }
}
