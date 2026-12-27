/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeFileSync } from "node:fs";

import type { JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { AcpRequestException, SessionLoss } from "@noldova/teamrun.providers";

import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";

@TestClass
export class SessionLossTests {
  private static readonly opened: string = "0199a2b4-1111-7222-8333-444455556666";

  @TestMethod
  @TestData("No conversation found with session ID: 0199a2b4-1111-7222-8333-444455556666")
  @TestData("error_during_execution: No conversation found with session ID: 0199a2b4-1111-7222-8333-444455556666")
  @TestData("error_during_execution: No message found with message.uuid of: 0199a2b4-9999-7222-8333-444455556666")
  @TestData("thread/resume: no rollout found for thread id 0199a2b4-1111-7222-8333-444455556666 (code -32600)")
  @TestData("thread/resume: invalid session id: invalid character: found `m` at 1 (code -32600)")
  @TestData("Session not found: 0199a2b4-1111-7222-8333-444455556666")
  @TestData("Session not found")
  @TestData("Invalid params: session not found: 0199a2b4-1111-7222-8333-444455556666")
  @TestData("Invalid params: Invalid session ID")
  @TestData("Invalid params: Session \"0199a2b4-1111-7222-8333-444455556666\" not found")
  @TestData("Invalid params: Unknown sessionId: 0199a2b4-1111-7222-8333-444455556666")
  @TestData("Invalid session identifier \"0199a2b4-1111-7222-8333-444455556666\".")
  @TestData("The session 0199a2b4-1111-7222-8333-444455556666 no longer exists")
  @TestData("--resume requires a valid session ID or session title when used with --print. Provided value \"0199a2b4-1111-7222-8333-444455556666\" is not a UUID and does not match any session title.")
  public takesTheWordsForAMissingSessionThatNameTheOpenedOneOrAreTheWholeAnswer(answer: string): void {
    Assert.isTrue(SessionLoss.isSaidIn(answer, SessionLossTests.opened));
  }

  @TestMethod
  @TestData("thread/resume: required MCP servers failed to initialize: docs: Session not found (code -32603)")
  @TestData("required MCP servers failed to initialize: docs: Session not found: 0199a2b4-9999-7222-8333-444455556666")
  @TestData("Claude Code process exited with code 1: docs: No conversation found with session ID: 0199a2b4-9999-7222-8333-444455556666")
  @TestData("docs: Invalid session ID")
  @TestData("Unknown session: docs")
  @TestData("Session 0199a2b4-1111-7222-8333-444455556666-2 not found")
  @TestData("--resume requires a valid session ID or session title when used with --print.")
  @TestData("Internal error: OpenCode service failure")
  @TestData("\"Method not found\": session/resume")
  @TestData("Authentication required: Call authenticate before starting a session")
  @TestData("thread 0199a2b4-1111-7222-8333-444455556666 already has an active writer")
  @TestData("The ACP agent did not answer session/load within the timeout.")
  @TestData("Your session has expired. Sign in again.")
  @TestData("Path not found.")
  public takesNoOtherAnswerForAMissingSession(answer: string): void {
    Assert.isFalse(SessionLoss.isSaidIn(answer, SessionLossTests.opened));
  }

  @TestMethod
  public async believesNoProviderWhileTheFolderIsMissingOrIsAFile(): Promise<void> {
    using directory = new TemporaryDirectory();
    writeFileSync(directory.resolve("notes.md"), String.empty);

    const judged = await Promise.all([directory.path, directory.resolve("missing"), directory.resolve("notes.md")].map(t => SessionLoss.canBeJudgedInAsync(t)));

    Assert.areEqual("true,false,false", judged.join(","));
  }

  @TestMethod
  @TestData("Resource not found", -32002, null, true)
  @TestData("Resource not found", -32002, { sessionId: "0199a2b4-1111-7222-8333-444455556666" }, true)
  @TestData("Resource not found", -32002, { uri: "file:///notes.md" }, false)
  @TestData("Resource not found", -32002, "notes.md", false)
  @TestData("Resource not found: 0199a2b4-1111-7222-8333-444455556666", -32002, { uri: "0199a2b4-1111-7222-8333-444455556666" }, true)
  @TestData("Resource not found: session:0199a2b4-1111-7222-8333-444455556666", -32002, { uri: "session:0199a2b4-1111-7222-8333-444455556666" }, true)
  @TestData("Resource not found", -32002, { uri: "session:0199a2b4-1111-7222-8333-444455556666" }, true)
  @TestData("Resource not found", -32002, "Session not found: 0199a2b4-1111-7222-8333-444455556666", true)
  @TestData("Resource not found: 0199a2b4-9999-7222-8333-444455556666", -32002, { uri: "0199a2b4-9999-7222-8333-444455556666" }, false)
  @TestData("Resource not found: session:0199a2b4-9999-7222-8333-444455556666", -32002, { uri: "session:0199a2b4-9999-7222-8333-444455556666" }, false)
  @TestData("Resource not found", -32002, { uri: "session:0199a2b4-9999-7222-8333-444455556666" }, false)
  @TestData("Resource not found", -32002, "Session not found: 0199a2b4-9999-7222-8333-444455556666", false)
  @TestData("Resource not found: 0199a2b4-1111-7222-8333-444455556666", -32603, null, false)
  @TestData("Resource not found", -32603, null, false)
  @TestData("docs: Resource not found", -32002, null, false)
  @TestData("Path not found.", -32603, { code: "FS_NOT_FOUND", detail: "No such file or directory (os error 2)" }, true)
  @TestData("Path not found.", -32603, { code: "FS_DENIED" }, false)
  @TestData("docs: Path not found.", -32603, { code: "FS_NOT_FOUND" }, false)
  @TestData("Session not found", null, { sessionId: "0199a2b4-1111-7222-8333-444455556666" }, true)
  @TestData("Invalid params", -32602, { message: "Session \"0199a2b4-1111-7222-8333-444455556666\" not found" }, true)
  @TestData("Internal error", -32603, { details: "Invalid session identifier \"0199a2b4-1111-7222-8333-444455556666\"." }, true)
  @TestData("Internal error", -32603, { details: "Session not found" }, false)
  @TestData("Internal error", -32603, { details: "docs: Session not found: 0199a2b4-9999-7222-8333-444455556666" }, false)
  @TestData("Internal error", -32603, { error: { message: "Session \"0199a2b4-1111-7222-8333-444455556666\" not found" } }, false)
  @TestData("Internal error", -32603, ["Session not found"], false)
  @TestData("Internal error", -32603, "Session not found", false)
  public readsAnAcpAgentsCodeAndOnlyTheTextsThatStandDirectlyInItsData(message: string, code: number | null, data: JsonValue | null, isLoss: boolean): void {
    Assert.areEqual(isLoss, SessionLoss.isSaidBy(new AcpRequestException(message, code, data), SessionLossTests.opened));
  }
}
