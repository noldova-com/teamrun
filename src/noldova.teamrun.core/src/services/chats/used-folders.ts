/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { isAbsolute, relative, sep } from "node:path";

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";

import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { RealPlaces } from "./real-places.js";

export class UsedFolders {
  public readonly paths: readonly string[];

  private constructor(paths: readonly string[]) {
    this.paths = paths;
  }

  public static async readAsync(context: DatabaseContext): Promise<UsedFolders | null> {
    const connection = context.database.connection;
    if ((await connection.queryAsync(new SqlQuery(Resources.selectUnreadableFolders))).length > 0)
      return null;
    return new UsedFolders(await UsedFolders.listAsync(context));
  }

  public static async listAsync(context: DatabaseContext): Promise<readonly string[]> {
    return (await context.database.connection.queryAsync(new SqlQuery(Resources.selectUsedFolders))).map(t => t.readString(Resources.pathColumn));
  }

  public async namesInAsync(root: string, places: RealPlaces): Promise<ReadonlySet<string> | null> {
    const found: string[] = [];
    for (const path of [root, ...this.paths]) {
      const place = await places.readAsync(path);
      if (Object.isNull(place))
        return null;
      found.push(path, place);
    }
    const names = new Set<string>();
    const bases = found.splice(0, 2);
    for (const base of bases)
      for (const place of found) {
        const inside = relative(base, place);
        if (!isAbsolute(inside))
          names.add(inside.split(sep, 1).join(String.empty).toLowerCase());
      }
    return names;
  }
}
