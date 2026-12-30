/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ReplyExpansion } from "../../../src/app/models/reply-expansion";

describe("ReplyExpansion", () => {
  it("gives a step's opening once, only to the block that draws the step, and not after it's closed again", () => {
    const expansion = new ReplyExpansion();
    [1, 2, 3].forEach(t => expansion.noteOpening(t, true));
    expansion.noteOpening(2, false);

    expect([[4], [1, 2], [1, 3], [3]].map(t => [...expansion.takeOpenings(t)])).toEqual([[], [1], [3], []]);
    expect(expansion.hasChanges).toBe(false);
  });

  it("has no changes while nothing in the reply is expanded", () => {
    expect(new ReplyExpansion().hasChanges).toBe(false);
  });

  it("has changes once an activity, its closing or a handover is opened", () => {
    const activity = new ReplyExpansion();
    activity.activity.set(new Set([1]));
    const closed = new ReplyExpansion();
    closed.activityClosed.set(new Set([1]));
    const handover = new ReplyExpansion();
    handover.handovers.set(new Set([1]));

    expect([activity.hasChanges, closed.hasChanges, handover.hasChanges]).toEqual([true, true, true]);
  });

  it("has changes once more of an activity's children are shown", () => {
    const expansion = new ReplyExpansion();
    expansion.activityChildren.set(new Map([[1, 40]]));

    expect(expansion.hasChanges).toBe(true);
  });

  it("has changes once a file's diff is opened or wrapped", () => {
    const opened = new ReplyExpansion();
    opened.files.set(new Set(["a.ts"]));
    const wrapped = new ReplyExpansion();
    wrapped.wrappedFiles.set(new Set(["a.ts"]));

    expect([opened.hasChanges, wrapped.hasChanges]).toEqual([true, true]);
  });

  it("has file changes once the file list, all its files, a diff or its wrapping is opened, and none for the rest of the reply", () => {
    const list = new ReplyExpansion();
    list.fileList.set(true);
    const all = new ReplyExpansion();
    all.allFiles.set(true);
    const opened = new ReplyExpansion();
    opened.files.set(new Set(["a.ts"]));
    const wrapped = new ReplyExpansion();
    wrapped.wrappedFiles.set(new Set(["a.ts"]));
    const plan = new ReplyExpansion();
    plan.plan.set(true);

    expect([list, all, opened, wrapped, plan, new ReplyExpansion()].map(t => t.hasFileChanges)).toEqual([true, true, true, true, false, false]);
  });

  it("has changes once the file list, all its files or the plan is opened, the file list folded by default", () => {
    const list = new ReplyExpansion();
    list.fileList.set(true);
    const all = new ReplyExpansion();
    all.allFiles.set(true);
    const plan = new ReplyExpansion();
    plan.plan.set(true);

    expect([new ReplyExpansion().fileList(), list.hasChanges, all.hasChanges, plan.hasChanges]).toEqual([false, true, true, true]);
  });

  it("has changes once the person opens or folds the plan's card in the Plans view, and leaves that choice to the view until then", () => {
    const opened = new ReplyExpansion();
    opened.planChoice.set(true);
    const folded = new ReplyExpansion();
    folded.planChoice.set(false);

    expect([new ReplyExpansion().planChoice(), opened.hasChanges, folded.hasChanges]).toEqual([null, true, true]);
  });

  it("has changes also once a plan is folded, in its reply or in the Plans view, and is opened only by a plan that is open", () => {
    const states = Array.from({ length: 4 }, () => new ReplyExpansion());
    states[0]?.plan.set(true);
    states[1]?.plan.set(false);
    states[2]?.planChoice.set(true);
    states[3]?.planChoice.set(false);

    expect(states.map(t => [t.hasChanges, t.isOpened])).toEqual([[true, true], [true, false], [true, true], [true, false]]);
  });
});
