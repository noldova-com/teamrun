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

import { Resources } from "../resources.js";

export class AutomationOffer {
  public readonly key: string;
  public readonly label: string;

  public constructor(key: string, label: string) {
    ArgumentException.throwIfNullOrWhitespace(key, Resources.offerKeyField);
    ArgumentException.throwIfNullOrWhitespace(label, Resources.labelField);

    this.key = key;
    this.label = label;
  }

  public static fromReader(reader: JsonReader): AutomationOffer {
    return new AutomationOffer(reader.readNonBlankString(Resources.offerKeyField), reader.readNonBlankString(Resources.labelField));
  }

  public toJson(): JsonObject {
    return { [Resources.offerKeyField]: this.key, [Resources.labelField]: this.label };
  }
}
