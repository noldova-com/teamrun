/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IToolHandler, PermissionDecision, ToolCall, ToolFailureException } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { JsonObject } from "@noldova/context.json";
import type { ISenderSends, ISenderTokens, SendAsk } from "@noldova/teamrun.core";
import type { MessageSendParams, MessageSendResult } from "@noldova/teamrun.protocol";
import { ReportTool, SendTool } from "@noldova/teamrun.runtime";

import { ChangeServices } from "../fixtures/change-services.fixture.js";
import { RecordingMethod } from "../fixtures/recording-method.fixture.js";
import { ScriptedPermissions } from "../fixtures/scripted-permissions.fixture.js";

@TestClass
export class ToolArgumentsTests {
  @TestMethod
  public async refusesASendWhoseArgumentIsMissingNotTextOrBlankNamingTheArgumentAndSendingNothing(): Promise<void> {
    const sends = new UnusedSends();
    const tool = ToolArgumentsTests.sendToolOf(sends);

    const missing = await ToolArgumentsTests.refusalAsync(tool, { text: "Check this" });
    const notText = await ToolArgumentsTests.refusalAsync(tool, { chat_id: "c2", text: 42 });
    const blank = await ToolArgumentsTests.refusalAsync(tool, { chat_id: "c2", text: " \t" });

    Assert.areEqual("Refused The argument chat_id needs text that isn't blank, so nothing changed.", missing);
    Assert.areEqual("Refused The argument text needs text that isn't blank, so nothing changed.", notText);
    Assert.areEqual("Refused The argument text needs text that isn't blank, so nothing changed.", blank);
    Assert.areEqual(0, sends.calls.length);
  }

  @TestMethod
  public async refusesAReportMessageWhoseArgumentIsMissingNotTextOrBlankNamingTheArgumentAndOpeningNothing(): Promise<void> {
    const handler = RecordingMethod.answering({ organizationId: "o1", chatId: "c7", made: false });
    const sends = new UnusedSends();
    const tool = new ReportTool("teamrun", handler, ToolArgumentsTests.sendToolOf(sends));

    const missing = await ToolArgumentsTests.refusalAsync(tool, { text: "Check this" });
    const notText = await ToolArgumentsTests.refusalAsync(tool, { teammate_id: "t2", text: false });
    const blank = await ToolArgumentsTests.refusalAsync(tool, { teammate_id: "t2", text: "Check this", organization_id: "" });

    Assert.areEqual("Refused The argument teammate_id needs text that isn't blank, so nothing changed.", missing);
    Assert.areEqual("Refused The argument text needs text that isn't blank, so nothing changed.", notText);
    Assert.areEqual("Refused The argument organization_id needs text that isn't blank, so nothing changed.", blank);
    Assert.areEqual("0 0", `${handler.requests.length} ${sends.calls.length}`);
  }

  private static sendToolOf(sends: ISenderSends): SendTool {
    return new SendTool("teamrun", new OneToken(), sends, new ChangeServices().teammatesService);
  }

  private static async refusalAsync(tool: IToolHandler, input: JsonObject): Promise<string> {
    const call = new ToolCall("s1", "c1/t1", {}, input, 30_000, new AbortController().signal, new ScriptedPermissions(() => PermissionDecision.AllowedOnce));
    const refused = await Assert.throwsAsync(() => tool.handleAsync(call), ToolFailureException);

    return `${refused.failure.code} ${refused.failure.message}`;
  }
}

class OneToken implements ISenderTokens {
  public senderTokenOf(): string | null {
    return "token-1";
  }
}

class UnusedSends implements ISenderSends {
  public readonly calls: string[] = [];

  public describeSendAsync(params: MessageSendParams): Promise<SendAsk | null> {
    this.calls.push(`describe ${params.chatId}`);

    return Promise.resolve(null);
  }

  public sendAllowedAsync(params: MessageSendParams): Promise<MessageSendResult> {
    this.calls.push(`send ${params.chatId}`);

    return Promise.reject(new Error("Not sent."));
  }

  public announceSend(params: MessageSendParams): string | null {
    this.calls.push(`announce ${params.chatId}`);

    return null;
  }

  public abandonSend(sendId: string): void {
    this.calls.push(`abandon ${sendId}`);
  }
}
