/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";
import path from "node:path";
import { Worker } from "node:worker_threads";

import { StoredFiltersData } from "./stored-filters-data.ts";

export class StoredFilters {
  private static readonly MODULE_SERVICES: string = path.resolve(import.meta.dirname, "..", "..", "..", "..", "..", "app", "node_modules", "@noldova", "browser", "src", "services");
  private static readonly WORK_FOLDER: string = path.join("work", "browser");

  public static async writeAsync(dataFolder: string, rules: readonly string[]): Promise<void> {
    const workerData = new StoredFiltersData(StoredFilters.MODULE_SERVICES, path.join(dataFolder, StoredFilters.WORK_FOLDER), rules.join("\n"));
    await once(new Worker(new URL("stored-filters.worker.ts", import.meta.url), { workerData }), "exit");
  }
}
