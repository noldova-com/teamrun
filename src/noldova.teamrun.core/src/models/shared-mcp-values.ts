/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHmac, randomBytes } from "node:crypto";

import "@noldova/context.core";

export class SharedMcpValues {
  private static readonly digestOf: (text: string) => string = SharedMcpValues.createDigest();
  public static readonly none: SharedMcpValues = new SharedMcpValues(new Map());

  private readonly lookup: (server: string, variable: string) => string | undefined;
  private readonly fingerprint: (server: string) => string | null;

  public constructor(values: ReadonlyMap<string, ReadonlyMap<string, string>>) {
    const kept = new Map([...values].map(([server, named]) => [server, new Map(named)] as const));
    this.lookup = (server, variable) => kept.get(server)?.get(variable);
    this.fingerprint = server => {
      const named = kept.get(server);
      return Object.isUndefined(named) || named.size === 0 ? null
        : SharedMcpValues.digestOf(JSON.stringify([server, ...[...named.keys()].sort().map(t => [t, named.get(t)])]));
    };
  }

  public valueOf(server: string, variable: string): string | undefined {
    return this.lookup(server, variable);
  }

  public fingerprintOf(server: string): string | null {
    return this.fingerprint(server);
  }

  private static createDigest(): (text: string) => string {
    const secret = randomBytes(32);
    return text => createHmac("sha256", secret).update(text).digest("hex");
  }
}
