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
    return new UsedFolders((await connection.queryAsync(new SqlQuery(Resources.selectUsedFolders))).map(t => t.readString(Resources.pathColumn)));
  }

  public async namesInAsync(root: string, places: RealPlaces, known: Map<string, string>): Promise<ReadonlySet<string>> {
    const names = new Set<string>();
    for (const base of new Set([root, await UsedFolders.realOfAsync(root, places, known)]))
      for (const path of this.paths)
        for (const place of new Set([path, await UsedFolders.realOfAsync(path, places, known)])) {
          const inside = relative(base, place);
          if (!isAbsolute(inside))
            names.add(inside.split(sep, 1).join(String.empty).toLowerCase());
        }
    return names;
  }

  private static async realOfAsync(path: string, places: RealPlaces, known: Map<string, string>): Promise<string> {
    const place = known.get(path) ?? await places.readAsync(path);
    known.set(path, place);
    return place;
  }
}
