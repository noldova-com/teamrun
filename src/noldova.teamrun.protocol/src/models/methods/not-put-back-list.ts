/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";
import { NotPutBackNotice } from "../not-put-back-notice.js";

export class NotPutBackList {
  public readonly notices: readonly NotPutBackNotice[];

  public constructor(notices: readonly NotPutBackNotice[]) {
    this.notices = [...notices];
  }

  public static fromJson(value: unknown, path?: string): NotPutBackList {
    return new NotPutBackList(JsonReader.fromValue(value, path).readObjectArray(Resources.noticesField).map(t => NotPutBackNotice.fromReader(t)));
  }

  public toJson(): JsonObject {
    return {
      [Resources.noticesField]: this.notices.map(t => t.toJson())
    };
  }
}
