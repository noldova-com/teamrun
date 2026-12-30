/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DatabaseSync } from "node:sqlite";
import type { Writable } from "node:stream";

import "@noldova/context.core";
import { DataDirectory, ModuleDatabase, OwnershipLock, StartProgress } from "@noldova/desktop.runtime";

import { ProfileException } from "./profile.exception.ts";

export class UpdateTimes extends StartProgress {
  private static readonly LIMIT: number = 10_000;
  private static readonly MODULE: string = "teamrun";
  private static readonly HISTORY: string = "SELECT count(*) AS applied FROM migration_history";

  private readonly now: () => number;
  private readonly times: number[] = [];
  private started: number | null = null;

  public constructor(now: () => number = () => performance.now()) {
    super(null);
    this.now = now;
  }

  public static async measureAsync(data: string, output: Writable): Promise<string> {
    const { HostedMigrations } = await import("@noldova/teamrun.runtime");
    const directory = new DataDirectory(data);
    const resources = new DisposableStack();
    try {
      resources.use(OwnershipLock.acquire(directory));
      const previous = new DatabaseSync(directory.locateModuleDatabase(UpdateTimes.MODULE), { readOnly: true });
      let applied: number;
      try {
        applied = Number(previous.prepare(UpdateTimes.HISTORY).get()?.["applied"]);
      }
      finally {
        previous.close();
      }
      const progress = new UpdateTimes();
      const start = performance.now();
      resources.use(await ModuleDatabase.openAsync(directory, UpdateTimes.MODULE, HostedMigrations.all, new Date(), output, [], progress));
      return progress.format(HostedMigrations.all.slice(applied).map(t => t.id), performance.now() - start);
    }
    finally {
      resources.dispose();
    }
  }

  public override reportUnmeasured(activity: string): void {
    if (activity === "migrate")
      this.started = this.now();
  }

  public override report(): void {
    if (!Object.isNull(this.started)) {
      this.times.push(this.now() - this.started);
      this.started = null;
    }
  }

  public format(ids: readonly string[], total: number): string {
    if (this.times.length !== ids.length)
      throw new ProfileException(`Expected timings for ${ids.length} migration steps and received ${this.times.length}.`);
    const lines = [`Database open including backup and update took ${Math.round(total)} ms.`];
    if (ids.length === 0)
      lines.push("There were no new migration steps.");
    this.times.forEach((elapsed, index) => {
      const warning = elapsed > UpdateTimes.LIMIT ? " **Over 10 seconds**" : "";
      lines.push(`- ${ids[index]} took ${Math.round(elapsed)} ms.${warning}`);
    });
    return lines.join("\n");
  }
}
