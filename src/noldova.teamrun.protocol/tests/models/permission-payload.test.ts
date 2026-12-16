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
import { PermissionDetail, PermissionDetailKind, PermissionPayload, PermissionRisk, Resources, ServedCall } from "@noldova/teamrun.protocol";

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
    Assert.areEqual("servedTool", Assert.throws(() => new ServedCall(" ", {}), ArgumentException).parameterName);
    Assert.throws(() => PermissionPayload.fromJson({ module: "browser", subject: null, risk: "Low", details: [], servedTool: "browser_click" }), JsonException);
    Assert.throws(() => PermissionPayload.fromJson({ module: "browser", subject: null, risk: "Low", details: [], servedTool: " ", servedInput: {} }), JsonException);
  }

  @TestMethod
  public tellsTheStepOfTheCallThatAskedFromAnotherOpenStepOfTheSameToolOrOneWithoutItsInput(): void {
    const payload = new PermissionPayload("browser", "c1", PermissionRisk.Medium, [], new ServedCall("browser_click", { ref: "e5", element: "Choose Team" }));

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
    const ask = (tool: string, input: JsonObject): PermissionPayload =>
      new PermissionPayload("computer-use", null, PermissionRisk.Medium, [], new ServedCall(tool, input));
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
    const payload = new PermissionPayload("terminal", "t1", PermissionRisk.High, [], new ServedCall("terminal_write", { terminal_id: "t1", keys: "y" }));

    Assert.areEqual(JSON.stringify([true, false, false]), JSON.stringify([
      payload.isCallOf("terminal_write", { keys: "••••••••", terminal_id: "t1" }),
      payload.isCallOf("terminal_write", { keys: "••••••••", terminal_id: "t2" }),
      payload.isCallOf("terminal_write", { terminal_id: "t1" })
    ]));
  }

  @TestMethod
  public tellsTheStepOfACallWhoseSummaryRepeatsTheTypedText(): void {
    const payload = new PermissionPayload("computer-use", null, PermissionRisk.High, [],
      new ServedCall("computer_type", { text: "sample-42", summary: "Enter sample-42" }));

    Assert.areEqual(JSON.stringify([true, false, false]), JSON.stringify([
      payload.isCallOf("computer_type", { text: "••••••••", summary: Resources.hiddenSummary }),
      payload.isCallOf("computer_type", { text: "••••••••", summary: "Enters the code" }),
      payload.isCallOf("computer_type", "sample-42")
    ]));
  }

  @TestMethod
  public hidesATerminalWritesKeysAndAnExplanationThatRepeatsThem(): void {
    const ask = (explanation: string): PermissionPayload => new PermissionPayload("terminal", "hash-of-hunter2", PermissionRisk.High, [
      new PermissionDetail("Terminal", PermissionDetailKind.Text, "Tools"), new PermissionDetail("Keys", PermissionDetailKind.Code, "hunter2⏎"),
      new PermissionDetail("Why", PermissionDetailKind.AgentText, explanation)],
    new ServedCall("terminal_write", { terminal_id: "t1", keys: "hunter2\r", explanation }));
    const details = (payload: PermissionPayload): string => payload.details.map(t => `${t.label}=${t.value}`).join(",");

    const told = ask("Signs in").withoutTypedText();
    const repeated = ask("Sends hunter2").withoutTypedText();

    Assert.areEqual("hash-of-hunter2", ask("Signs in").subject);
    Assert.isNull(told.subject);
    Assert.areEqual("Terminal=Tools,Keys=null,Why=Signs in", details(told));
    Assert.areEqual("Terminal=Tools,Keys=null,Why=null", details(repeated));
    Assert.areEqual(JSON.stringify({ terminal_id: "t1", keys: "••••••••", explanation: "Signs in" }), JSON.stringify(told.served?.input));
    Assert.isFalse(JSON.stringify(repeated.toJson()).includes("hunter2"));
    Assert.isTrue(told.isCallOf("terminal_write", { terminal_id: "t1", keys: "••••••••", explanation: "Signs in" }));
  }

  @TestMethod
  public hidesTextTypedOnTheComputerAlsoInsideABatchAndIntoAPageWithItsLength(): void {
    const batch = { actions: [{ action: "type", text: "hunter2" }, { action: "key", keys: "Enter" }], summary: "Signs in" };
    const computer = new PermissionPayload("computer-use", null, PermissionRisk.High, [
      new PermissionDetail("tool", PermissionDetailKind.Text, "computer_batch"),
      new PermissionDetail("arguments", PermissionDetailKind.Code, JSON.stringify(batch))], new ServedCall("computer_batch", batch)).withoutTypedText();
    const browser = new PermissionPayload("browser", "c1", PermissionRisk.High,
      [new PermissionDetail("Page", PermissionDetailKind.Text, "https://example.com"),
        new PermissionDetail("Text", PermissionDetailKind.Text, "7 characters, hidden")], new ServedCall("browser_type",
        { reference: "e1", text: "hunter2" })).withoutTypedText();

    Assert.areEqual("computer_batch,", computer.details.map(t => t.value ?? "").join(","));
    Assert.areEqual(JSON.stringify({ actions: [{ action: "type", text: "••••••••" }, { action: "key", keys: "Enter" }], summary: "Signs in" }),
      JSON.stringify(computer.served?.input));
    Assert.areEqual("Page=https://example.com,Text=null", browser.details.map(t => `${t.label}=${t.value}`).join(","));
    const plain = new PermissionPayload("browser", "c1", PermissionRisk.Medium, [new PermissionDetail("Text", PermissionDetailKind.AgentText, "Ada")]);
    Assert.isNull(plain.withoutTypedText().details[0]?.value);
    Assert.areEqual(JSON.stringify({ reference: "e1", text: "••••••••" }), JSON.stringify(browser.served?.input));
  }

  @TestMethod
  public hidesEveryDetailOfATypingCallWhoseModuleItDoesNotKnow(): void {
    const inputs: readonly JsonObject[] = [{ keys: "hunter2" }, { keys: "hunter2", explanation: "Signs in" }];
    for (const input of inputs) {
      const hidden = new PermissionPayload("notes", "n1", PermissionRisk.High, ["Terminal", "Why", "summary"].map(t =>
        new PermissionDetail(t, PermissionDetailKind.AgentText, "Sends hunter2")), new ServedCall("terminal_write", input)).withoutTypedText();

      Assert.areEqual("Terminal=Secret:null,Why=Secret:null,summary=Secret:null", hidden.details.map(t => `${t.label}=${t.kind}:${t.value}`).join(","));
      Assert.isFalse(JSON.stringify(hidden.toJson()).includes("hunter2"));
    }
  }

  @TestMethod
  public hidesTheKeysOfARequestWithoutItsCallAndLeavesEveryOtherRequestAsItIs(): void {
    const keys = [new PermissionDetail("Keys", PermissionDetailKind.Code, "hunter2"), new PermissionDetail("Why", PermissionDetailKind.AgentText, "Signs in")];
    const unserved = new PermissionPayload("terminal", "t1", PermissionRisk.High, keys).withoutTypedText();
    const others = [new PermissionPayload("terminal", "t1", PermissionRisk.High, [new PermissionDetail("Command", PermissionDetailKind.Code, "npm test")]),
      new PermissionPayload("notes", null, PermissionRisk.Low, keys),
      new PermissionPayload("terminal", "t1", PermissionRisk.High, [], new ServedCall("terminal_run", { command: "npm test" }))];

    Assert.areEqual("null,null", unserved.details.map(t => String(t.value)).join(","));
    Assert.isNull(unserved.served);
    for (const payload of others)
      Assert.areEqual(payload, payload.withoutTypedText());
  }

  @TestMethod
  public tellsTheStepOfTextTypedIntoAPageThatHidesItByItsOtherInputs(): void {
    const payload = new PermissionPayload("browser", "p1", PermissionRisk.Medium, [],
      new ServedCall("browser_type", { reference: "e5", text: "shoes", submit: true }));

    Assert.areEqual(JSON.stringify([true, false, false, false]), JSON.stringify([
      payload.isCallOf("browser_type", { text: "••••••••", reference: "e5", submit: true }),
      payload.isCallOf("browser_type", { text: "••••••••", reference: "e6", submit: true }),
      payload.isCallOf("browser_type", { text: "••••••••", reference: "e5", submit: false }),
      payload.isCallOf("browser_type", { reference: "e5", submit: true })
    ]));
  }
}
