/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources as CoreResources } from "@noldova/teamrun.core";
import { AcpMcpTool, AcpTypedCall } from "@noldova/teamrun.providers";

@TestClass
export class AcpTypedCallTests {
  private static readonly INPUT: JsonObject = { terminal_id: "t1", keys: "hunter2" };
  private static readonly HIDDEN: JsonObject = { terminal_id: "t1", keys: CoreResources.maskedSecret };

  @TestMethod
  public namesTheCallByItsToolAndKeepsAnOutputOnlyOfACallThatEnded(): void {
    const call = { status: "pending", title: "Type hunter2", rawInput: AcpTypedCallTests.INPUT, content: [{ text: "hunter2" }],
      _meta: { mcp: AcpTypedCallTests.INPUT } };
    const pending = AcpTypedCall.read(call, null, undefined);
    const done = AcpTypedCall.read({ ...call, status: "completed", rawOutput: "Sent." }, null, undefined);

    Assert.areEqual(JSON.stringify({ status: "pending", title: "terminal_write", rawInput: AcpTypedCallTests.HIDDEN,
      _meta: { mcp: AcpTypedCallTests.HIDDEN } }), JSON.stringify(pending.tool));
    Assert.areEqual(JSON.stringify({ status: "completed", title: "terminal_write", rawInput: AcpTypedCallTests.HIDDEN, content: [{ text: "hunter2" }],
      _meta: { mcp: AcpTypedCallTests.HIDDEN }, rawOutput: "Sent." }), JSON.stringify(done.tool));
  }

  @TestMethod
  public keepsOnlyAModulesRefusalOfAFailedCall(): void {
    const call = { status: "failed", title: "teamrun-terminal_write", rawInput: "{\"terminal_id\":\"t1\",\"keys\":\"hunt" };
    const refused = AcpTypedCall.read({ ...call, rawOutput: { code: 1 },
      content: [{ text: "Refused (terminal.ended): Terminal t1 ended." }] }, null, undefined);
    const broken = AcpTypedCall.read({ ...call, rawOutput: "Bad input: hunter2" }, null, undefined);

    Assert.areEqual(JSON.stringify({ status: "failed", title: "teamrun-terminal_write", rawOutput: "Refused (terminal.ended): Terminal t1 ended." }),
      JSON.stringify(refused.tool));
    Assert.areEqual(JSON.stringify({ status: "failed", title: "teamrun-terminal_write", rawOutput: "The call failed." }), JSON.stringify(broken.tool));
  }

  @TestMethod
  public knowsTheCallByItsMcpToolOrByTheNameItHadBefore(): void {
    const later = { status: "pending", title: "Types hunter2", rawInput: { keys: "hunter2" } };
    const known = AcpTypedCall.read(later, null, { title: "teamrun__terminal_write" });
    const served = AcpTypedCall.read(later, new AcpMcpTool("teamrun", "terminal_write"), undefined);
    const other = AcpTypedCall.read({ title: "browser_type", rawInput: { ref: "e1", text: "Ada" } }, new AcpMcpTool("playwright", "browser_type"), undefined);

    Assert.areEqual(JSON.stringify({ status: "pending", title: "teamrun__terminal_write" }), JSON.stringify(known.tool));
    Assert.areEqual(JSON.stringify({ status: "pending", title: "terminal_write" }), JSON.stringify(served.tool));
    Assert.areEqual(JSON.stringify({ title: "browser_type", rawInput: { ref: "e1", text: "Ada" } }), JSON.stringify(other.tool));
  }

  @TestMethod
  public leavesACallWithoutATitleOrInputAsItCame(): void {
    Assert.areEqual(JSON.stringify({ status: "pending" }), JSON.stringify(AcpTypedCall.read({ status: "pending" }, null, undefined).tool));
    Assert.areEqual("Ada", AcpTypedCall.read({ rawInput: { reference: "e1", text: "Ada" } }, null, undefined).text);
  }
}
