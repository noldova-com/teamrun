/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import type { TeamRunApp } from "./teamrun-app.fixture.ts";

export class SavedDrafts {
  private static readonly TIMEOUT: number = 5_000;

  private readonly database: string;

  public constructor(app: TeamRunApp) {
    this.database = path.join(app.dataFolder, "modules", "teamrun", "teamrun.sqlite");
  }

  public all(): readonly string[] {
    const database = new DatabaseSync(this.database, { timeout: SavedDrafts.TIMEOUT });
    try {
      return database.prepare("SELECT json FROM drafts").all().map(t => String(t["json"]));
    }
    finally {
      database.close();
    }
  }

  public countOf(text: string): number {
    return this.all().filter(t => t.includes(text)).length;
  }
}
