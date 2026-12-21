/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { TurnRequest } from "@noldova/teamrun.core";
import type { SharedMcpServerDefinition } from "@noldova/teamrun.protocol";

import { ProcessCommand } from "../../models/process-command.js";
import { Resources } from "../../resources.js";
import { SharedMcpLaunch } from "../mcp/shared-mcp-launch.js";
import { LocalMcpHttpTransport } from "./local-mcp-http-transport.js";
import { LocalMcpProcessTransport } from "./local-mcp-process-transport.js";
import { LocalSavedValues } from "./local-saved-values.js";
import type { LocalSources } from "./local-sources.js";

export class LocalMcpLaunch {
  public static readonly shared: SharedMcpLaunch = new SharedMcpLaunch();

  public readonly name: string;
  public readonly key: string;
  public readonly saved: LocalSavedValues;
  private readonly server: SharedMcpServerDefinition;
  private readonly sources: LocalSources;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly directory: string;
  private readonly values: ReadonlyMap<string, string>;

  public constructor(server: SharedMcpServerDefinition, request: TurnRequest, sources: LocalSources) {
    this.name = server.name;
    this.server = server;
    this.sources = sources;
    this.environment = { ...sources.environment, ...request.environment };
    this.directory = request.workingDirectory;
    this.values = new Map(server.referencedVariables.map(t =>
      [t, request.sharedValues.valueOf(server.name, t) ?? this.environment[t] ?? String.empty]));
    this.saved = new LocalSavedValues(new Map(server.referencedVariables.flatMap(t => {
      const value = request.sharedValues.valueOf(server.name, t);
      return Object.isUndefined(value) ? [] : [[t, value] as const];
    })));
    this.key = JSON.stringify([server.toJson(), [...this.values], this.directory]);
  }

  public createTransport(): Transport {
    const server = this.server;
    const command = server.command;
    if (Object.isNull(command))
      return new LocalMcpHttpTransport(String(server.url), this.headers);
    const shared = LocalMcpLaunch.shared;
    const program = new ProcessCommand(shared.program, shared.argumentsOf(command, server.arguments, server.variables));
    return new LocalMcpProcessTransport(this.sources.starter.start(program,
      { ...this.environment, ...shared.environmentOf(Object.fromEntries(server.variables.map(t => [t, this.valueOf(t)]))) }, this.directory));
  }

  private get headers(): Readonly<Record<string, string>> {
    const bearer = this.server.bearerVariable;
    const named = Object.fromEntries(this.server.headers.map(t => [t.name, this.valueOf(t.variable)]));
    return Object.isNull(bearer) ? named : { ...named, [Resources.authorizationHeader]: Resources.formatBearerValue(this.valueOf(bearer)) };
  }

  private valueOf(variable: string): string {
    return String(this.values.get(variable));
  }
}
