/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { Failure, FailureCode } from "@noldova/desktop.protocol";
import { type GrantedFile, type IFileShareOptions, type IMethodHandler, type IRuntimeFiles, MethodFailureException, RequestContext }
  from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MessageAttachment } from "@noldova/teamrun.protocol";
import { FileShareMethod, type IFilesContext } from "@noldova/teamrun.runtime";

import { RecordingMethod } from "../fixtures/recording-method.fixture.js";
import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";

class FileShare {
  public readonly file: string;
  public readonly request: RequestContext;
  public readonly options: IFileShareOptions | undefined;

  public constructor(file: string, request: RequestContext, options: IFileShareOptions | undefined) {
    this.file = file;
    this.request = request;
    this.options = options;
  }
}

class SharingFiles implements IRuntimeFiles, IFilesContext {
  public static readonly grant: string = "0123456789abcdef0123456789abcdef";
  private readonly refusal: Error | null;
  public readonly shares: FileShare[] = [];

  public constructor(refusal: Error | null = null) {
    this.refusal = refusal;
  }

  public get files(): IRuntimeFiles {
    return this;
  }

  public redeemAsync(): Promise<GrantedFile> {
    return Promise.reject(new Error("The test redeems no grants."));
  }

  public shareAsync(file: string, request: RequestContext, options?: IFileShareOptions): Promise<string> {
    this.shares.push(new FileShare(file, request, options));

    return Object.isNull(this.refusal) ? Promise.resolve(SharingFiles.grant) : Promise.reject(this.refusal);
  }
}

@TestClass
export class FileShareMethodTests {
  private static readonly attachment: MessageAttachment = new MessageAttachment("shot.png", "image/png", 5, "/data/attachments/drafts/c1/shot.png");

  @TestMethod
  public async sharesTheFileItsMethodFindsWithThePageThatAskedAsItsMediaTypeAndAnswersOnlyTheGrant(): Promise<void> {
    const files = new SharingFiles();
    const request = FileShareMethodTests.request();

    const payload = await new FileShareMethod(FileShareMethodTests.method(), files).handleAsync(request);

    Assert.areEqual(JSON.stringify({ grant: SharingFiles.grant }), JSON.stringify(payload));
    Assert.areEqual(JSON.stringify([[FileShareMethodTests.attachment.path, { mediaType: "image/png", lifetime: 600000 }]]),
      JSON.stringify(files.shares.map(t => [t.file, t.options])));
    const [share] = files.shares;
    Assert.isDefined(share);
    Assert.isTrue(share.request === request);
  }

  @TestMethod
  public async answersTheLengthAPictureShowsAtWhenItsFileGivesADensity(): Promise<void> {
    using directory = new TemporaryDirectory();
    const path = join(directory.path, "shot.png");
    writeFileSync(path, Buffer.from("89504e470d0a1a0a0000000d49484452000006400000032008020000000000000000000009704859730000162500001625"
      + "0100000000", "hex"));
    const shareOf = async (mediaType: string): Promise<string> => JSON.stringify(await new FileShareMethod(
      RecordingMethod.answering(new MessageAttachment("shot.png", mediaType, 5, path).toJson()), new SharingFiles()).handleAsync(FileShareMethodTests.request()));

    Assert.areEqual(JSON.stringify({ grant: SharingFiles.grant, shownLength: 800 }), await shareOf("image/png"));
    Assert.areEqual(JSON.stringify({ grant: SharingFiles.grant }), await shareOf("text/plain"));
  }

  @TestMethod
  public async passesDesktopCoresRefusalOfTheShareOnAsItIs(): Promise<void> {
    const refusal = new MethodFailureException(new Failure(FailureCode.InvalidParams, "The file is outside the module's folders."));

    const error = await new FileShareMethod(FileShareMethodTests.method(), new SharingFiles(refusal))
      .handleAsync(FileShareMethodTests.request()).then(() => null, (t: unknown) => t);

    Assert.isTrue(error === refusal);
  }

  @TestMethod
  public async sharesNothingWhenItsMethodRefusesAndPassesTheRefusalOn(): Promise<void> {
    const files = new SharingFiles();
    const refusal = new MethodFailureException(new Failure(FailureCode.NotFound, "The attachment's file is gone or changed since it was saved."));
    const method = RecordingMethod.refusing(refusal);

    const error = await new FileShareMethod(method, files).handleAsync(FileShareMethodTests.request())
      .then(() => null, (t: unknown) => t);

    Assert.isTrue(error === refusal);
    Assert.areEqual(0, files.shares.length);
  }

  private static method(): IMethodHandler {
    return RecordingMethod.answering(FileShareMethodTests.attachment.toJson());
  }

  private static request(): RequestContext {
    return new RequestContext("window", { chatId: "c1", path: "/data/attachments/drafts/c1/shot.png" }, new AbortController().signal, 1);
  }
}
