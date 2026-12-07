/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readdirSync, readFileSync, truncateSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { FailureCode } from "@noldova/desktop.protocol";
import { type IMethodHandler, type IRuntimePartContext, MethodFailureException, RequestContext } from "@noldova/desktop.runtime";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { JsonValue } from "@noldova/context.json";
import { AttachmentStore, type IConversationEngine, type ILog, type IOpenedFile } from "@noldova/teamrun.core";
import { AttachmentInput, MessageAttachment } from "@noldova/teamrun.protocol";
import { GrantedAttachmentMethod, Resources } from "@noldova/teamrun.runtime";

import { GrantedFiles } from "../fixtures/granted-files.fixture.js";
import { RecordingMethod } from "../fixtures/recording-method.fixture.js";
import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";

class LoggingFiles implements Pick<IRuntimePartContext, "files" | "log">, ILog {
  public readonly files: GrantedFiles;
  public readonly lines: string[] = [];

  public constructor(files: GrantedFiles) {
    this.files = files;
  }

  public get log(): ILog {
    return this;
  }

  public write(message: string): void {
    this.lines.push(message);
  }
}

class StoringEngine implements Pick<IConversationEngine, "prepareOpenedAttachmentAsync"> {
  private readonly store: AttachmentStore;

  public constructor(folder: string) {
    this.store = new AttachmentStore(folder);
  }

  public prepareOpenedAttachmentAsync(input: AttachmentInput, source: IOpenedFile): Promise<MessageAttachment> {
    return this.store.prepareOpenedAsync(input, source);
  }
}

@TestClass
export class GrantedAttachmentMethodTests {
  @TestMethod
  public async redeemsTheGrantInItsRequestCopiesTheOpenFileIntoTheStoreAndClosesIt(): Promise<void> {
    using directory = new TemporaryDirectory();
    const chosen = join(directory.path, "report.pdf");
    writeFileSync(chosen, "report");
    const granted = new GrantedFiles();
    granted.grant("g1", chosen);
    const request = GrantedAttachmentMethodTests.request(new AttachmentInput("report.pdf", "application/pdf", null, null, "g1").toJson());

    const prepared = MessageAttachment.fromJson(await GrantedAttachmentMethodTests.method(directory.path, granted).handleAsync(request));

    Assert.areEqual("report.pdf application/pdf 6", `${prepared.name} ${prepared.mediaType} ${prepared.size}`);
    Assert.areEqual(join(directory.path, "attachments", "drafts"), dirname(prepared.path));
    Assert.areEqual("report", readFileSync(prepared.path, "utf8"));
    Assert.areEqual("g1", granted.redeemed.join(","));
    Assert.isTrue(granted.requests.length === 1 && granted.requests[0] === request);
    Assert.areEqual("-1", granted.opened.map(t => t.fd).join(","));
  }

  @TestMethod
  public async keepsACopysResultWhenClosingTheFileFailsAndLogsTheCloseByKind(): Promise<void> {
    using directory = new TemporaryDirectory();
    const chosen = join(directory.path, "report.pdf");
    writeFileSync(chosen, "report");
    const granted = new GrantedFiles();
    granted.grant("g1", chosen);
    granted.failsClose = true;
    const context = new LoggingFiles(granted);
    const request = GrantedAttachmentMethodTests.request(new AttachmentInput("report.pdf", "application/pdf", null, null, "g1").toJson());

    const prepared = MessageAttachment.fromJson(await GrantedAttachmentMethodTests.method(directory.path, granted, null, context).handleAsync(request));

    Assert.areEqual("report", readFileSync(prepared.path, "utf8"));
    Assert.areEqual(Resources.formatAttachmentNotClosed("Error"), context.lines.join("|"));
  }

  @TestMethod
  public async passesAnInputByItsBytesOrSavedPathAndAPayloadItCantReadToItsMethodWithoutRedeeming(): Promise<void> {
    using directory = new TemporaryDirectory();
    const granted = new GrantedFiles();
    const method = RecordingMethod.answering("passed");
    const payloads = [new AttachmentInput("a.txt", "text/plain", "YQ==", null).toJson(), new AttachmentInput("a.txt", "text/plain", null, "/data/a.txt").toJson(),
      { name: "a.txt", grant: "g1" }];

    for (const payload of payloads)
      Assert.areEqual("passed", await GrantedAttachmentMethodTests.method(directory.path, granted, method).handleAsync(GrantedAttachmentMethodTests.request(payload)));

    Assert.areEqual(JSON.stringify(payloads), JSON.stringify(method.payloads));
    Assert.areEqual(0, granted.redeemed.length);
  }

  @TestMethod
  public async refusesAGrantDesktopCoreRefusesWithoutCopyingAnything(): Promise<void> {
    using directory = new TemporaryDirectory();
    const chosen = join(directory.path, "report.pdf");
    writeFileSync(chosen, "report");
    const granted = new GrantedFiles();
    granted.grant("g1", chosen);
    const method = GrantedAttachmentMethodTests.method(directory.path, granted);
    const input = new AttachmentInput("report.pdf", "application/pdf", null, null, "g1").toJson();
    await method.handleAsync(GrantedAttachmentMethodTests.request(input));

    for (const payload of [input, new AttachmentInput("report.pdf", "application/pdf", null, null, "made-up").toJson()]) {
      const refused = await Assert.throwsAsync(() => method.handleAsync(GrantedAttachmentMethodTests.request(payload)), MethodFailureException);
      Assert.areEqual(`${FailureCode.InvalidParams} The file's grant is unknown, already used or expired.`, `${refused.failure.code} ${refused.failure.message}`);
    }
    Assert.areEqual(1, readdirSync(join(directory.path, "attachments", "drafts")).length);
  }

  @TestMethod
  public async passesTheStoresRefusalOnAsTheDispatcherWouldAndClosesTheFileWithoutKeepingACopy(): Promise<void> {
    using directory = new TemporaryDirectory();
    const chosen = join(directory.path, "large.png");
    writeFileSync(chosen, "");
    truncateSync(chosen, 10 * 1024 * 1024 + 1);
    const granted = new GrantedFiles();
    granted.grant("g1", chosen);
    const request = GrantedAttachmentMethodTests.request(new AttachmentInput("large.png", "image/png", null, null, "g1").toJson());

    const refused = await Assert.throwsAsync(() => GrantedAttachmentMethodTests.method(directory.path, granted).handleAsync(request), MethodFailureException);

    Assert.areEqual(`${FailureCode.InvalidParams} Attach up to 10 files: 10 MiB per image and 100 MiB per file.`, `${refused.failure.code} ${refused.failure.message}`);
    Assert.areEqual("-1", granted.opened.map(t => t.fd).join(","));
    Assert.isFalse(existsSync(join(directory.path, "attachments", "drafts")));
  }

  private static method(folder: string, granted: GrantedFiles, method: IMethodHandler | null = null, context: LoggingFiles = new LoggingFiles(granted)): GrantedAttachmentMethod {
    const wrapped = method ?? RecordingMethod.refusing(new Error("The test passes no inputs on."));

    return new GrantedAttachmentMethod(wrapped, context, new StoringEngine(folder));
  }

  private static request(payload: JsonValue): RequestContext {
    return new RequestContext("window", payload, new AbortController().signal, 1);
  }
}
