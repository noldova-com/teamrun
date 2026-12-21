/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import type { JsonObject, JsonReader } from "@noldova/context.json";

import { WaitingNoticeKind } from "../enums/waiting-notice-kind.js";
import { Resources } from "../resources.js";

export class WaitingNotice {
  public readonly id: string;
  public readonly kind: WaitingNoticeKind;
  public readonly name: string | null;

  public constructor(id: string, kind: WaitingNoticeKind, name: string | null) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);

    this.id = id;
    this.kind = kind;
    this.name = name;
  }

  public static fromReader(reader: JsonReader): WaitingNotice {
    return new WaitingNotice(reader.readNonBlankString(Resources.idField), reader.readOneOf(Resources.kindField, Object.values(WaitingNoticeKind)),
      reader.readNullableString(Resources.nameField));
  }

  public toJson(): JsonObject {
    return { [Resources.idField]: this.id, [Resources.kindField]: this.kind, [Resources.nameField]: this.name };
  }
}
