/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { LocalModelFacts } from "./local-model-facts.js";

export class LocalModel {
  public readonly id: string;
  public readonly name: string;
  public readonly description: string;
  public readonly address: string | null;
  public readonly remoteId: string;
  public readonly file: string | null;
  public readonly projector: string | null;
  public readonly facts: LocalModelFacts;

  public constructor(id: string, name: string, description: string, address: string | null, remoteId: string, file: string | null, projector: string | null,
    facts: LocalModelFacts) {
    this.id = id;
    this.name = name;
    this.description = description;
    this.address = address;
    this.remoteId = remoteId;
    this.file = file;
    this.projector = projector;
    this.facts = facts;
  }
}
