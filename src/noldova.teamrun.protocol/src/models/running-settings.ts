/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class RunningSettings {
  public readonly provider: string;
  public readonly model: string | null;
  public readonly effort: string | null;
  public readonly speed: string | null;
  public readonly mode: string | null;

  public constructor(provider: string, model: string | null, effort: string | null, speed: string | null, mode: string | null) {
    ArgumentException.throwIfNullOrWhitespace(provider, Resources.providerField);

    this.provider = provider;
    this.model = model;
    this.effort = effort;
    this.speed = speed;
    this.mode = mode;
  }

  public static fromJson(value: unknown, path?: string): RunningSettings {
    const reader = JsonReader.fromValue(value, path);
    return new RunningSettings(reader.readNonBlankString(Resources.providerField), RunningSettings.optional(reader, Resources.modelField),
      RunningSettings.optional(reader, Resources.effortField), RunningSettings.optional(reader, Resources.speedField),
      RunningSettings.optional(reader, Resources.modeField));
  }

  private static optional(reader: JsonReader, name: string): string | null {
    return reader.hasField(name) ? reader.readNonBlankString(name) : null;
  }

  public toJson(): JsonObject {
    return {
      [Resources.providerField]: this.provider,
      ...Object.isNull(this.model) ? {} : { [Resources.modelField]: this.model },
      ...Object.isNull(this.effort) ? {} : { [Resources.effortField]: this.effort },
      ...Object.isNull(this.speed) ? {} : { [Resources.speedField]: this.speed },
      ...Object.isNull(this.mode) ? {} : { [Resources.modeField]: this.mode }
    };
  }
}
