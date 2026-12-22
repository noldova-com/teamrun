/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonReader } from "@noldova/context.json";
import { FileBirth } from "../enums/file-birth.js";
import { Resources } from "../resources.js";
import { FilePathKey } from "./file-path-key.js";

export class FilePast {
  public readonly birth: FileBirth;
  public readonly origins: readonly string[];
  public readonly replaced: readonly string[];
  public readonly identity: string;
  public readonly isTouched: boolean;

  public constructor(birth: FileBirth, origins: readonly string[], replaced: readonly string[], identity: string, isTouched: boolean) {
    this.birth = birth;
    this.origins = origins;
    this.replaced = replaced;
    this.identity = identity;
    this.isTouched = isTouched;
  }

  public get isNew(): boolean {
    return this.identity.startsWith(Resources.newFileMark);
  }

  public static plainOf(path: string, kind: string, earlierPaths: readonly string[]): FilePast {
    const birth = FilePast.birthOf(kind);
    const keys = [...new Set([...earlierPaths, path].map(t => FilePathKey.of(t)))];
    return new FilePast(birth, keys, [], FilePast.identityOf(birth, earlierPaths[0] ?? path, 1), false);
  }

  public static birthOf(kind: string): FileBirth {
    return kind === Resources.addKind ? FileBirth.Written : FileBirth.Existing;
  }

  public static identityOf(birth: FileBirth, path: string, count: number): string {
    const key = FilePathKey.of(path);
    if (birth === FileBirth.Existing)
      return key;
    return `${Resources.newFileMark}${key}${count === 1 ? String.empty : `${Resources.newFileMark}${count}`}`;
  }

  public static fromReader(reader: JsonReader, plain: FilePast): FilePast {
    return new FilePast(
      reader.hasField(Resources.birthField) ? reader.readOneOf(Resources.birthField, Object.values(FileBirth)) : plain.birth,
      reader.hasField(Resources.originsField) ? reader.readStringArray(Resources.originsField) : plain.origins,
      reader.hasField(Resources.replacedField) ? reader.readStringArray(Resources.replacedField) : plain.replaced,
      reader.hasField(Resources.identityField) ? reader.readString(Resources.identityField) : plain.identity,
      reader.hasField(Resources.touchedField) ? reader.readBoolean(Resources.touchedField) : plain.isTouched);
  }

  public identityIn(group: string): string {
    return this.isNew ? `${group}${this.identity}` : this.identity;
  }

  public toJson(plain: FilePast): JsonObject {
    return {
      ...this.birth === plain.birth ? {} : { [Resources.birthField]: this.birth },
      ...FilePast.areSame(this.origins, plain.origins) ? {} : { [Resources.originsField]: this.origins },
      ...FilePast.areSame(this.replaced, plain.replaced) ? {} : { [Resources.replacedField]: this.replaced },
      ...this.identity === plain.identity ? {} : { [Resources.identityField]: this.identity },
      ...this.isTouched === plain.isTouched ? {} : { [Resources.touchedField]: this.isTouched }
    };
  }

  private static areSame(keys: readonly string[], others: readonly string[]): boolean {
    return keys.length === others.length && keys.every((t, index) => t === others[index]);
  }
}
