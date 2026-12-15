/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";
import { PushedRepository } from "../pushed-repository.js";

export class PushedRepositoryList {
  public readonly repositories: readonly PushedRepository[];

  public constructor(repositories: readonly PushedRepository[]) {
    this.repositories = [...repositories];
  }

  public static fromJson(value: unknown, path?: string): PushedRepositoryList {
    return new PushedRepositoryList(JsonReader.fromValue(value, path).readObjectArray(Resources.repositoriesField)
      .map(t => PushedRepository.fromReader(t)));
  }

  public toJson(): JsonObject {
    return { [Resources.repositoriesField]: this.repositories.map(t => t.toJson()) };
  }
}
