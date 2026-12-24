/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync, statSync, truncateSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

import "@noldova/context.core";

export class FileDamage {
  public static readonly KINDS: readonly FileDamage[] = [
    new FileDamage("a file cut to 60%", t => FileDamage.cut(t)),
    new FileDamage("a damaged page of messages", t => FileDamage.fillPage(t, "messages"))
  ];
  public static readonly REPLIES: FileDamage = new FileDamage("a damaged page that only a reply reads", t => FileDamage.fillPage(t, "instructionEdits"));
  public readonly title: string;
  private readonly work: (file: string) => void;

  private constructor(title: string, work: (file: string) => void) {
    this.title = title;
    this.work = work;
  }

  public breakFile(file: string): void {
    this.work(file);
  }

  private static cut(file: string): void {
    truncateSync(file, Math.floor(statSync(file).size * 0.6));
  }

  private static fillPage(file: string, table: string): void {
    const database = new DatabaseSync(file);
    try {
      const page = Number(database.prepare("SELECT rootpage FROM sqlite_schema WHERE type = 'table' AND name = ?").get(table)?.["rootpage"]);
      const size = Number(database.prepare("PRAGMA page_size").get()?.["page_size"]);
      if (!(page > 1))
        throw new Error(`The table ${table} has no page of its own.`);
      const bytes = readFileSync(file);
      bytes.fill(0xff, (page - 1) * size, page * size);
      writeFileSync(file, bytes);
    }
    finally {
      database.close();
    }
  }
}
