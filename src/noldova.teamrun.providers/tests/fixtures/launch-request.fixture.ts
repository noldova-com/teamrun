/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { SharedMcpValues, type TurnMemory, TurnRequest } from "@noldova/teamrun.core";
import { AuthStatus, Provider, RequestedSettings, SharedMcpServerDefinition, SharedMcpTransport } from "@noldova/teamrun.protocol";

export class LaunchRequest {
  public provider: Provider = LaunchRequest.providerOf("acc-1", "key-1");
  public workingDirectory: string = "/work";
  public requested: RequestedSettings = new RequestedSettings("claude", null, null);
  public instructions: string | null = null;
  public environment: Readonly<Record<string, string>> = {};
  public servers: readonly string[] = ["search"];
  public value: string = "dummy-one";
  public scratchDirectory: string | null = null;
  public extraDirectories: readonly string[] = [];
  public memory: TurnMemory | null = null;

  public static of(change: (request: LaunchRequest) => void = () => undefined): TurnRequest {
    const request = new LaunchRequest();
    change(request);
    return request.build();
  }

  public static providerOf(id: string, apiKeyId: string, serverAddress: string | null = null, ownMcpServers: boolean = false): Provider {
    return new Provider(id, "claude", "Work", "/profile", AuthStatus.Unknown, null, null, null, null, "2026-09-09T00:00:00.000Z", true, ownMcpServers, null, apiKeyId,
      serverAddress);
  }

  private build(): TurnRequest {
    const servers = this.servers.map(t => new SharedMcpServerDefinition(t, SharedMcpTransport.Stdio, "npx", [], ["SEARCH_KEY"], null, [], null));
    return new TurnRequest(this.provider, this.workingDirectory, "Hello", this.requested, null, [], this.instructions, null, this.environment, false, null, servers, null,
      undefined, new SharedMcpValues(new Map([["search", new Map([["SEARCH_KEY", this.value]])]])), null, false, null, false, this.scratchDirectory, this.extraDirectories,
      this.memory);
  }
}
