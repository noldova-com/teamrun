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

import { AutomationPlace } from "../enums/automation-place.js";
import { Resources } from "../resources.js";

export class AutomationOrigin {
  public readonly repositoryId: string;
  public readonly accountId: string;

  public constructor(repositoryId: string, accountId: string) {
    ArgumentException.throwIfNullOrWhitespace(repositoryId, Resources.repositoryIdField);
    ArgumentException.throwIfNullOrWhitespace(accountId, Resources.accountIdField);

    this.repositoryId = repositoryId;
    this.accountId = accountId;
  }

  public static fromReader(reader: JsonReader): AutomationOrigin {
    return new AutomationOrigin(reader.readNonBlankString(Resources.repositoryIdField), reader.readNonBlankString(Resources.accountIdField));
  }

  public placeOf(now: AutomationOrigin, told: AutomationPlace): AutomationPlace {
    if (now.repositoryId !== this.repositoryId)
      return AutomationPlace.OtherRepository;
    return now.accountId === this.accountId ? told : AutomationPlace.OtherAccount;
  }

  public toJson(): JsonObject {
    return { [Resources.repositoryIdField]: this.repositoryId, [Resources.accountIdField]: this.accountId };
  }
}
