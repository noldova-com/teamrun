/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdtemp, readdir, realpath, rm } from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export class OpeningFolder {
  public static readonly PREFIX: string = "teamrun-opening-";
  public static readonly RECORD: string = "opening-run.sqlite";
  private static readonly HOLD: string = "PRAGMA locking_mode = EXCLUSIVE; CREATE TABLE openingRuns (folder TEXT NOT NULL)";
  private static readonly WRITE: string = "INSERT INTO openingRuns (folder) VALUES (?)";
  private static readonly READ: string = "SELECT folder FROM openingRuns";

  public readonly path: string;
  private readonly record: DatabaseSync;

  private constructor(folder: string, record: DatabaseSync) {
    this.path = folder;
    this.record = record;
  }

  public static async createAsync(root: string): Promise<OpeningFolder> {
    const folder = await realpath(await mkdtemp(path.join(root, OpeningFolder.PREFIX)));
    const record = new DatabaseSync(path.join(folder, OpeningFolder.RECORD));
    record.exec(OpeningFolder.HOLD);
    record.prepare(OpeningFolder.WRITE).run(folder);
    return new OpeningFolder(folder, record);
  }

  public static async isEndedRunAsync(folder: string): Promise<boolean> {
    if (!(await readdir(folder, { withFileTypes: true })).some(t => t.isFile() && t.name === OpeningFolder.RECORD))
      return false;
    const record = new DatabaseSync(path.join(folder, OpeningFolder.RECORD), { readOnly: true });
    try {
      return record.prepare(OpeningFolder.READ).all().some(t => t["folder"] === folder);
    }
    finally {
      record.close();
    }
  }

  public static async deleteAsync(folder: string): Promise<void> {
    await OpeningFolder.emptyAsync(folder);
    await rm(folder, { recursive: true, force: true });
  }

  public async removeAsync(): Promise<void> {
    await OpeningFolder.emptyAsync(this.path);
    this.record.close();
    await rm(this.path, { recursive: true, force: true });
  }

  private static async emptyAsync(folder: string): Promise<void> {
    for (const name of await readdir(folder))
      if (!name.startsWith(OpeningFolder.RECORD))
        await rm(path.join(folder, name), { recursive: true, force: true });
  }
}
