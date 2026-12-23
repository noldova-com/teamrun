/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { RunChoice } from "../../../src/app/enums/run-choice";
import { MessageControlState } from "../../../src/app/models/message-control-state";

describe("MessageControlState", () => {
  it("has changes while a run is open, and once an activity choice, an expansion or a wrapped line is set", () => {
    expect(new MessageControlState().hasChanges).toBe(false);
    const folded = new MessageControlState();
    folded.activityChoice.set(false);
    expect(folded.hasChanges).toBe(true);
    const chosen = new MessageControlState();
    chosen.runs.set(new Map([[0, RunChoice.Opened]]));
    expect(chosen.hasChanges).toBe(true);
    chosen.runs.set(new Map());
    expect(chosen.hasChanges).toBe(false);
    const expanded = new MessageControlState();
    expanded.expansion.allFiles.set(true);
    expect(expanded.hasChanges).toBe(true);
    const wrapped = new MessageControlState();
    expect(wrapped.wrappingFor(2)).toBe(wrapped.wrappingFor(2));
    expect(wrapped.hasChanges).toBe(false);
    wrapped.wrappingFor(2).add(7);
    expect(wrapped.hasChanges).toBe(true);
  });

  it("opens steps while a run is open, by hand or by itself with failed steps shown open, and not once it is closed", () => {
    const states = [RunChoice.Opened, RunChoice.OpenedItself, RunChoice.Closed].map(t => {
      const state = new MessageControlState();
      state.chooseRun(0, t);
      return [state.opensSteps(true), state.opensSteps(false)];
    });

    expect([...states, [new MessageControlState().opensSteps(true)]]).toEqual([[true, true], [true, false], [false, false], [false]]);
  });

  it("opens no step once a step, its whole output or its list of steps was opened and its run closed again, though it keeps those choices", () => {
    const state = new MessageControlState();
    state.chooseRun(0, RunChoice.Opened);
    state.chooseStep(0, true);
    state.expansion.activityBodies.set(new Set([0]));
    state.expansion.activityChildren.set(new Map([[0, 40]]));
    const opened = state.opensSteps(true);
    state.chooseRun(0, RunChoice.Closed);
    const left = state.opensSteps(true);
    state.chooseStep(0, false);

    expect([opened, left, state.opensSteps(true), state.hasChanges]).toEqual([true, false, false, true]);
  });

  it("opens steps while the step a reply worked on, a sent line or a handover is open", () => {
    const states = Array.from({ length: 3 }, () => new MessageControlState());
    states[0]?.liveStep.set(4);
    states[1]?.sentChoices.set(new Map([[3, true]]));
    states[2]?.expansion.handovers.set(new Set([3]));
    const opened = states.map(t => t.opensSteps(true));
    states[0]?.liveStep.set(null);
    states[1]?.sentChoices.set(new Map([[3, false]]));
    states[2]?.expansion.handovers.set(new Set());

    expect([opened, states.map(t => t.opensSteps(true))]).toEqual([[true, true, true], [false, false, false]]);
  });

  it("has changes once a wake line, a sent line or a message from another chat is folded or opened by hand, or a compaction's summary is open", () => {
    const woken = new MessageControlState();
    woken.wakeChoice.set(true);
    const sent = new MessageControlState();
    sent.sentChoices.set(new Map([[3, true]]));
    const summary = new MessageControlState();
    summary.summaryOpen.set(true);
    const received = new MessageControlState();
    received.messageChoice.set(false);

    expect([woken.hasChanges, sent.hasChanges, summary.hasChanges, received.hasChanges]).toEqual([true, true, true, true]);
  });

  it("opens and closes each task of a wake on its own, and has changes while one is open", () => {
    const state = new MessageControlState();
    const read = (): readonly unknown[] => [[...state.wakeTasks()], state.hasChanges];
    const seen = [0, 2, 0, 2].map(t => {
      state.toggleWakeTask(t);
      return read();
    });

    expect(seen).toEqual([[[0], true], [[0, 2], true], [[2], true], [[], false]]);
  });

  it("is opened once its activity, a run, a sent line or all its files are open by hand, and not when they are folded", () => {
    const states = Array.from({ length: 9 }, () => new MessageControlState());
    states[1]?.activityChoice.set(true);
    states[2]?.runs.set(new Map([[0, RunChoice.Opened]]));
    states[3]?.sentChoices.set(new Map([[3, true]]));
    states[4]?.expansion.allFiles.set(true);
    states[5]?.activityChoice.set(false);
    states[6]?.sentChoices.set(new Map([[3, false]]));
    states[7]?.runs.set(new Map([[0, RunChoice.OpenedItself]]));
    states[8]?.runs.set(new Map([[0, RunChoice.Closed]]));

    expect(states.map(t => t.isOpened)).toEqual([false, true, true, true, true, false, false, false, false]);
    expect(states.map(t => t.hasChanges)).toEqual([false, true, true, true, true, true, true, true, true]);
    expect(Object.values(RunChoice)).toEqual(["Opened", "OpenedItself", "Closed"]);
  });

  it("keeps one question draft for each approval, which has changes once a question has a pick or typed text", () => {
    const picked = new MessageControlState();
    expect(picked.draftOf("q1")).toBeNull();
    const draft = picked.draftFor("q1");
    expect(picked.draftFor("q1")).toBe(draft);
    expect(picked.draftOf("q1")).toBe(draft);
    expect(picked.draftOf("q2")).toBeNull();
    draft.picks.set(new Map([["platform", []]]));
    draft.texts.set(new Map([["name", ""]]));
    expect(picked.hasChanges).toBe(false);
    draft.picks.set(new Map([["platform", ["Web"]]]));
    expect(picked.hasChanges).toBe(true);
    const typed = new MessageControlState();
    typed.draftFor("q1").texts.set(new Map([["name", "Atlas"]]));
    expect(typed.hasChanges).toBe(true);
  });

  it("drops one approval's draft and keeps the others, and drops nothing for an approval without one", () => {
    const state = new MessageControlState();
    state.draftFor("q1").picks.set(new Map([["platform", ["Web"]]]));
    const other = state.draftFor("q2");
    state.dropDraft("q3");
    expect([state.draftOf("q1")?.picks().get("platform"), state.draftOf("q2")]).toEqual([["Web"], other]);

    state.dropDraft("q1");
    expect([state.draftOf("q1"), state.draftOf("q2")]).toEqual([null, other]);
    expect(state.hasChanges).toBe(false);
  });

  it("keeps which requests show all their lines, and has changes while one does", () => {
    const state = new MessageControlState();
    const read = (): readonly boolean[] => [state.areDetailsShown("q1"), state.areDetailsShown("q2"), state.hasChanges];
    const seen = [read()];
    state.showDetails("q1", true);
    seen.push(read());
    state.showDetails("q2", true);
    state.showDetails("q1", false);
    seen.push(read());
    state.showDetails("q2", false);
    seen.push(read());

    expect(seen).toEqual([[false, false, false], [true, false, true], [false, true, true], [false, false, false]]);
  });
});
