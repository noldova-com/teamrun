/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class PullRequestEndParams {
  public readonly url: string;
  public readonly title: string;
  public readonly mergedAt: string | null;
  public readonly sightings: number | null;

  public constructor(url: string, title: string, mergedAt: string | null, sightings: number | null = null) {
    ArgumentException.throwIfNullOrWhitespace(url, Resources.urlField);

    this.url = url;
    this.title = title;
    this.mergedAt = mergedAt;
    this.sightings = sightings;
  }

  public static fromJson(value: unknown, path?: string): PullRequestEndParams {
    const reader = JsonReader.fromValue(value, path);
    return new PullRequestEndParams(reader.readNonBlankString(Resources.urlField), reader.readString(Resources.titleField),
      reader.readNullableString(Resources.mergedAtField), reader.readNullableInteger(Resources.sightingsField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.urlField]: this.url,
      [Resources.titleField]: this.title,
      [Resources.mergedAtField]: this.mergedAt,
      [Resources.sightingsField]: this.sightings
    };
  }
}
