/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { EnvironmentInjector } from "@angular/core";

import type { IEmbeddedTerminal } from "../../src/app/interfaces/i-embedded-terminal";
import { FakeEmbeddedTerminals } from "./fake-embedded-terminals.fixture";

export class RefusedSessionTerminals extends FakeEmbeddedTerminals {
  private readonly refusedSession: string;

  public constructor(refusedSession: string) {
    super();
    this.refusedSession = refusedSession;
  }

  public override open(sessionId: string, injector: EnvironmentInjector, maximumRows: number): IEmbeddedTerminal {
    if (sessionId === this.refusedSession)
      throw new Error(`The terminal for ${sessionId} is off.`);
    return super.open(sessionId, injector, maximumRows);
  }
}
