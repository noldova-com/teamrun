/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";
import { CreatedPullRequest } from "../created-pull-request.js";

export class MissingPullRequests {
  public readonly pullRequests: readonly CreatedPullRequest[];
  public readonly nextAt: string | null;
  public readonly sightings: number;

  public constructor(pullRequests: readonly CreatedPullRequest[], nextAt: string | null, sightings: number) {
    this.pullRequests = [...pullRequests];
    this.nextAt = nextAt;
    this.sightings = sightings;
  }

  public static fromJson(value: unknown, path?: string): MissingPullRequests {
    const reader = JsonReader.fromValue(value, path);
    return new MissingPullRequests(reader.readObjectArray(Resources.pullRequestsField).map(t => CreatedPullRequest.fromReader(t)),
      reader.readNullableString(Resources.nextAtField), reader.readInteger(Resources.sightingsField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.pullRequestsField]: this.pullRequests.map(t => t.toJson()),
      [Resources.nextAtField]: this.nextAt,
      [Resources.sightingsField]: this.sightings
    };
  }
}
