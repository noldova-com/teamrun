/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonReader } from "@noldova/context.json";

import { Resources } from "../resources.js";
import { TeammateFallback } from "./teammate-fallback.js";

export class TeammateFallbackEdit {
  public readonly from: TeammateFallback;
  public readonly to: TeammateFallback;

  public constructor(from: TeammateFallback, to: TeammateFallback) {
    this.from = from;
    this.to = to;
  }

  public static readList(reader: JsonReader): readonly TeammateFallbackEdit[] {
    return reader.readObjectArray(Resources.fallbackEditsField)
      .map(t => new TeammateFallbackEdit(TeammateFallback.fromReader(t.readObject(Resources.fromField)),
      TeammateFallback.fromReader(t.readObject(Resources.toField))));
  }

  public toJson(): JsonObject {
    return { [Resources.fromField]: this.from.toJson(), [Resources.toField]: this.to.toJson() };
  }
}
