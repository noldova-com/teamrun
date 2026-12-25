/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { AppAsk } from "../../../fixtures/app-ask.fixture";
import { AppRequestComponent } from "../../../../src/app/components/app-request/app-request.component";
import { AppRequest } from "../../../../src/app/models/app-request";

describe("AppRequestComponent", () => {
  const path = `C:\\${"Trails\\".repeat(30)}TrailNotes.exe`;
  const reason = "Read the notes of every trail and add up the distances. ".repeat(12).trim();
  const warning = "This app can reach files and other apps beyond its own windows.";
  let fixture: ComponentFixture<AppRequestComponent>;

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const all = (selector: string): readonly HTMLElement[] => [...root().querySelectorAll<HTMLElement>(selector)];
  const colorOf = (element: HTMLElement | undefined): string | undefined => element && getComputedStyle(element).color;
  const colorNamed = (name: string): string => {
    const probe = document.createElement("span");
    probe.style.color = `var(${name})`;
    root().append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  };

  beforeEach(async () => {
    fixture = TestBed.createComponent(AppRequestComponent);
    const details = AppAsk.details("ClickOnly", "Example Corp", reason).map(t => t.label === "identity" ? AppAsk.detail(t.label, path) : t);
    fixture.componentRef.setInput("request", AppRequest.of(AppAsk.approval([...details, AppAsk.detail("warning", warning)])));
    root().style.width = "400px";
    await fixture.whenStable();
  });

  afterEach(() => AppearanceFixture.reset());

  it("wraps a long path and a long reason beside their labels, inside its width", () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    const labels = all("dt");
    const values = all("dd");
    const edge = Math.max(...labels.map(t => t.getBoundingClientRect().right));
    const right = root().getBoundingClientRect().right;
    const line = values[0]?.clientHeight ?? Infinity;

    expect(labels.map(t => t.textContent)).toEqual(["App", "Program", "From", "What it can do", "Reason"]);
    expect(values.map(t => t.getBoundingClientRect()).every(t => t.left > edge && t.right <= right)).toBe(true);
    expect([1, 4].map(t => values[t]).every(t => !Object.isUndefined(t) && t.clientHeight > line * 2 && t.scrollWidth <= t.clientWidth)).toBe(true);
    expect(labels.every((t, index) => Math.abs(t.getBoundingClientRect().top - (values[index]?.getBoundingClientRect().top ?? 0)) < 1)).toBe(true);
  });

  it.each([ThemeMode.Light, ThemeMode.Dark])("draws the labels muted, the path in the code font and the warning strong below them, in the %s theme", mode => {
    AppearanceFixture.apply(FixtureTheme.theme, mode);
    const [, program] = all("dd");
    const [note] = all("p");
    const [glyph] = all(".material-symbols-rounded");

    expect([colorOf(all("dt")[0]), colorOf(note), colorOf(glyph)]).toEqual(["--nol-text-muted", "--nol-text-strong", "--nol-error"].map(t => colorNamed(t)));
    expect(all("dd").map(t => getComputedStyle(t).fontFamily === (program && getComputedStyle(program).fontFamily))).toEqual([false, true, false, false, false]);
    expect([note?.textContent.endsWith(warning), glyph?.getAttribute("aria-hidden")]).toEqual([true, "true"]);
    expect(note?.getBoundingClientRect().top).toBeGreaterThan(all("dl")[0]?.getBoundingClientRect().bottom ?? Infinity);
  });
});
