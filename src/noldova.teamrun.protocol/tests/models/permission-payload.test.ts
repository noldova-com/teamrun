/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException, type JsonObject } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PermissionDetail, PermissionDetailKind, PermissionPayload, PermissionRisk, Resources } from "@noldova/teamrun.protocol";

@TestClass
export class PermissionPayloadTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { module: "teamrun", subject: "chat-1", risk: "High", details: [{ label: "Chat", kind: "Text", value: "Release" }, { label: "Token", kind: "Secret", value: null }] };
    const payload = PermissionPayload.fromJson(json);

    Assert.areEqual(PermissionRisk.High, payload.risk);
    Assert.areEqual("Release,", payload.details.map(t => t.value ?? String.empty).join(","));
    Assert.areEqual(JSON.stringify(json), JSON.stringify(payload.toJson()));
  }

  @TestMethod
  public keepsACopyOfItsDetailsAndAllowsNoSubject(): void {
    const details = [new PermissionDetail("Folder", PermissionDetailKind.Code, "/work")];
    const payload = new PermissionPayload("notes", null, PermissionRisk.Low, details);
    details.pop();

    Assert.isNull(payload.subject);
    Assert.areEqual(1, payload.details.length);
  }

  @TestMethod
  public rejectsABlankModuleOrAnUnknownRisk(): void {
    Assert.areEqual("module", Assert.throws(() => new PermissionPayload(" ", null, PermissionRisk.Low, []), ArgumentException).parameterName);
    Assert.throws(() => PermissionPayload.fromJson({ module: "teamrun", subject: null, risk: "Severe", details: [] }), JsonException);
  }

  @TestMethod
  public roundTripsTheServedCallThatAskedAndLeavesItOutWhenTheRequestNamesNone(): void {
    const named = { module: "browser", subject: "c1", risk: "Medium", details: [], servedTool: "browser_click", servedInput: { ref: "e5", element: "Choose Team" } };
    const unnamed = { module: "browser", subject: "c1", risk: "Medium", details: [] };

    Assert.areEqual(JSON.stringify([named, unnamed]), JSON.stringify([PermissionPayload.fromJson(named).toJson(), PermissionPayload.fromJson(unnamed).toJson()]));
    Assert.isNull(PermissionPayload.fromJson(unnamed).served);
  }

  @TestMethod
  public rejectsABlankServedToolOrAServedToolWithoutItsInput(): void {
    Assert.areEqual("servedTool", Assert.throws(() => new PermissionPayload("browser", null, PermissionRisk.Low, [], { tool: " ", input: {} }), ArgumentException)
      .parameterName);
    Assert.throws(() => PermissionPayload.fromJson({ module: "browser", subject: null, risk: "Low", details: [], servedTool: "browser_click" }), JsonException);
    Assert.throws(() => PermissionPayload.fromJson({ module: "browser", subject: null, risk: "Low", details: [], servedTool: " ", servedInput: {} }), JsonException);
  }

  @TestMethod
  public tellsTheStepOfTheCallThatAskedFromAnotherOpenStepOfTheSameToolOrOneWithoutItsInput(): void {
    const payload = new PermissionPayload("browser", "c1", PermissionRisk.Medium, [], { tool: "browser_click", input: { ref: "e5", element: "Choose Team" } });

    Assert.areEqual(JSON.stringify([true, false, false, false, false]), JSON.stringify([
      payload.isCallOf("browser_click", { element: "Choose Team", ref: "e5" }),
      payload.isCallOf("browser_click", { ref: "e7", element: "Cancel" }),
      payload.isCallOf("browser_type", { ref: "e5", element: "Choose Team" }),
      payload.isCallOf("browser_click", undefined),
      new PermissionPayload("browser", "c1", PermissionRisk.Medium, []).isCallOf("browser_click", { ref: "e5", element: "Choose Team" })
    ]));
  }

  @TestMethod
  public tellsTheStepOfACallThatTypesOnTheComputerWhoseTextTheStepHides(): void {
    const ask = (tool: string, input: JsonObject): PermissionPayload => new PermissionPayload("computer-use", null, PermissionRisk.Medium, [], { tool, input });
    const type = ask("computer_type", { text: "Ada", summary: "Types the name" });
    const batch = ask("computer_batch", { actions: [{ action: "type", text: "Ada" }, { action: "key", keys: "enter" }], summary: "Signs in" });

    Assert.areEqual(JSON.stringify([true, false, true, false, false]), JSON.stringify([
      type.isCallOf("computer_type", { summary: "Types the name", text: "••••••••" }),
      type.isCallOf("computer_type", { summary: "Types the city", text: "••••••••" }),
      batch.isCallOf("computer_batch", { actions: [{ action: "type", text: "••••••••" }, { action: "key", keys: "enter" }], summary: "Signs in" }),
      batch.isCallOf("computer_batch", { actions: [{ action: "type", text: "••••••••" }, { action: "key", keys: "tab" }], summary: "Signs in" }),
      ask("teamrun_send", { text: "Hi" }).isCallOf("teamrun_send", { text: "••••••••" })
    ]));
  }

  @TestMethod
  public tellsTheStepOfATerminalWriteThatHidesItsKeys(): void {
    const payload = new PermissionPayload("terminal", "t1", PermissionRisk.High, [], { tool: "terminal_write", input: { terminal_id: "t1", keys: "y" } });

    Assert.areEqual(JSON.stringify([true, false, false]), JSON.stringify([
      payload.isCallOf("terminal_write", { keys: "••••••••", terminal_id: "t1" }),
      payload.isCallOf("terminal_write", { keys: "••••••••", terminal_id: "t2" }),
      payload.isCallOf("terminal_write", { terminal_id: "t1" })
    ]));
  }

  @TestMethod
  public tellsTheStepOfACallWhoseSummaryRepeatsTheTypedText(): void {
    const payload = new PermissionPayload("computer-use", null, PermissionRisk.High, [],
      { tool: "computer_type", input: { text: "sample-42", summary: "Enter sample-42" } });

    Assert.areEqual(JSON.stringify([true, false, false]), JSON.stringify([
      payload.isCallOf("computer_type", { text: "••••••••", summary: Resources.hiddenSummary }),
      payload.isCallOf("computer_type", { text: "••••••••", summary: "Enters the code" }),
      payload.isCallOf("computer_type", "sample-42")
    ]));
  }

  @TestMethod
  public tellsTheStepOfTextTypedIntoAPageThatHidesItByItsOtherInputs(): void {
    const payload = new PermissionPayload("browser", "p1", PermissionRisk.Medium, [],
      { tool: "browser_type", input: { reference: "e5", text: "shoes", submit: true } });

    Assert.areEqual(JSON.stringify([true, false, false, false]), JSON.stringify([
      payload.isCallOf("browser_type", { text: "••••••••", reference: "e5", submit: true }),
      payload.isCallOf("browser_type", { text: "••••••••", reference: "e6", submit: true }),
      payload.isCallOf("browser_type", { text: "••••••••", reference: "e5", submit: false }),
      payload.isCallOf("browser_type", { reference: "e5", submit: true })
    ]));
  }
}
