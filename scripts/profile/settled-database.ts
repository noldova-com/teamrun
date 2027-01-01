/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { statSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLOutputValue } from "node:sqlite";
import { setTimeout as delay } from "node:timers/promises";

import { FirstLaunchRecord } from "./first-launch-record.ts";
import { ModuleDatabases } from "./module-databases.ts";
import { ProfileException } from "./profile.exception.ts";

export class SettledDatabase {
  private static readonly TABLE: string = "owedReclaims";
  private static readonly QUERY: string = "SELECT work FROM owedReclaims ORDER BY work";
  private static readonly PROGRESS: ReadonlyMap<string, string> = new Map([
    ["messageContentUses", "SELECT count(*) AS state FROM messageContentUses WHERE contentId = 0"],
    ["messageLights", "SELECT count(*) AS state FROM messageLights"],
    ["earlierPushes", "SELECT position AS state FROM earlierPushes"],
    ["earlierIssues", "SELECT position AS state FROM earlierIssues"]
  ]);
  private static readonly VACUUM: string = "vacuum";
  private static readonly POLL: number = 2000;
  private static readonly CALM_POLLS: number = 5;
  private static readonly STILL_POLLS: number = 45;
  private static readonly LIMIT: number = 3_000_000;

  private readonly file: string;

  public constructor(data: string) {
    this.file = path.join(data, ...FirstLaunchRecord.DATABASE);
  }

  public async waitAsync(): Promise<number> {
    const started = Date.now();
    let state = "";
    let polls = 0;
    while (Date.now() - started < SettledDatabase.LIMIT) {
      await delay(SettledDatabase.POLL);
      const work = this.readWork();
      const next = `${work.join(",")} ${statSync(this.file).size} ${this.readProgress()}`;
      polls = next === state ? polls + 1 : 0;
      state = next;
      if (work.length === 0 ? polls >= SettledDatabase.CALM_POLLS : work.every(t => t === SettledDatabase.VACUUM) && polls >= SettledDatabase.STILL_POLLS)
        return Date.now() - started;
    }
    throw new ProfileException(`The app didn't finish tidying up the made-up database within ${SettledDatabase.LIMIT / 60_000} minutes; `
      + `left: ${this.readWork().join(", ")}.`);
  }

  private readWork(): readonly string[] {
    return this.readAll(SettledDatabase.TABLE, SettledDatabase.QUERY).map(t => String(t["work"]));
  }

  private readProgress(): string {
    return [...SettledDatabase.PROGRESS].map(([table, query]) => this.readAll(table, query).map(t => String(t["state"])).join(",")).join(" ");
  }

  private readAll(table: string, query: string): readonly Record<string, SQLOutputValue>[] {
    const database = new DatabaseSync(this.file, { readOnly: true });
    try {
      return ModuleDatabases.hasTable(database, table) ? database.prepare(query).all() : [];
    }
    finally {
      database.close();
    }
  }
}
