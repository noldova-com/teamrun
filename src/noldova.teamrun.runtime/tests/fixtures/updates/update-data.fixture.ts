/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { cpSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { gunzipSync } from "node:zlib";

import "@noldova/context.core";
import { type JsonObject, JsonReader } from "@noldova/context.json";

import { SampleRun } from "./sample-run.fixture.js";
import { UpdateDataMaker } from "./update-data-maker.fixture.js";

export class UpdateData {
  public static readonly folder: string = join(process.cwd(), "src", "noldova.teamrun.runtime", "tests", "data", "updates");

  private static readonly DATABASE: string = "teamrun.sqlite";

  public readonly root: string;
  public readonly contents: JsonObject;

  private constructor(root: string, contents: JsonObject) {
    this.root = root;
    this.contents = contents;
  }

  public static versions(): readonly string[] {
    return readdirSync(UpdateData.folder, { withFileTypes: true }).filter(t => t.isDirectory()).map(t => t.name);
  }

  public static copy(version: string, target: string): UpdateData {
    const root = target.replaceAll("\\", "/");
    cpSync(join(UpdateData.folder, version), target, { recursive: true });
    const packed = join(target, "modules", SampleRun.moduleId, `${UpdateData.DATABASE}.gz`);
    writeFileSync(UpdateData.databaseOf(target), gunzipSync(readFileSync(packed)));
    rmSync(packed);
    const madeIn = JsonReader.fromValue(UpdateData.readContents(version)).readString("root");
    UpdateData.moveDatabase(UpdateData.databaseOf(target), madeIn, root);
    const contents = JSON.stringify(UpdateData.readContents(version)).replaceAll(madeIn, root);
    return new UpdateData(root, JsonReader.parse(contents).toJson());
  }

  public static readContents(version: string): JsonObject {
    const file = join(UpdateData.folder, version, UpdateDataMaker.contentsFile);
    return JsonReader.parse(readFileSync(file, "utf8"), file).toJson();
  }

  public run(sql: string): number {
    using database = new DatabaseSync(UpdateData.databaseOf(this.root));
    return Number(database.prepare(sql).run().changes);
  }

  public readRows(): readonly string[] {
    using database = new DatabaseSync(UpdateData.databaseOf(this.root), { readOnly: true });
    return UpdateData.tablesOf(database).flatMap(t => database.prepare(`SELECT * FROM "${t}"`).all().map(u => `${t} ${JSON.stringify(u)}`)).sort();
  }

  public async whenIssuesReadAsync(signal: AbortSignal): Promise<void> {
    using database = new DatabaseSync(UpdateData.databaseOf(this.root), { readOnly: true });
    const left = database.prepare("SELECT position FROM earlierIssues");
    while (!signal.aborted && left.all().length > 0)
      await new Promise(resolve => setImmediate(resolve));
  }

  public readFiles(): readonly string[] {
    const folder = join(this.root, "modules", SampleRun.moduleId);
    return readdirSync(folder, { recursive: true, withFileTypes: true }).filter(t => t.isFile() && !t.name.startsWith(UpdateData.DATABASE))
      .map(t => join(t.parentPath, t.name)).map(t => `${relative(folder, t)} ${readFileSync(t).toString("base64")}`).sort();
  }

  private static databaseOf(root: string): string {
    return join(root, "modules", SampleRun.moduleId, UpdateData.DATABASE);
  }

  private static moveDatabase(file: string, from: string, to: string): void {
    using database = new DatabaseSync(file);
    for (const table of UpdateData.tablesOf(database))
      for (const { name } of database.prepare(`PRAGMA table_info("${table}")`).all()) {
        const column = `"${String(name)}"`;
        database.prepare(`UPDATE "${table}" SET ${column} = replace(${column}, ?, ?) WHERE typeof(${column}) = 'text' AND instr(${column}, ?) > 0`)
          .run(from, to, from);
      }
  }

  private static tablesOf(database: DatabaseSync): readonly string[] {
    return database.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'messageText%' ORDER BY name")
      .all().map(t => String(t["name"]));
  }
}
