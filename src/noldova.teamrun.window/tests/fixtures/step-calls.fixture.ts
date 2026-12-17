/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ComponentFixture } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { ToolCall, ToolCallComponent, ToolCallInput, ToolCallKind, ToolCallStatus, ToolCallViews } from "@noldova/ui.components.angular";

import { ActivityRow } from "../../src/app/models/activity-row";
import { StepInputs } from "./step-inputs.fixture";

export class StepCalls {
  public static shownIn<T>(fixture: ComponentFixture<T>): readonly ToolCall[] {
    return StepCalls.inputsIn(fixture).map(t => t.call);
  }

  public static inputsIn<T>(fixture: ComponentFixture<T>): readonly StepInputs[] {
    return fixture.debugElement.queryAll(By.directive(ToolCallComponent)).map(t => new StepInputs(t.injector.get(ToolCallComponent)));
  }

  public static row(key: string, status: ToolCallStatus = ToolCallStatus.Succeeded): ActivityRow {
    return new ActivityRow(key, new ToolCall(key, `Step ${key}`, ToolCallKind.RunCommand, status), "");
  }

  public static listing(minute: number = 1, code: string = "ls", nested: string = "Read: a.ts"): ToolCall {
    return new ToolCall("1", "List", ToolCallKind.RunCommand, ToolCallStatus.Succeeded, {
      startedAt: new Date(2026, 11, 15, 12, 0), endedAt: new Date(2026, 11, 15, 12, minute), input: ToolCallInput.fromCode(code), output: "a.ts",
      children: [new ToolCall("2", nested, ToolCallKind.Read, ToolCallStatus.Succeeded)]
    });
  }

  public static openedViews(isOpen: boolean): ToolCallViews {
    return ToolCallViews.empty.withExpanded(StepCalls.listing(), isOpen).withAllLines(StepCalls.listing());
  }
}
