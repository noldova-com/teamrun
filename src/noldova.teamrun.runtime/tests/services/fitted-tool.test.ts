/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IToolDescriptor, type IToolHandler, ToolCall, ToolContent, ToolFailureCode, ToolResult } from "@noldova/desktop.runtime";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CommandTools, FittedTool, FittedTools, Pages, Resources, SubAgentTools, TeamRunChanges, TeamRunTools } from "@noldova/teamrun.runtime";

import { GrowingTool } from "../fixtures/growing-tool.fixture.js";
import { RecordingTool } from "../fixtures/recording-tool.fixture.js";
import { RegistryToolsContext } from "../fixtures/registry-tools-context.fixture.js";

@TestClass
export class FittedToolTests {
  private static readonly long: string = "a line of the answer\n".repeat(15_000);
  private static readonly growing: readonly GrowingTool[] = [
    new GrowingTool("teamrun_list_projects", {}),
    new GrowingTool("teamrun_list_chats", {}),
    new GrowingTool("teamrun_list_teammates", {}),
    new GrowingTool("teamrun_list_providers", {}),
    new GrowingTool("teamrun_list_messages", { chat_id: "c1" }),
    new GrowingTool("teamrun_list_approvals", { chat_id: "c1" }),
    new GrowingTool("teamrun_read_content", { message_id: "m1", path: "$.text", detail: 0 }),
    new GrowingTool("teamrun_read_cut", { message_id: "m1", path: "$.payload", detail: 0 }),
    new GrowingTool("teamrun_read_organization", {}),
    new GrowingTool("teamrun_organization_place", {}),
    new GrowingTool("teamrun_list_pages", {}),
    new GrowingTool("teamrun_read_page", { page_id: "p1" }),
    new GrowingTool("teamrun_canvas_read", { canvas_id: "p1" }),
    new GrowingTool("teamrun_canvas_arrange", { canvas_id: "p1", base_version: 1, pages: [{ name: "Page 1" }] }),
    new GrowingTool("teamrun_cancel_replies", { chat_id: "c1" }),
    new GrowingTool("teamrun_rename_unit_type", { organization_id: "o1", type_id: "y1", name: "Team" }),
    new GrowingTool("teamrun_move_command_to_background", { teammate_id: "t1", chat_id: "c1" }),
    new GrowingTool("teamrun_send_message", { chat_id: "c1", text: "Hi" }),
    new GrowingTool("teamrun_message_report", { teammate_id: "t1", text: "Hi" }),
    new GrowingTool("teamrun_start_sub_agent", { agent: "helper", description: "Check", brief: "Check it." }),
    new GrowingTool("teamrun_wait_sub_agents", {}),
    new GrowingTool("teamrun_stop_sub_agent", { sub_agent_id: "s1" })
  ];

  @TestMethod
  public async passesOnAnAnswerWithinTheLimitsAsTheToolGaveIt(): Promise<void> {
    const given = new ToolResult([ToolContent.fromText("Done.", "teamrun:tool"), ToolContent.fromText("More.", null)], { count: 2 });

    const result = await FittedToolTests.fitAsync(given);

    Assert.areEqual(JSON.stringify(given.toJson()), JSON.stringify(result.toJson()));
  }

  @TestMethod
  public async givesALongTextInSeveralWithinTheLimitEachEndingWithALine(): Promise<void> {
    const result = await FittedToolTests.fitAsync(new ToolResult([ToolContent.fromText(FittedToolTests.long, "teamrun:tool")]));

    Assert.isTrue(result.content.length > 1);
    Assert.areEqual(FittedToolTests.long, result.content.map(t => t.value).join(String.empty));
    for (const part of result.content) {
      Assert.isTrue(part.value.endsWith("\n"));
      Assert.isTrue(Buffer.byteLength(part.value) <= Resources.toolTextBytes);
      Assert.areEqual("teamrun:tool", part.origin);
    }
  }

  @TestMethod
  public async cutsALongTextWithoutLinesNeverInsideACharacter(): Promise<void> {
    const text = `a${"😀".repeat(100_000)}`;

    const result = await FittedToolTests.fitAsync(new ToolResult([ToolContent.fromText(text, null)]));

    Assert.areEqual(text, result.content.map(t => t.value).join(String.empty));
    Assert.isTrue(result.content.length > 1);
    Assert.isTrue(result.content.every(t => t.value.isWellFormed()));
  }

  @TestMethod
  public async endsAnAnswerOverTheWholeLimitWithATextThatSaysTheRestWasLeftOut(): Promise<void> {
    for (const text of ["word ".repeat(1_000_000), "\u0001".repeat(1_000_000)]) {
      const result = await FittedToolTests.fitAsync(new ToolResult([ToolContent.fromText(text, "teamrun:tool")]));

      const parts = result.content.slice(0, -1);
      Assert.isTrue(parts.length > 1);
      Assert.isTrue(text.startsWith(parts.map(t => t.value).join(String.empty)));
      Assert.areEqual(Resources.toolAnswerCut, result.content.at(-1)?.value);
      Assert.isNull(result.content.at(-1)?.origin);
      Assert.isTrue(Buffer.byteLength(JSON.stringify(result.toJson())) <= 2 * 1024 * 1024);
    }
  }

  @TestMethod
  public async cutsSeparateTextsThatAreLongTogetherOnLinesOfTheirOwn(): Promise<void> {
    const first = "a".repeat(200_000);
    const second = "b".repeat(100_000);

    const result = await FittedToolTests.fitAsync(new ToolResult([ToolContent.fromText(first, "teamrun:tool"), ToolContent.fromText(second, "teamrun:tool"),
      ToolContent.fromText("Done.", null)]));

    Assert.areEqual(JSON.stringify([ToolContent.fromText(`${first}\n${second}`, "teamrun:tool").toJson(), ToolContent.fromText("Done.", null).toJson()]),
      JSON.stringify(FittedTool.join(result.content).map(t => t.toJson())));
    Assert.isTrue(result.content.every(t => Buffer.byteLength(t.value) <= Resources.toolTextBytes));
  }

  @TestMethod
  public async keepsAPictureWhole(): Promise<void> {
    const picture = ToolContent.fromImage("AAAA".repeat(100_000), "image/png", null);

    const result = await FittedToolTests.fitAsync(new ToolResult([picture]));

    Assert.areEqual(1, result.content.length);
    Assert.isTrue(result.content[0] === picture);
  }

  @TestMethod
  public async givesTheAnswerOfEachToolThatCanGrowPastTheLimitThroughNoldovaDesktop(): Promise<void> {
    const context = new RegistryToolsContext("teamrun", { write: () => undefined });
    const tools = new FittedTools(context);
    for (const { name } of FittedToolTests.growing)
      tools.register(FittedToolTests.descriptorOf(name), FittedToolTests.longTool());
    const session = context.openSession("c1/t1", {});

    for (const { name, input } of FittedToolTests.growing) {
      const result = await session.callAsync(name, input);

      Assert.isFalse(result.isFailure, `${name}: ${result.isFailure ? result.message : String.empty}`);
      Assert.areEqual(FittedToolTests.long, result.content.map(t => t.value).join(String.empty), name);
    }
  }

  @TestMethod
  public async isWhatKeepsAChangeWithALongAnswerFromBeingUncertain(): Promise<void> {
    const context = new RegistryToolsContext("teamrun", { write: () => undefined });
    context.register(FittedToolTests.descriptorOf("teamrun_cancel_replies"), FittedToolTests.longTool());

    const result = await context.openSession("c1/t1", {}).callAsync("teamrun_cancel_replies", { chat_id: "c1" });

    Assert.isTrue(result.isFailure && result.code === ToolFailureCode.OutcomeUncertain);
  }

  private static descriptorOf(name: string): IToolDescriptor {
    const descriptor = [...TeamRunTools.all, ...TeamRunChanges.all].map(t => t.descriptor).concat([...SubAgentTools.all, ...Pages.tools, CommandTools.run,
      TeamRunChanges.send, TeamRunChanges.messageReport, TeamRunChanges.moveCommand, TeamRunTools.organizationPlace, TeamRunTools.readOrganization])
      .find(t => t.name === name);
    Assert.isDefined(descriptor, `No tool is named ${name}.`);
    return descriptor;
  }

  private static longTool(): IToolHandler {
    return new RecordingTool(call => {
      call.markSending();
      return Promise.resolve(new ToolResult([ToolContent.fromText(FittedToolTests.long, "teamrun:tool")]));
    });
  }

  private static fitAsync(result: ToolResult): Promise<ToolResult> {
    return new FittedTool(RecordingTool.answering(result.content, result.structured))
      .handleAsync(new ToolCall("s1", "c1/t1", {}, {}, 30_000, new AbortController().signal));
  }
}
