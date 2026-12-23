/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IToolDescriptor, ToolContent, ToolDescriptor, ToolFailure, ToolFailureCode, ToolFailureException, ToolResult, ToolRisk } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PanelName } from "@noldova/teamrun.protocol";
import { RuntimeToolSessions } from "@noldova/teamrun.runtime";

import { PageWindows } from "../fixtures/page-windows.fixture.js";
import { RecordingTool } from "../fixtures/recording-tool.fixture.js";
import { RegistryToolsContext } from "../fixtures/registry-tools-context.fixture.js";

@TestClass
export class RuntimeToolSessionsTests {
  @TestMethod
  public opensEachSessionBoundToItsChatsFolderOwnerPageProfileAndAgentAndKeepsACopyOfTheApprovedTools(): void {
    const context = RuntimeToolSessionsTests.contextOf([]);
    const approved = ["teamrun_plain"];
    const tools = new RuntimeToolSessions(context, approved, "http://127.0.0.1:1/mcp");
    approved.push("teamrun_other");

    const first = tools.open("c1/t1", "c1", "t1", "/work/project", "p1", "Ada", () => undefined);
    const second = tools.open("c2/default", "c2", null, "/chats/c2", null, "Codex", () => undefined);
    first.end();
    second.end();

    Assert.areEqual(JSON.stringify(["teamrun_plain"]), JSON.stringify(tools.approvedTools));
    Assert.areEqual("http://127.0.0.1:1/mcp", tools.endpoint);
    Assert.areEqual(JSON.stringify([
      { "terminal.folder": "/work/project", "terminal.shared": [], "terminal.owner": "teamrun.chat/c1", "git.folder": "/work/project", page: "c1", profileKey: "p1",
        agentName: "Ada" },
      { "terminal.folder": "/chats/c2", "terminal.shared": [], "terminal.owner": "teamrun.chat/c2", "git.folder": "/chats/c2", page: "c2", profileKey: "teamrun-chats",
        agentName: "Codex" }
    ]), JSON.stringify(context.sessions.map(t => t.bindings)));
  }

  @TestMethod
  public async opensTheChatsPageThroughTheWindowsWhenABrowserToolFindsItClosed(): Promise<void> {
    const windows = new PageWindows();
    const session = new RuntimeToolSessions(RuntimeToolSessionsTests.contextOf(["browser.viewClosed"]), [], null, windows)
      .open("c1/t1", "c1", "t1", "/work/project", "p1", "Ada", () => undefined);

    const answer = await session.callToolAsync("browser_snapshot", {}, new AbortController().signal);
    session.end();

    Assert.areEqual(JSON.stringify([[PanelName.Page, "c1", true, "c1"]]), JSON.stringify(windows.requests));
    Assert.areEqual(JSON.stringify({ content: [{ type: "text", text: "A page." }], isError: false }), JSON.stringify(answer));
  }

  @TestMethod
  public async answersTheClosedPageWhenThereAreNoWindowsToOpenIt(): Promise<void> {
    const session = new RuntimeToolSessions(RuntimeToolSessionsTests.contextOf(["browser.viewClosed"]), [])
      .open("c1/t1", "c1", "t1", "/work/project", "p1", "Ada", () => undefined);

    const answer = await session.callToolAsync("browser_snapshot", {}, new AbortController().signal);
    session.end();

    Assert.areEqual(JSON.stringify({ content: [{ type: "text", text: "Unavailable (browser.viewClosed): The page is closed." }], isError: true }),
      JSON.stringify(answer));
  }

  private static contextOf(pageFailures: string[]): RegistryToolsContext {
    const context = new RegistryToolsContext("teamrun", { write: () => undefined });
    context.registry.register("browser", new ToolDescriptor(RuntimeToolSessionsTests.descriptor("browser_snapshot"), ["browser_snapshot"]),
      new RecordingTool(() => {
        const failure = pageFailures.shift();

        return Object.isUndefined(failure) ? Promise.resolve(new ToolResult([ToolContent.fromText("A page.", null)]))
          : Promise.reject(new ToolFailureException(new ToolFailure(ToolFailureCode.Unavailable, "The page is closed.", failure, [])));
      }), ["browser_snapshot"], { write: () => undefined });
    return context;
  }

  private static descriptor(name: string): IToolDescriptor {
    return {
      name,
      description: "Reads the page.",
      inputSchema: { type: "object" },
      hints: { isReadOnly: true },
      risk: { default: ToolRisk.Low, maximum: ToolRisk.Low },
      deadline: { default: 5_000, maximum: 10_000 }
    };
  }
}
