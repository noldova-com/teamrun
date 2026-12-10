/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { SharedMcpSavedSignIn } from "@noldova/teamrun.runtime";

@TestClass
export class SharedMcpSavedSignInTests {
  private static readonly CLIENT = { client_id: "client-1", redirect_uris: ["http://127.0.0.1:4100/callback"] };
  private static readonly TOKENS = { access_token: "access-1", token_type: "Bearer", refresh_token: "refresh-1" };

  @TestMethod
  public readsBackTheTextItWrites(): void {
    const saved = new SharedMcpSavedSignIn("http://127.0.0.1:4100/callback", "https://mcp.example/.well-known/oauth-protected-resource", "read",
      SharedMcpSavedSignInTests.CLIENT, SharedMcpSavedSignInTests.TOKENS, "2026-12-10T10:00:00.000Z");

    const read = SharedMcpSavedSignIn.parse(saved.toText());

    Assert.areEqual(JSON.stringify(["http://127.0.0.1:4100/callback", "https://mcp.example/.well-known/oauth-protected-resource", "read", "client-1", "access-1",
      "refresh-1", "2026-12-10T10:00:00.000Z"]), JSON.stringify([read.redirectUrl, read.resourceMetadataUrl, read.scope, read.client.client_id,
      read.tokens.access_token, read.tokens.refresh_token, read.expiresAt]));
  }

  @TestMethod
  public readsASignInWithNoMetadataScopeOrExpiry(): void {
    const text = new SharedMcpSavedSignIn("http://127.0.0.1:4100/callback", null, null, SharedMcpSavedSignInTests.CLIENT, SharedMcpSavedSignInTests.TOKENS, null).toText();

    const read = SharedMcpSavedSignIn.parse(text);

    Assert.areEqual(JSON.stringify([null, null, null]), JSON.stringify([read.resourceMetadataUrl, read.scope, read.expiresAt]));
  }

  @TestMethod
  public rejectsTextWithABlankRedirect(): void {
    Assert.throws(() => SharedMcpSavedSignIn.parse(JSON.stringify({ redirectUrl: " ", resourceMetadataUrl: null, scope: null,
      client: SharedMcpSavedSignInTests.CLIENT, tokens: SharedMcpSavedSignInTests.TOKENS, expiresAt: null })), JsonException);
  }
}
