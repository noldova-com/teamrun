/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonReader, JsonValue } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class CodexFileChange {
  public readonly path: string;
  public readonly kind: string;
  public readonly movePath: string | null;
  public readonly diff: string | null;

  public constructor(path: string, kind: string, movePath: string | null, diff: string | null) {
    this.path = path;
    this.kind = kind;
    this.movePath = movePath;
    this.diff = diff;
  }

  public get name(): string {
    return Object.isNull(this.movePath) ? this.path : Resources.formatMovedFile(this.path, this.movePath);
  }

  public static fromReader(change: JsonReader): CodexFileChange {
    const value = change.hasField(Resources.kindField) ? change.readValue(Resources.kindField) : null;
    const kind = CodexFileChange.isJsonObject(value) ? value : {};
    const type = Object.isString(value) ? value : kind[Resources.typeField];
    const target = kind[Resources.movePathField];
    const movePath = Object.isString(target) && type === Resources.updateChangeKind ? target : null;
    const named = Object.isString(type) ? type : Resources.updateChangeKind;
    return new CodexFileChange(change.readString(Resources.pathField), Object.isNull(movePath) ? named : Resources.moveChangeKind, movePath,
      change.hasField(Resources.diffField) ? change.readNullableString(Resources.diffField) : null);
  }

  public toJson(): JsonObject {
    return { path: this.name, kind: this.kind, diff: this.diff };
  }

  public toChangeJson(): JsonObject {
    const kind = Object.isNull(this.movePath) ? this.kind : { [Resources.typeField]: Resources.updateChangeKind, [Resources.movePathField]: this.movePath };
    return { path: this.path, kind, diff: this.diff };
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
