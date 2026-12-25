/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ApplicationRef, type ComponentRef, EnvironmentInjector, Injector, createComponent, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException, WindowPartTokens } from "@noldova/desktop.window";
import {
  ContentClip,
  ContentRange,
  CutRange,
  DetailKind,
  ErrorCode,
  FileChangeSummary,
  Message,
  MessageAuthor,
  MessageContentReadParams,
  MessageDetail,
  MessageStatus,
  MethodName
} from "@noldova/teamrun.protocol";
import { ToolCallOutputState } from "@noldova/ui.components.angular";

import { HistoryMessageComponent } from "../../../src/app/components/history-message/history-message.component";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { ClippedContentService } from "../../../src/app/services/clipped-content.service";
import { Resources } from "../../../src/resources";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { JoinedFiles } from "../../fixtures/joined-files.fixture";
import { PartReads } from "../../fixtures/part-reads.fixture";
import { RefusedError } from "../../fixtures/refused-error.fixture";
import { Required } from "../../fixtures/required.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ClippedContentService", () => {
  const output = "o".repeat(10);
  const clipped = new MessageDetail(1, DetailKind.Command, "$ run", { output: "ooo" }, SampleData.timestamp, null, [new ContentClip("$.\"payload\".\"output\"", output.length)]);
  const message = new Message("m1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [new MessageDetail(0, DetailKind.Text, "hi", null, SampleData.timestamp), clipped], null, SampleData.timestamp, null, SampleData.timestamp);
  let context: FakeWindowPartContext;
  let service: ClippedContentService;

  beforeEach(() => {
    context = new FakeWindowPartContext();
    service = ClippedContentService.of(context);
  });

  it("reads through the context of the part its row is in, as Noldova Desktop builds a part, says a failed read and why, and loads it again", async () => {
    const clip = new ContentClip("$.\"text\"", 300_000);
    const start = new MessageDetail(0, DetailKind.Text, "Start", null, SampleData.timestamp, null, [clip]);
    const reply = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [start]);
    const environmentInjector = TestBed.inject(EnvironmentInjector);
    const application = TestBed.inject(ApplicationRef);
    const open = (part: FakeWindowPartContext): ComponentRef<HistoryMessageComponent> => {
      const elementInjector = Injector.create({
        providers: [
          { provide: WindowPartTokens.context, useValue: part },
          { provide: WindowPartTokens.shown, useValue: signal(true).asReadonly() },
          ChatStoreService.provider
        ],
        parent: environmentInjector
      });
      const row = createComponent(HistoryMessageComponent, { environmentInjector, elementInjector });
      row.setInput("message", reply);
      row.setInput("labelId", "label-1");
      document.body.append(PartReads.elementOf(row.location.nativeElement));
      application.attachView(row.hostView);
      return row;
    };
    const parts = [SampleData.createContext(), SampleData.createContext()].map(t =>
      t.answer(MethodName.MessageContentRead, () => Promise.reject(new RefusedError("Gone.", ErrorCode.NotFound, reply.id))));
    const rows = parts.map(open);
    const roots = rows.map(t => PartReads.elementOf(t.location.nativeElement));
    const line = Resources.formatClippedContentUnread(MethodName.MessageContentRead, clip.path, ErrorCode.NotFound, "Gone.");

    await Wait.until(() => expect(roots.map(t => PartReads.text(t, ".clipped-retry"))).toEqual([Resources.retryLabel, Resources.retryLabel]));
    const lines = parts.map(t => t.lines);
    parts[0]?.answer(MethodName.MessageContentRead, () => new ContentRange("Start and the rest.", 19, true).toJson());
    PartReads.one(Required.of(roots[0]), ".clipped-retry").click();
    const texts = (): (string | undefined)[] => parts.map(t => ClippedContentService.of(t).withLoaded(reply).details[0]?.text);
    await Wait.until(() => expect(texts()).toEqual(["Start and the rest.", "Start"]));

    expect(lines).toEqual([[line], [line]]);
    expect(parts.map(t => t.count(MethodName.MessageContentRead))).toEqual([2, 1]);
    for (const row of rows)
      row.destroy();
    for (const part of parts)
      ChatStoreService.release(part);
  });

  it("says a failed read and lets it load again when writing its log line fails too", async () => {
    context.answer(MethodName.MessageContentRead, () => Promise.reject(new RefusedError("Gone.", ErrorCode.NotFound, "m1")));
    const log = vi.spyOn(context, "log").mockImplementation(() => {
      throw new Error("The log is closed.");
    });

    const rejections: unknown[] = [];
    const record = (event: PromiseRejectionEvent): void => {
      rejections.push(event.reason);
      event.preventDefault();
    };
    window.addEventListener("unhandledrejection", record);
    onTestFinished(() => window.removeEventListener("unhandledrejection", record));
    const clip = new ContentClip("$.\"text\"", output.length);
    const text = message.withDetails([new MessageDetail(1, DetailKind.Text, "ooo", null, SampleData.timestamp, null, [clip])]);

    service.loadShown(service, text);
    await Wait.until(() => expect([service.stateOf("m1", [1]), log.mock.calls.length]).toEqual([ToolCallOutputState.Failed, 1]));
    for (let frame = 0; frame < 2; frame++)
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    context.answer(MethodName.MessageContentRead, () => new ContentRange(output, output.length, true).toJson());
    await service.loadAsync(text, [1]);

    expect(rejections).toEqual([]);
    expect(service.stateOf("m1", [1])).toBe(ToolCallOutputState.Idle);
    expect(service.withLoaded(text).details[0]?.text).toBe(output);
  });

  it("reads a clipped value in ranges until its end and shows the message with the full value, the same message each time", async () => {
    context.answer(MethodName.MessageContentRead, t => {
      const params = MessageContentReadParams.fromJson(t);
      const next = Math.min(output.length, params.offset + 4);
      return new ContentRange(output.slice(params.offset, next), next, next === output.length).toJson();
    });

    expect(service.withLoaded(message)).toBe(message);
    expect(service.outputStateOf("m1", 1, [])).toBe(ToolCallOutputState.Idle);
    await service.loadCallAsync(message, "1");
    const shown = service.withLoaded(message);

    expect(context.requests.map(t => MessageContentReadParams.fromJson(t.parameters).offset)).toEqual([0, 4, 8]);
    expect(shown.details[1]?.payload).toEqual({ output });
    expect(shown.details[1]?.clips).toEqual([]);
    expect(shown.details[0]).toBe(message.details[0]);
    expect(service.withLoaded(message)).toBe(shown);
    const plain = message.withDetails(message.details.slice(0, 1));
    expect(service.withLoaded(plain)).toBe(plain);
  });

  it("loads a tool's output up to what its card shows well and ends it with a line saying how much of the total it shows", async () => {
    const range = 1024 * 1024;
    const total = Resources.outputShownLength + 2 * range;
    const long = message.withDetails([new MessageDetail(1, DetailKind.Command, "$ run", { output: "ooo" }, SampleData.timestamp, null,
      [new ContentClip("$.\"payload\".\"output\"", total)])]);
    context.answer(MethodName.MessageContentRead, t => {
      const next = Math.min(total, MessageContentReadParams.fromJson(t).offset + range);
      return new ContentRange("x".repeat(range), next, next === total).toJson();
    });

    await service.loadAsync(long, [1]);
    const payload = service.withLoaded(long).details[0]?.payload;

    expect(context.count(MethodName.MessageContentRead)).toBe(Resources.outputShownLength / range);
    expect(payload).toEqual({ output: `${"x".repeat(Resources.outputShownLength)}\n${Resources.formatOutputShown(Resources.outputShownLength, total)}` });
    expect(Resources.formatOutputShown(8_388_608, 10_485_760)).toBe("Showing the first 8,388,608 of 10,485,760 characters.");
  });

  it("says a clipped output is loading while it reads, and failed and logged when a read fails or stops moving", async () => {
    const pending = new DeferredResponse();
    context.answer(MethodName.MessageContentRead, () => pending.promise);

    const loading = service.loadAsync(message, [1]);
    await Wait.until(() => expect(service.outputStateOf("m1", 1, [])).toBe(ToolCallOutputState.Loading));
    pending.reject(new RefusedError("Gone.", ErrorCode.NotFound, "m1"));
    await loading;
    const failed = service.outputStateOf("m1", 1, []);
    context.answer(MethodName.MessageContentRead, () => new ContentRange("o", 0, false).toJson());
    await service.loadAsync(message, [1]);

    const stalled = service.outputStateOf("m1", 1, []);
    context.answer(MethodName.MessageContentRead, () => Promise.reject(new RefusedError("Unexpected \"diff --git\" in JSON.", ErrorCode.Internal, "m1")));
    await service.loadAsync(message, [1]);
    context.answer(MethodName.MessageContentRead, () => Promise.reject("offline"));
    await service.loadAsync(message, [1]);
    const path = "$.\"payload\".\"output\"";

    expect(failed).toBe(ToolCallOutputState.Failed);
    expect(stalled).toBe(ToolCallOutputState.Failed);
    expect(context.count(MethodName.MessageContentRead)).toBe(4);
    expect(service.withLoaded(message)).toBe(message);
    expect(context.lines).toEqual([Resources.formatClippedContentUnread(MethodName.MessageContentRead, path, ErrorCode.NotFound, "Gone."),
      Resources.formatClippedContentUnread(MethodName.MessageContentRead, path, "ContentReadStalledException", Resources.formatContentReadStalled(path, 0)),
      Resources.formatClippedContentUnread(MethodName.MessageContentRead, path, ErrorCode.Internal, ErrorCode.Internal),
      Resources.formatClippedContentUnread(MethodName.MessageContentRead, path, Resources.failureWithoutError, Resources.failureWithoutError)]);
  });

  it("logs one line by its kind alone when Core's answer to a clip or a cut can't be used, since the error may quote the content", async () => {
    const cut = message.withDetails([new MessageDetail(1, DetailKind.Command, "$ run", { cells: [0] }, SampleData.timestamp, null, [],
      [new ContentClip("$.\"payload\".\"cells\"", 5)])]);
    context.answer(MethodName.MessageContentRead, () => ({ text: "diff --git", next: "diff --git", isEnd: true }));
    context.answer(MethodName.MessageCutRead, () => ({ value: ["diff --git"], next: "diff --git", isEnd: true }));

    await service.loadAsync(message, [1]);
    const clip = service.stateOf("m1", [1]);
    await service.loadAsync(cut, [1]);

    expect([clip, service.stateOf("m1", [1])]).toEqual([ToolCallOutputState.Failed, ToolCallOutputState.Failed]);
    expect(context.lines.length).toBe(2);
    expect(context.lines[0]).toContain(`${MethodName.MessageContentRead} couldn't read $."payload"."output" (`);
    expect(context.lines[1]).toContain(`${MethodName.MessageCutRead} couldn't read $."payload"."cells" (`);
    expect(context.lines.join()).not.toContain("diff --git");
  });

  it("loads on its own a clipped reply text or image, and leaves a clipped tool output for the reader to open", async () => {
    const text = new MessageDetail(2, DetailKind.Text, "t", null, SampleData.timestamp, null, [new ContentClip("$.\"text\"", 5)]);
    const image = new MessageDetail(3, DetailKind.Note, "image", { imageData: "i" }, SampleData.timestamp, null, [new ContentClip("$.\"payload\".\"imageData\"", 5)]);
    const drawn = new MessageDetail(4, DetailKind.Command, "Drew", { imageData: "i" }, SampleData.timestamp, null, image.clips);
    const shown = message.withDetails([...message.details, text, image, drawn]);
    context.answer(MethodName.MessageContentRead, () => new ContentRange("whole", 5, true).toJson());

    service.loadShown(service, shown);
    await Wait.until(() => expect(service.withLoaded(shown).details.map(t => t.clips.length)).toEqual([0, 1, 0, 0, 0]));

    expect(context.requests.map(t => MessageContentReadParams.fromJson(t.parameters).sequence).toSorted()).toEqual([2, 3, 4]);
    expect(service.withLoaded(shown).details[2]?.text).toBe("whole");
    expect(service.withLoaded(shown).details[3]?.payload).toEqual({ imageData: "whole" });
  });

  it("loads on its own a clipped diff whole, past what a tool's output shows, and says it loads and failed from its own step", async () => {
    const range = 1024 * 1024;
    const total = Resources.outputShownLength + range;
    const change = new MessageDetail(2, DetailKind.FileChange, "Changed files", { changes: [{ path: "a.ts", kind: "update", diff: "@@" }] }, SampleData.timestamp, null,
      [new ContentClip(ContentClip.pathOf(["payload", "changes", 0, "diff"]), total)]);
    const shown = message.withDetails([...message.details, change]);
    const pending = new DeferredResponse();
    context.answer(MethodName.MessageContentRead, () => pending.promise);
    service.loadShown(service, shown);
    await Wait.until(() => expect(service.stateOf("m1", [1, 2])).toBe(ToolCallOutputState.Loading));
    pending.reject(new RefusedError("Gone.", ErrorCode.NotFound, "m1"));
    await Wait.until(() => expect(service.stateOf("m1", [2])).toBe(ToolCallOutputState.Failed));
    const others = service.stateOf("m1", [1]);
    context.answer(MethodName.MessageContentRead, t => {
      const next = Math.min(total, MessageContentReadParams.fromJson(t).offset + range);
      return new ContentRange("x".repeat(range), next, next === total).toJson();
    });

    await service.loadAsync(shown, [2]);

    expect(others).toBe(ToolCallOutputState.Idle);
    expect(context.count(MethodName.MessageContentRead)).toBe(1 + total / range);
    expect(service.withLoaded(shown).details[2]?.payload).toEqual({ changes: [{ path: "a.ts", kind: "update", diff: "x".repeat(total) }] });
    expect(service.stateOf("m1", [2])).toBe(ToolCallOutputState.Idle);
  });

  it("loads a call whose card named no steps of its own from the call's own step", async () => {
    const output = new MessageDetail(2, DetailKind.Command, "> ls", null, SampleData.timestamp, null, [new ContentClip("$.\"text\"", 5)]);
    const shown = message.withDetails([...message.details, output]);
    context.answer(MethodName.MessageContentRead, () => new ContentRange("whole", 5, true).toJson());

    await service.loadCallAsync(shown, "2");

    expect(context.requests.map(t => MessageContentReadParams.fromJson(t.parameters).sequence)).toEqual([2]);
    expect(service.withLoaded(shown).details[2]?.text).toBe("whole");
  });

  it("loads a shown value's new clips while loads for its earlier clips still run, and lets an earlier load that ends last neither replace nor fail it", async () => {
    const versions = [5, 6, 7].map(t => message.withDetails([...message.details,
      new MessageDetail(2, DetailKind.Text, "t", null, SampleData.timestamp, null, [new ContentClip("$.\"text\"", t)])]));
    const reads = [new DeferredResponse(), new DeferredResponse(), new DeferredResponse()];
    const pending = [...reads];
    context.answer(MethodName.MessageContentRead, () => pending.shift()?.promise ?? new ContentRange(String.empty, 0, true).toJson());

    const loads = versions.map(t => service.loadAsync(t, [2]));
    await Wait.until(() => expect(context.count(MethodName.MessageContentRead)).toBe(3));
    reads[2]?.resolve(new ContentRange("newest!", 7, true).toJson());
    await loads[2];
    reads[0]?.resolve(new ContentRange("first", 5, true).toJson());
    reads[1]?.reject(new Error("Gone."));
    await Promise.all(loads);

    expect(versions.map(t => service.withLoaded(t).details[2]?.text)).toEqual(["t", "t", "newest!"]);
    expect(service.outputStateOf("m1", 2, [])).toBe(ToolCallOutputState.Idle);
  });

  it("reads a shown value once, not again while it loads or once it has loaded", async () => {
    const text = new MessageDetail(2, DetailKind.Text, "t", null, SampleData.timestamp, null, [new ContentClip("$.\"text\"", 5)]);
    const shown = message.withDetails([...message.details, text]);
    const pending = new DeferredResponse();
    context.answer(MethodName.MessageContentRead, () => pending.promise);

    service.loadShown(service, shown);
    service.loadShown(service, shown);
    pending.resolve(new ContentRange("whole", 5, true).toJson());
    await Wait.until(() => expect(service.withLoaded(shown).details[2]?.text).toBe("whole"));
    service.loadShown(service, shown);

    expect(context.count(MethodName.MessageContentRead)).toBe(1);
  });

  it("loads a reply text of any length on its own, up to what a card shows well, and ends it with a line saying how much it shows", async () => {
    const range = 1024 * 1024;
    const total = Resources.outputShownLength + range;
    const text = new MessageDetail(2, DetailKind.Text, "t", null, SampleData.timestamp, null, [new ContentClip("$.\"text\"", total)]);
    const shown = message.withDetails([...message.details, text]);
    context.answer(MethodName.MessageContentRead, t => {
      const next = Math.min(total, MessageContentReadParams.fromJson(t).offset + range);
      return new ContentRange("y".repeat(range), next, next === total).toJson();
    });

    service.loadShown(service, shown);
    await Wait.until(() => expect(service.withLoaded(shown).details[2]?.clips).toEqual([]));

    expect(service.withLoaded(shown).details[2]?.text)
      .toBe(`${"y".repeat(Resources.outputShownLength)}\n${Resources.formatOutputShown(Resources.outputShownLength, total)}`);
    expect(service.withLoaded(shown).details[1]?.clips).toHaveLength(1);
  });

  it("keeps what shown rows hold past what the window keeps, loading each once however often the rows ask, and drops one once its row lets it go", async () => {
    const third = Math.ceil(Resources.loadedContentLength / 3) + 1;
    const image = new MessageDetail(1, DetailKind.Note, "image", { imageData: "i" }, SampleData.timestamp, null, [new ContentClip("$.\"payload\".\"imageData\"", third)]);
    const first = new Message("m1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed, [image], null, SampleData.timestamp, null, SampleData.timestamp);
    const shown = [first, ...["m2", "m3"].map((t, index) => new Message(t, "c1", index + 1, MessageAuthor.User, null, MessageStatus.Completed, [image], null,
      SampleData.timestamp, null, SampleData.timestamp))];
    context.answer(MethodName.MessageContentRead, () => new ContentRange("z".repeat(third), third, true).toJson());

    for (const row of shown)
      service.loadShown(row, row);
    await Wait.until(() => expect(shown.map(t => service.withLoaded(t).details[0]?.clips.length)).toEqual([0, 0, 0]));
    for (const row of shown)
      service.loadShown(row, service.withLoaded(row));
    const reads = context.count(MethodName.MessageContentRead);
    service.release(first);
    await service
      .loadAsync(new Message("m4", "c1", 3, MessageAuthor.User, null, MessageStatus.Completed, [image], null, SampleData.timestamp, null, SampleData.timestamp), [1]);

    expect(reads).toBe(3);
    expect(shown.map(t => service.withLoaded(t).details[0]?.clips.length)).toEqual([1, 0, 0]);
  });

  it("keeps the loaded diffs of the earlier replies a card lists past what the window keeps until the card lets them go", async () => {
    const half = Resources.loadedContentLength / 2 + 1;
    const clips = [new ContentClip("$.\"payload\".\"diff\"", half)];
    const change = new MessageDetail(1, DetailKind.FileChange, "Changed files", { diff: "d" }, SampleData.timestamp, null, clips);
    const text = new MessageDetail(2, DetailKind.Text, "t", null, SampleData.timestamp, null, [new ContentClip("$.\"text\"", 5)]);
    const one = JoinedFiles.replyOf(1, String.empty).withDetails([change, text]);
    const two = JoinedFiles.replyOf(2, String.empty).withDetails([change, text]);
    const three = JoinedFiles.replyOf(3, String.empty).withDetails([change, text]);
    context.answer(MethodName.MessageContentRead, () => new ContentRange("z".repeat(half), half, true).toJson());

    service.holdChanges(service, [one, two]);
    await Promise.all([one, two].map(t => service.loadAsync(t, service.changesLeftOf(t))));
    const held = [one, two].map(t => JoinedFiles.clipCounts(service.withLoaded(t)));
    service.release(service);
    await service.loadAsync(three, [1]);

    expect(held).toEqual(["0 1", "0 1"]);
    expect([one, two, three].map(t => JoinedFiles.clipCounts(service.withLoaded(t)))).toEqual(["1 1", "1 1", "0 1"]);
  });

  it("drops the earliest loaded values once they hold more than the window keeps, so a dropped one shows its preview and loads again", async () => {
    const half = Resources.loadedContentLength / 2 + 1;
    const image = new MessageDetail(1, DetailKind.Note, "image", { imageData: "i" }, SampleData.timestamp, null, [new ContentClip("$.\"payload\".\"imageData\"", half)]);
    const first = message.withDetails([image]);
    const second = new Message("m2", "c1", 1, MessageAuthor.User, null, MessageStatus.Completed, [image], null, SampleData.timestamp, null, SampleData.timestamp);
    context.answer(MethodName.MessageContentRead, () => new ContentRange("z".repeat(half), half, true).toJson());

    await service.loadAsync(first, [1]);
    const held = service.withLoaded(first).details[0]?.clips.length;
    await service.loadAsync(second, [1]);

    expect(held).toBe(0);
    expect(service.withLoaded(first).details[0]?.clips).toHaveLength(1);
    expect(service.withLoaded(second).details[0]?.clips).toHaveLength(0);
    await service.loadAsync(first, [1]);
    expect(context.count(MethodName.MessageContentRead)).toBe(3);
  });
  it("reads a cut array and object in ranges of entries, puts them back at their paths, and reads on the long strings their ranges clip", async () => {
    const note = "n".repeat(12);
    const cut = message.withDetails([new MessageDetail(1, DetailKind.Command, "$ run", { cells: [0], input: { a: 1 } }, SampleData.timestamp, null, [],
      [new ContentClip("$.\"payload\".\"cells\"", 5), new ContentClip("$.\"payload\".\"input\"", 3)])]);
    context.answer(MethodName.MessageCutRead, t => {
      const params = MessageContentReadParams.fromJson(t);
      if (params.path.endsWith("\"input\""))
        return new CutRange({ a: 1, b: "nn", c: 3 }, 3, true, [new ContentClip("$.\"payload\".\"input\".\"b\"", note.length)]).toJson();
      const next = Math.min(5, params.offset + 2);
      return new CutRange([0, 1, 2, 3, 4].slice(params.offset, next), next, next === 5).toJson();
    }).answer(MethodName.MessageContentRead, () => new ContentRange(note, note.length, true).toJson());

    expect(service.withLoaded(cut)).toBe(cut);
    await service.loadAsync(cut, [1]);
    const shown = service.withLoaded(cut).details[0];

    expect(context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.MessageCutRead)).map(t => MessageContentReadParams.fromJson(t.parameters).offset))
      .toEqual([0, 2, 4, 0]);
    expect(shown?.payload).toEqual({ cells: [0, 1, 2, 3, 4], input: { a: 1, b: note, c: 3 } });
    expect([shown?.clips, shown?.cuts, shown?.isPartial]).toEqual([[], [], false]);
  });

  it("reads a cut inside another cut once, through the outer one, in place of its own clips", async () => {
    const cut = message.withDetails([new MessageDetail(1, DetailKind.Command, "$ run", { rows: [[0]], tail: "t" }, SampleData.timestamp, null,
      [new ContentClip("$.\"payload\".\"rows\"[0][0]", 300_000)], [new ContentClip("$.\"payload\".\"rows\"[0]", 3), new ContentClip("$.\"payload\"", 3)])]);
    context.answer(MethodName.MessageCutRead, () => new CutRange({ rows: [[0, 1, 2]], tail: "t", more: true }, 3, true).toJson());

    await service.loadAsync(cut, [1]);

    expect(context.requests.map(t => [t.method, MessageContentReadParams.fromJson(t.parameters).path]))
      .toEqual([[FakeWindowPartContext.qualify(MethodName.MessageCutRead), "$.\"payload\""]]);
    expect(service.withLoaded(cut).details[0]?.payload).toEqual({ rows: [[0, 1, 2]], tail: "t", more: true });
  });

  it("keeps only the entries of the last range's kind when a cut's ranges answer different kinds", async () => {
    const listed = message.withDetails([new MessageDetail(1, DetailKind.Command, "$ run", { cells: [0] }, SampleData.timestamp, null, [],
      [new ContentClip("$.\"payload\".\"cells\"", 3)])]);
    const fields = message.withDetails([new MessageDetail(2, DetailKind.Command, "$ run", { input: { a: 1 } }, SampleData.timestamp, null, [],
      [new ContentClip("$.\"payload\".\"input\"", 3)])]);
    context.answer(MethodName.MessageCutRead, t => {
      const params = MessageContentReadParams.fromJson(t);
      const ranges = params.path.endsWith("\"cells\"") ? [new CutRange({ a: 1 }, 1, false), new CutRange([1, 2], 3, true)]
        : [new CutRange([0], 1, false), new CutRange({ a: 1, b: 2 }, 3, true)];
      return ranges[params.offset]?.toJson() ?? null;
    });

    await service.loadAsync(listed, [1]);
    expect(service.withLoaded(listed).details[0]?.payload).toEqual({ cells: [1, 2] });
    await service.loadAsync(fields, [2]);

    expect(service.withLoaded(fields).details[0]?.payload).toEqual({ input: { a: 1, b: 2 } });
  });

  it("names the steps a file's whole diff still waits for, its patch and a cut list of files among them, and no others", () => {
    const clips = [new ContentClip("$.\"payload\"", 5)];
    const step = (sequence: number, kind: DetailKind, payload: JsonObject, cuts: readonly ContentClip[] = []): MessageDetail =>
      new MessageDetail(sequence, kind, "step", payload, SampleData.timestamp, null, cuts.length > 0 ? [] : clips, cuts);
    const reply = message.withDetails([
      step(0, DetailKind.Command, { tool: "Edit", toolUseId: "e1", input: { file_path: "a.ts", old_string: "x", new_string: "y" } }),
      step(1, DetailKind.Note, { toolUseId: "e1", patch: "@@ -1 +1 @@" }),
      step(2, DetailKind.Command, { output: "o" }),
      step(3, DetailKind.FileChange, { changes: [{ path: "b.ts", kind: "update", diff: "" }] }),
      step(4, DetailKind.FileChange, { changes: [] }, [new ContentClip("$.\"payload\".\"changes\"", 5)]),
      step(5, DetailKind.Command, {}, [new ContentClip("$.\"payload\"", 5)]),
      step(6, DetailKind.Command, { cells: [] }, [new ContentClip("$.\"payload\".\"cells\"", 5)])]);

    expect(service.changesLeftOf(reply)).toEqual([0, 1, 3, 4, 5]);
    expect(service.changesLeftOf(reply, "a.ts")).toEqual([0, 1, 4, 5]);
    expect(service.changesLeftOf(reply, "b.ts")).toEqual([3, 4, 5]);
    expect(service.changesLeftOf(message.withDetails(message.details.slice(0, 1)))).toEqual([]);
  });

  it("loads an edit's patch on its own unless the reply's files came with it, whole, and keeps those files and that earlier steps are left", async () => {
    const total = Resources.outputShownLength + 5;
    const path = ContentClip.pathOf(["payload", "patch"]);
    const edit = new MessageDetail(0, DetailKind.Command, "Edit",
      { tool: "Edit", toolUseId: "e1", input: { file_path: "a.ts", old_string: "x", new_string: "y" } }, SampleData.timestamp);
    const patch = new MessageDetail(1, DetailKind.Note, "Edited", { toolUseId: "e1", patch: "@@" }, SampleData.timestamp, null, [new ContentClip(path, total)]);
    const reply = message.withDetails([edit, patch], true).withFiles([new FileChangeSummary("a.ts", "update", 1, 1, true)]);
    context.answer(MethodName.MessageContentRead, t => MessageContentReadParams.fromJson(t).offset === 0
      ? new ContentRange("x".repeat(total - 5), total - 5, false).toJson() : new ContentRange("y".repeat(5), total, true).toJson());

    service.loadShown(service, reply, false);
    const unasked = context.count(MethodName.MessageContentRead);
    service.loadShown(service, reply);
    await Wait.until(() => expect(service.withLoaded(reply).details[1]?.isPartial).toBe(false));
    const loaded = service.withLoaded(reply);

    expect(unasked).toBe(0);
    expect(loaded.details[1]?.payload).toEqual({ toolUseId: "e1", patch: `${"x".repeat(total - 5)}yyyyy` });
    expect([loaded.hasEarlierDetails, loaded.files?.map(t => t.path)]).toEqual([true, ["a.ts"]]);
  });

  it("reads a reply's new change on its own once, and a failed one again only when asked to or when it grew", async () => {
    const reply = JoinedFiles.replyOf(1, "Done.", JoinedFiles.cut("a.ts", "@@ -1 +1 @@\n-one\n+two\n"));
    const grown = JoinedFiles.replyOf(1, "Done.", JoinedFiles.cut("a.ts", "@@ -1 +1,2 @@\n-one\n+two\n+three\n"));
    const endAsync = (): Promise<void> => Wait.until(() => expect(service.stateOf(reply.id, [0])).toBe(ToolCallOutputState.Failed));
    context.answer(MethodName.MessageContentRead, () => Promise.reject(new RefusedError("Gone.", ErrorCode.NotFound, reply.id)));
    const counts: number[] = [];

    service.loadNew(reply, [0, 1]);
    service.loadNew(reply, [0]);
    await endAsync();
    counts.push(context.count(MethodName.MessageContentRead));
    service.loadNew(reply, [0]);
    service.loadShown(service, reply);
    counts.push(context.count(MethodName.MessageContentRead));
    await service.loadAsync(reply, [0]);
    counts.push(context.count(MethodName.MessageContentRead));
    service.loadNew(grown, [0]);
    await endAsync();

    expect([...counts, context.count(MethodName.MessageContentRead)]).toEqual([1, 1, 2, 3]);
  });

  it.each([FailureCode.Disconnected, FailureCode.Unavailable, FailureCode.Updating])("reads a change again once the runtime is back when its read was cut off as %s, and no other failed one",
    async code => {
      const whole = "@@ -1 +1 @@\n-one\n+two\n";
      const reply = JoinedFiles.replyOf(1, "Done.", JoinedFiles.cut("a.ts", whole));
      const refused = message.withDetails([new MessageDetail(1, DetailKind.Text, "ooo", null, SampleData.timestamp, null, [new ContentClip("$.\"text\"", output.length)])]);
      const states = (): ToolCallOutputState[] => [service.stateOf(reply.id, [0]), service.stateOf("m1", [1])];
      context.answer(MethodName.MessageContentRead, t => Promise.reject(new RuntimeRequestException(
        MessageContentReadParams.fromJson(t).messageId === reply.id ? code : ErrorCode.NotFound, "Gone.")));
      service.loadNew(reply, [0]);
      service.loadNew(refused, [1]);
      await Wait.until(() => expect(states()).toEqual([ToolCallOutputState.Failed, ToolCallOutputState.Failed]));
      context.answer(MethodName.MessageContentRead, () => new ContentRange(whole, whole.length, true).toJson());

      ClippedContentService.resync(context);
      await Wait.until(() => expect(states()).toEqual([ToolCallOutputState.Idle, ToolCallOutputState.Failed]));
      ClippedContentService.resync(context);
      ClippedContentService.resync(new FakeWindowPartContext());

      expect([context.count(MethodName.MessageContentRead), service.changesLeftOf(service.withLoaded(reply))]).toEqual([3, []]);
    });

  it("applies a live detail that changes no file with the files held, and one that may with the counts last known until it is read", async () => {
    const files = [new FileChangeSummary("a.ts", "update", 7, 2, true)];
    const held = JoinedFiles.replyOf(1, "Done.", JoinedFiles.edit("a.ts", "@@ -1 +1 @@\n-one\n+two\n")).withFiles(files);
    const cutPayload = new MessageDetail(0, DetailKind.Command, "$ run", null, SampleData.timestamp, null, [],
      [new ContentClip(ContentClip.pathOf(["payload"]), 3)]);
    const countsOf = (reply: Message): readonly string[] => service.filesOf(reply).files.map(t => `${t.path} +${t.additions} -${t.deletions}`);

    const said = service.withDetail(held, JoinedFiles.said("Done now.", 3));
    const grown = service.withDetail(said, JoinedFiles.cutList("a.ts", 1));
    const unknown = service.withDetail(JoinedFiles.replyOf(2, "Done."), JoinedFiles.cutList("a.ts", 1));
    const replaced = service.withDetail(held, JoinedFiles.said("No edit.", 0));

    expect([said.details.map(t => t.sequence), said.files]).toEqual([[0, 2, 3], files]);
    expect([grown.files, service.withDetail(held, cutPayload).files]).toEqual([null, null]);
    expect([countsOf(said), countsOf(grown), countsOf(unknown), countsOf(replaced)]).toEqual([["a.ts +7 -2"], ["a.ts +7 -2"], [], []]);
  });

  it("keeps the last known counts with the reply still being read alone, through its next versions, and with none that ended or is opened again", async () => {
    const diff = "@@ -1 +1 @@\n-one\n+two\n";
    const edit = JoinedFiles.edit("a.ts", diff);
    const replies = [1, 2, 3].map(t => service.withDetail(JoinedFiles.replyOf(t, "Done.", edit), JoinedFiles.cut("a.ts", diff, 3)));
    const countsOf = (reply: Message): readonly string[] => service.filesOf(service.withLoaded(reply)).files
      .map(t => `${t.path} +${t.additions} -${t.deletions}`);
    const reading = replies.map(t => countsOf(t));
    const [pending, ...ended] = replies.toReversed().map(t => Required.of(t));
    context.answer(MethodName.MessageContentRead, () => new ContentRange(diff, diff.length, true).toJson());

    await Promise.all(ended.map(t => service.loadAsync(t, [3])));
    const next = service.withDetail(Required.of(pending), JoinedFiles.said("Done now.", 4));
    const cut = service.following(next, next.withDetails(next.details.slice(-1), true));
    const opened = Required.of(pending).withDetails(Required.of(pending).details);
    const grown = ended.map(t => service.withDetail(service.withDetail(t, JoinedFiles.said("Done now.", 4)), JoinedFiles.cut("a.ts", diff, 5)));

    expect(reading).toEqual([["a.ts +1 -1"], ["a.ts +1 -1"], ["a.ts +1 -1"]]);
    expect([countsOf(next), countsOf(cut), countsOf(opened)]).toEqual([["a.ts +1 -1"], ["a.ts +1 -1"], []]);
    expect([ended.map(t => countsOf(t)), grown.map(t => countsOf(t))]).toEqual([[["a.ts +2 -2"], ["a.ts +2 -2"]], [["a.ts +2 -2"], ["a.ts +2 -2"]]]);
  });

  it("says a cut detail failed when a cut read stops moving", async () => {
    const cut = message.withDetails([new MessageDetail(1, DetailKind.Command, "$ run", { cells: [0] }, SampleData.timestamp, null, [],
      [new ContentClip("$.\"payload\".\"cells\"", 5)])]);
    context.answer(MethodName.MessageCutRead, () => new CutRange([0], 0, false).toJson());

    expect(service.outputStateOf("m1", 1, [])).toBe(ToolCallOutputState.Idle);
    await service.loadCallAsync(cut, "1");

    expect(service.stateOf("m1", [1])).toBe(ToolCallOutputState.Failed);
    expect(service.withLoaded(cut)).toBe(cut);
  });
});
