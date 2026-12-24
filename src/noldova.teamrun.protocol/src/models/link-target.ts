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

import { LinkTargetKind } from "../enums/link-target-kind.js";
import { Resources } from "../resources.js";

export class LinkTarget {
  public readonly path: string;
  public readonly kind: LinkTargetKind;

  public constructor(path: string, kind: LinkTargetKind) {
    ArgumentException.throwIfNullOrEmpty(path, Resources.pathField);

    this.path = path;
    this.kind = kind;
  }

  public static fromJson(value: unknown, path?: string): LinkTarget {
    return LinkTarget.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): LinkTarget {
    return new LinkTarget(reader.readNonBlankString(Resources.pathField), reader.readOneOf(Resources.kindField, Object.values(LinkTargetKind)));
  }

  public toJson(): JsonObject {
    return {
      [Resources.pathField]: this.path,
      [Resources.kindField]: this.kind
    };
  }
}
