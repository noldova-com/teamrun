/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader, type JsonValue } from "@noldova/context.json";

import { ProfileException } from "./profile.exception.ts";
import { TraceEvent } from "./trace-event.ts";
import { TraceFrame } from "./trace-frame.ts";
import { TraceLayout } from "./trace-layout.ts";

export class LayoutTrace {
  private static readonly LAYOUT: string = "Layout";
  private static readonly FRAME_START: string = "BeginMainThreadFrame";
  private static readonly THREAD_NAME: string = "thread_name";
  private static readonly MAIN_THREAD: string = "CrRendererMain";
  private static readonly EVENTS: string = "traceEvents";
  private static readonly METADATA: string = "M";
  private static readonly COMPLETE: string = "X";
  private static readonly BEGIN: string = "B";
  private static readonly END: string = "E";
  private static readonly MICROSECONDS: number = 1000;

  public readonly layouts: readonly TraceLayout[];
  public readonly frames: readonly TraceFrame[];

  private constructor(layouts: readonly TraceLayout[], frames: readonly TraceFrame[]) {
    this.layouts = layouts;
    this.frames = frames;
  }

  public static parse(text: string): LayoutTrace {
    const traced = LayoutTrace.eventsOf(JsonReader.parseValue(text)).map(t => TraceEvent.read(t)).filter(t => !Object.isNull(t));
    const main = new Set(traced.filter(t => t.phase === LayoutTrace.METADATA && t.name === LayoutTrace.THREAD_NAME && t.threadName === LayoutTrace.MAIN_THREAD)
      .map(t => t.thread));
    const layouts = new Map<string, TraceLayout[]>();
    const starts = new Map<string, number[]>();
    const open = new Map<string, TraceEvent[]>();
    for (const event of traced.filter(t => main.has(t.thread)).toSorted((a, b) => a.start - b.start)) {
      if (event.name === LayoutTrace.FRAME_START)
        starts.set(event.thread, [...starts.get(event.thread) ?? [], event.start / LayoutTrace.MICROSECONDS]);
      else if (event.name === LayoutTrace.LAYOUT && event.phase === LayoutTrace.BEGIN)
        open.set(event.thread, [...open.get(event.thread) ?? [], event]);
      else if (event.name === LayoutTrace.LAYOUT && (event.phase === LayoutTrace.COMPLETE || event.phase === LayoutTrace.END)) {
        const begun = event.phase === LayoutTrace.END ? open.get(event.thread)?.pop() : event;
        if (!Object.isUndefined(begun))
          layouts.set(event.thread, [...layouts.get(event.thread) ?? [], LayoutTrace.layoutOf(begun, event)]);
      }
    }
    const busiest = [...layouts].toSorted((a, b) => b[1].length - a[1].length).at(0);
    if (Object.isUndefined(busiest))
      return new LayoutTrace([], []);
    const [thread, found] = busiest;
    const frames: TraceFrame[] = [];
    let previous: number | null = null;
    for (const start of starts.get(thread) ?? []) {
      if (!Object.isNull(previous))
        frames.push(LayoutTrace.frameOf(previous, start, found));
      previous = start;
    }
    return new LayoutTrace(found, frames);
  }

  private static eventsOf(value: JsonValue): readonly JsonValue[] {
    if (Array.isArray(value))
      return value;
    const reader = Object.isObject(value) ? JsonReader.fromValue(value) : null;
    const events = !Object.isNull(reader) && reader.hasField(LayoutTrace.EVENTS) ? reader.readValue(LayoutTrace.EVENTS) : null;
    if (!Array.isArray(events))
      throw new ProfileException("The file isn't a trace: it has no trace events.");
    return events;
  }

  private static layoutOf(begun: TraceEvent, ended: TraceEvent): TraceLayout {
    const duration = ended.phase === LayoutTrace.END ? ended.start - begun.start : ended.duration;
    return new TraceLayout(begun.start / LayoutTrace.MICROSECONDS, duration / LayoutTrace.MICROSECONDS, begun.cause);
  }

  private static frameOf(start: number, end: number, layouts: readonly TraceLayout[]): TraceFrame {
    return new TraceFrame(start, end - start, layouts.filter(t => t.start >= start && t.start < end));
  }
}
