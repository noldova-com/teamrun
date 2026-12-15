/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import { WindowPartTokens } from "@noldova/desktop.window";
import { Approval, ApprovalContentReadParams, ApprovalKind, ApprovalStatus, ContentClip, ContentRange, ErrorCode, MethodName } from "@noldova/teamrun.protocol";

import { ApprovalContentService } from "../../../src/app/services/approval-content.service";
import { Resources } from "../../../src/resources";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { RefusedError } from "../../fixtures/refused-error.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("ApprovalContentService", () => {
  const path = "$.\"payload\".\"input\".\"text\"";
  const text = "0123456789";
  const ask = (clips: readonly ContentClip[], id: string = "ap1"): Approval => new Approval(id, "m2", ApprovalKind.Tool, "write", "write", { input: { text: "012" } },
    SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp, null, [], null, false, clips);
  const clipped = ask([new ContentClip(path, text.length)]);
  let context: FakeWindowPartContext;
  let service: ApprovalContentService;

  beforeEach(() => {
    context = new FakeWindowPartContext();
    service = ApprovalContentService.of(context);
  });

  it("is one for each part of the window", () => {
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ApprovalContentService.provider] });

    expect(TestBed.inject(ApprovalContentService)).toBe(service);
    expect(ApprovalContentService.of(new FakeWindowPartContext())).not.toBe(service);
  });

  it("reads a cut text to its end once, and shows the request whole with it, however its status changes", async () => {
    context.answer(MethodName.ApprovalContentRead, t => {
      const { approvalId, path: asked, offset } = ApprovalContentReadParams.fromJson(t);
      expect([approvalId, asked]).toEqual(["ap1", path]);
      const next = Math.min(text.length, offset + 4);
      return new ContentRange(text.slice(offset, next), next, next === text.length).toJson();
    });

    await Promise.all([service.readAsync(clipped), service.readAsync(clipped)]);
    await service.readAsync(clipped);

    const shown = [clipped, clipped.withDecision("yes", SampleData.timestamp)].map(t => service.withRead(t));
    expect(context.count(MethodName.ApprovalContentRead)).toBe(3);
    expect(shown.map(t => [t.payload, t.isPartial, t.isSummaryWhole, t.status])).toEqual([[{ input: { text } }, false, false, ApprovalStatus.Pending],
      [{ input: { text } }, false, false, ApprovalStatus.Approved]]);
  });

  it("leaves a request that isn't cut as it is, and one whose text is too long to show without asking for it", async () => {
    const whole = ask([]);
    const long = ask([new ContentClip(path, Resources.outputShownLength + 1)]);

    await Promise.all([service.readAsync(whole), service.readAsync(long)]);

    expect([service.withRead(whole), service.withRead(long)]).toEqual([whole, long]);
    expect(context.count(MethodName.ApprovalContentRead)).toBe(0);
  });

  it("puts back the texts it could read, and keeps the request partial for the one it couldn't", async () => {
    const note = new ContentClip("$.\"payload\".\"note\"", Resources.outputShownLength + 1);
    const two = ask([new ContentClip(path, text.length), note]);
    context.answer(MethodName.ApprovalContentRead, () => new ContentRange(text, text.length, true).toJson());

    await service.readAsync(two);
    const shown = service.withRead(two);

    expect([shown.payload, shown.isPartial, shown.clips.map(t => t.path)]).toEqual([{ input: { text } }, true, [note.path]]);
  });

  it("keeps the request partial when a read is refused or goes no further, logs why, and reads it again when asked", async () => {
    context.answer(MethodName.ApprovalContentRead, () => Promise.reject(new RefusedError("Gone.", ErrorCode.NotFound, "ap1")));
    await service.readAsync(clipped);
    context.answer(MethodName.ApprovalContentRead, () => Promise.reject(new RefusedError("Secret.", ErrorCode.Internal, "ap1")));
    await service.readAsync(clipped);
    context.answer(MethodName.ApprovalContentRead, () => Promise.reject(new TypeError("Broken.")));
    await service.readAsync(clipped);
    context.answer(MethodName.ApprovalContentRead, () => new ContentRange("012", 0, false).toJson());
    await service.readAsync(clipped);

    expect(service.withRead(clipped)).toBe(clipped);
    expect(context.lines.slice(0, 3)).toEqual([Resources.formatClippedContentUnread(MethodName.ApprovalContentRead, path, ErrorCode.NotFound, "Gone."),
      Resources.formatClippedContentUnread(MethodName.ApprovalContentRead, path, ErrorCode.Internal, ErrorCode.Internal),
      Resources.formatClippedContentUnread(MethodName.ApprovalContentRead, path, "TypeError", "TypeError")]);
    expect(context.lines[3]).toContain("ContentReadStalledException");

    context.answer(MethodName.ApprovalContentRead, () => new ContentRange(text, text.length, true).toJson());
    await service.readAsync(clipped);
    expect(service.withRead(clipped).payload).toEqual({ input: { text } });
  });

  it("goes on when a failure has no error or its log line can't be written", async () => {
    context.answer(MethodName.ApprovalContentRead, () => Promise.reject("gone"));
    const log = vi.spyOn(context, "log").mockImplementation(() => {
      throw new Error("The log is closed.");
    });

    await service.readAsync(clipped);

    expect(log).toHaveBeenCalledWith(Resources.formatClippedContentUnread(MethodName.ApprovalContentRead, path, Resources.failureWithoutError,
      Resources.failureWithoutError));
    expect(service.withRead(clipped)).toBe(clipped);
  });

  it("drops the texts read first when it holds too much", async () => {
    const long = "x".repeat(Resources.outputShownLength);
    context.answer(MethodName.ApprovalContentRead, () => new ContentRange(long, long.length, true).toJson());
    const count = Resources.loadedContentLength / Resources.outputShownLength + 1;
    const asks = Array.from({ length: count }, (_, t) => ask([new ContentClip(path, long.length)], `ap${String(t)}`));
    for (const each of asks)
      await service.readAsync(each);

    expect(asks.map(t => service.withRead(t).isPartial)).toEqual([true, ...Array.from({ length: count - 1 }, () => false)]);
  });
});
