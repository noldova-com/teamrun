/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { JsonObject } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import type { StoredKeyFinding } from "@noldova/teamrun.core";
import { StoredKeyHider } from "@noldova/teamrun.providers";
import { Approval, MessageDetail, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import type { StoredKeyRecord } from "../fixtures/stored-key-record.fixture.js";
import { StoredKeyRecords } from "../fixtures/stored-key-records.fixture.js";

@TestClass
export class StoredKeyHiderTests {
  private static readonly MASK: string = ProtocolResources.maskedText;

  @TestMethod
  @TestData("an ACP agent's direct call")
  @TestData("an ACP agent's call that names the server in its metadata")
  @TestData("Grok's routed call")
  @TestData("Antigravity's wrapped call")
  @TestData("Antigravity's wrapped call with its copy")
  @TestData("Pi's call")
  @TestData("a local model's call")
  @TestData("a call with a field too many")
  @TestData("a command step of Claude Code")
  @TestData("a command step of Codex")
  public hidesOnlyTheKeysOfAStep(name: string): void {
    StoredKeyHiderTests.verify(StoredKeyRecords.named(StoredKeyRecords.changedSteps, name), StoredKeyHiderTests.hideStep, true, false);
  }

  @TestMethod
  @TestData("a command step whose output repeats the keys")
  @TestData("an output that repeats the keys")
  @TestData("an output that repeats the keys as JSON")
  @TestData("an explanation that repeats the keys")
  @TestData("metadata with other keys")
  public hidesTheKeysOfAStepAndCountsWhatStays(name: string): void {
    StoredKeyHiderTests.verify(StoredKeyRecords.named(StoredKeyRecords.partlyChangedSteps, name), StoredKeyHiderTests.hideStep, true, true);
  }

  @TestMethod
  @TestData("another server's tool of the same name")
  @TestData("another server's tool with the same fields")
  @TestData("another server's tool through Antigravity")
  @TestData("an ACP call without a title")
  @TestData("an ACP call without TeamRun's mark")
  @TestData("an ACP call whose copies differ")
  @TestData("an ACP call whose served copy differs")
  @TestData("Antigravity's wrapped call whose copy differs")
  @TestData("an ACP call without an id")
  @TestData("an ACP call whose input is written as text")
  @TestData("a written input that spells keys with an escape")
  @TestData("a written input within Grok's that spells keys with an escape")
  @TestData("a whole call of Grok's written as text")
  @TestData("Grok's call with its input in a file")
  @TestData("a call of Pi's MCP adapter")
  @TestData("a call of Pi's MCP adapter with other fields")
  @TestData("a tool that an extension adds to Pi")
  @TestData("a local model's call in a reply whose provider isn't known")
  @TestData("a sub-agent's call in a local model's reply")
  @TestData("a local model's call without a title")
  @TestData("keys in a list")
  @TestData("keys that are a number")
  @TestData("keys under another name")
  @TestData("keys without a terminal")
  @TestData("an input cut short")
  @TestData("an input that is a list")
  @TestData("a command step whose command isn't JSON's")
  @TestData("a command step whose text starts otherwise")
  @TestData("a command step without a text for its command")
  @TestData("a command step that isn't of kind Command")
  @TestData("a command step of another server")
  @TestData("a command step without the terminal's fields")
  @TestData("a command step that also has an input")
  @TestData("a call that names the server beside the tool")
  public leavesAStepAndCountsIt(name: string): void {
    StoredKeyHiderTests.verify(StoredKeyRecords.named(StoredKeyRecords.leftSteps, name), StoredKeyHiderTests.hideStep, false, true);
  }

  @TestMethod
  @TestData("page text")
  @TestData("computer text")
  @TestData("computer keys")
  @TestData("a command that names the tool")
  @TestData("a terminal that was read")
  @TestData("only Enter")
  @TestData("a call without its input")
  @TestData("a marked call without what the agent sent")
  @TestData("an input that a new step hid whole")
  @TestData("a call with only its terminal")
  @TestData("an output that is JSON")
  @TestData("a command step without keys")
  @TestData("a command step with hidden keys")
  @TestData("a command step with only Enter")
  @TestData("a command that was run")
  @TestData("no payload")
  public leavesAStepWithoutTerminalKeys(name: string): void {
    StoredKeyHiderTests.verify(StoredKeyRecords.named(StoredKeyRecords.cleanSteps, name), StoredKeyHiderTests.hideStep, false, false);
  }

  @TestMethod
  @TestData("Terminal's request")
  @TestData("Terminal's request without its call")
  @TestData("Claude Code's or Pi's request")
  @TestData("Codex's request")
  @TestData("an ACP agent's request that names the tool")
  @TestData("Grok's routed request")
  @TestData("Grok's routed request titled by its router")
  @TestData("Antigravity's wrapped request")
  public hidesOnlyTheKeysOfARequest(name: string): void {
    StoredKeyHiderTests.verify(StoredKeyRecords.named(StoredKeyRecords.changedRequests, name), StoredKeyHiderTests.hideRequest, true, false);
  }

  @TestMethod
  @TestData("Terminal's request with two entries for keys")
  @TestData("Terminal's request with a second entry for keys that isn't code")
  @TestData("Terminal's request with a first entry for keys that isn't code")
  @TestData("Terminal's request whose keys aren't code")
  @TestData("Terminal's request for another call")
  @TestData("Terminal's request with keys in a list")
  @TestData("another module's request with keys")
  @TestData("a request without a list of details")
  @TestData("a request whose kind and tool differ")
  @TestData("a local request or an extension's in Pi")
  @TestData("Codex's request in other words")
  @TestData("Codex's request for another server's tool")
  @TestData("an ACP request that names another server")
  @TestData("an ACP request for another server's tool")
  @TestData("a wrapped request for another tool")
  @TestData("a wrapped request with another title")
  @TestData("a wrapped request without a title")
  @TestData("a wrapped request without its copy")
  @TestData("an ACP request routed to another server's tool")
  @TestData("a routed request whose metadata names another server")
  @TestData("a routed request that names another server beside Grok's router")
  @TestData("a routed request without Grok's metadata")
  @TestData("a routed request of another router")
  @TestData("a routed request whose metadata names no tool")
  @TestData("a routed request with another title")
  @TestData("a routed request with a name")
  @TestData("a routed request with a field too many")
  @TestData("a routed request with keys in a list")
  @TestData("a wrapped request with metadata")
  @TestData("a wrapped request with a field too many")
  @TestData("a wrapped request whose copy differs")
  @TestData("an ACP request without a title")
  @TestData("an ACP request written as text")
  @TestData("an ACP request without a session")
  @TestData("an ACP request whose call has no id")
  public leavesARequestAndCountsIt(name: string): void {
    StoredKeyHiderTests.verify(StoredKeyRecords.named(StoredKeyRecords.leftRequests, name), StoredKeyHiderTests.hideRequest, false, true);
  }

  @TestMethod
  @TestData("a request without a payload")
  @TestData("a request for a command")
  @TestData("an ACP request without an input")
  @TestData("a page's request")
  @TestData("Terminal's request for a command")
  @TestData("Terminal's request with its keys hidden")
  public leavesARequestWithoutTerminalKeys(name: string): void {
    StoredKeyHiderTests.verify(StoredKeyRecords.named(StoredKeyRecords.cleanRequests, name), StoredKeyHiderTests.hideRequest, false, false);
  }

  @TestMethod
  public leavesShortKeysThatAnOutputRepeatsUncounted(): void {
    const step = StoredKeyRecords.step("terminal_write", { tool: "terminal_write", input: StoredKeyRecords.input("yes\r"), toolUseId: "u", title: "Used", output: "yes" });
    const finding = new StoredKeyHider().hideStep(step, "local");

    Assert.areEqual(JSON.stringify(step).replace("yes\\r", StoredKeyHiderTests.MASK), JSON.stringify(finding.hidden));
    Assert.isFalse(finding.isLeft);
  }

  @TestMethod
  @TestData("keys", "Sent.", false)
  @TestData("keys", "Sent keys.", true)
  @TestData("input", "Sent.", false)
  @TestData("input", "Sent input.", true)
  public countsKeysThatAreTheNameOfAFieldOnlyWhenATextRepeatsThem(keys: string, output: string, isLeft: boolean): void {
    const step = StoredKeyRecords.step("Used a tool", { tool: "terminal_write", input: StoredKeyRecords.input(keys), toolUseId: "u", title: "Used", output });
    const finding = new StoredKeyHider().hideStep(step, "local");

    Assert.isFalse(Object.isNull(finding.hidden));
    Assert.areEqual(isLeft, finding.isLeft);
  }

  @TestMethod
  public findsNothingMoreInARecordItHid(): void {
    for (const [name, record] of [...StoredKeyRecords.changedSteps, ...StoredKeyRecords.changedRequests]) {
      const hidden = record.build(StoredKeyHiderTests.MASK);
      const finding = "options" in hidden ? StoredKeyHiderTests.hideRequest(hidden) : StoredKeyHiderTests.hideStep(hidden, record.providerKind);
      Assert.isNull(finding.hidden, name);
      Assert.isFalse(finding.isLeft, name);
    }
  }

  private static verify(record: StoredKeyRecord, hide: (stored: JsonObject, providerKind: string | null) => StoredKeyFinding, isHidden: boolean, isLeft: boolean): void {
    const stored = record.build(StoredKeyRecords.KEYS);
    const before = JSON.stringify(stored);
    const finding = hide(stored, record.providerKind);

    Assert.areEqual(isHidden ? JSON.stringify(record.build(StoredKeyHiderTests.MASK)) : "null", JSON.stringify(finding.hidden));
    Assert.areEqual(isLeft, finding.isLeft);
    Assert.areEqual(before, JSON.stringify(stored));
  }

  private static hideStep(step: JsonObject, providerKind: string | null): StoredKeyFinding {
    MessageDetail.fromJson(step);
    return new StoredKeyHider().hideStep(step, providerKind);
  }

  private static hideRequest(request: JsonObject): StoredKeyFinding {
    Approval.fromJson(request);
    return new StoredKeyHider().hideRequest(request);
  }
}
