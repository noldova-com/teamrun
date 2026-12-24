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
    new FileDamage("a damaged page of messages", t => FileDamage.fillPages(t, ["messages"]))
  ];
  public static readonly REPLIES: FileDamage = new FileDamage("damaged pages of the flags for the person", t => FileDamage.fillPages(t, ["personFlags", "sqlite_autoindex_personFlags_1"]));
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

  private static fillPages(file: string, names: readonly string[]): void {
    const database = new DatabaseSync(file);
    try {
      const size = Number(database.prepare("PRAGMA page_size").get()?.["page_size"]);
      const bytes = readFileSync(file);
      for (const name of names) {
        const page = Number(database.prepare("SELECT rootpage FROM sqlite_schema WHERE name = ?").get(name)?.["rootpage"]);
        if (!(page > 1))
          throw new Error(`${name} has no page of its own.`);
        bytes.fill(0xff, (page - 1) * size, page * size);
      }
      writeFileSync(file, bytes);
    }
    finally {
      database.close();
    }
  }
}
