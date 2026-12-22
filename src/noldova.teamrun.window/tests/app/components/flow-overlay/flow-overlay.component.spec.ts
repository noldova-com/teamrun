/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";

import { OrganizationFlowStage } from "../../../../src/app/enums/organization-flow-stage";
import { OrganizationFlow } from "../../../../src/app/models/organization-flow";
import { Resources } from "../../../../src/resources";
import { ConcealedTab } from "../../../fixtures/concealed-tab.fixture";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import { FlowLine } from "../../../fixtures/flow-line.fixture";
import { FlowOverlayHost } from "../../../fixtures/flow-overlay-host.fixture";
import { PaintedPixels } from "../../../fixtures/painted-pixels.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("FlowOverlayComponent", () => {
  let fixture: ComponentFixture<FlowOverlayHost>;
  let overlay: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(FlowOverlayHost);
    fixture.autoDetectChanges();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-flow-overlay")).not.toBeNull());
    overlay = PartReads.one(PartReads.elementOf(fixture.nativeElement), "nol-teamrun-flow-overlay");
  });

  it("covers its container without taking the pointer, hidden from the reader, and draws nothing without flows", () => {
    const canvas = PartReads.one(PartReads.elementOf(fixture.nativeElement), ".canvas").getBoundingClientRect();
    const box = overlay.getBoundingClientRect();

    expect([box.left, box.top, box.width, box.height, getComputedStyle(overlay).pointerEvents, overlay.getAttribute("aria-hidden"),
      overlay.querySelectorAll("path, .pulse, .glow").length]).toEqual([canvas.left, canvas.top, 300, 200, "none", "true", 0]);
  });

  it("marches a written message along the route between its nodes, in the receiver's color when the sender has none", async () => {
    fixture.componentInstance.colors.set(new Map([["leader", "rgb(1, 2, 3)"]]));
    fixture.componentInstance.flows.set([new OrganizationFlow("f1", "you", "leader", OrganizationFlowStage.Writing)]);
    await Wait.until(() => expect(overlay.querySelector(".writing")).not.toBeNull());
    const line = PartReads.one(overlay, ".writing");

    expect([FlowLine.textOf(line), FlowLine.colorOf(line), getComputedStyle(PartReads.one(line, ".dots")).animationDuration,
      overlay.querySelectorAll("path, .pulse, .glow").length]).toEqual(["101 10, 101 30", "rgb(1, 2, 3)", `${Resources.organizationFlowWritingDuration / 1000}s`, 0]);
  });

  it("moves a written message's dots by one gap in steps of a 20th of a second, with nothing to draw between two steps", async () => {
    fixture.componentInstance.flows.set([new OrganizationFlow("f1", "you", "leader", OrganizationFlowStage.Writing)]);
    await Wait.until(() => expect(overlay.querySelector(".dots")).not.toBeNull());
    const dots = PartReads.one(overlay, ".dots");
    const motion = Required.of(dots.getAnimations().at(0));
    motion.pause();
    const placeAt = (time: number): number => {
      motion.currentTime = time;
      return new DOMMatrixReadOnly(getComputedStyle(dots).transform).m41;
    };
    const steps = Array.from({ length: 24 }, (_, t) => t);

    expect(steps.map(t => [placeAt(t * 50 + 1), placeAt(t * 50 + 25), placeAt(t * 50 + 49)].map(u => Math.round(u * 1000) / 1000)))
      .toEqual(steps.map(t => Array.from({ length: 3 }, () => Math.round(t * 8 / 24 * 1000) / 1000)));
    expect(motion.effect?.getComputedTiming().iterations).toBe(Infinity);
  });

  it("stops a written message's dots while their tab is hidden, though its view isn't rendered again, and moves them once it shows", async () => {
    fixture.componentInstance.flows.set([new OrganizationFlow("f1", "you", "leader", OrganizationFlowStage.Writing)]);
    await Wait.until(() => expect(overlay.querySelector(".dots")).not.toBeNull());

    expect(ConcealedTab.motionsOf(fixture, () => PartReads.one(overlay, ".dots"))).toEqual([1, 0, 1]);
  });

  it("paints a written message's dots in the system's highlight color with forced colors", async () => {
    await EmulatedMediaFixture.emulateAsync("forced-colors", "active");
    onTestFinished(() => EmulatedMediaFixture.resetAsync().then(() => undefined));
    const canvas = PartReads.one(PartReads.elementOf(fixture.nativeElement), ".canvas");
    const probe = canvas.appendChild(document.createElement("span"));
    probe.style.color = "Highlight";
    const highlight = getComputedStyle(probe).color;
    probe.remove();
    const without = await PaintedPixels.countAsync(canvas, highlight);

    fixture.componentInstance.flows.set([new OrganizationFlow("f1", "you", "leader", OrganizationFlowStage.Writing)]);
    await Wait.until(() => expect(overlay.querySelector(".dots")).not.toBeNull());
    PartReads.one(overlay, ".dots").getAnimations().forEach(t => t.pause());

    expect([matchMedia("(forced-colors: active)").matches, without]).toEqual([true, 0]);
    expect(await PaintedPixels.countAsync(canvas, highlight)).toBeGreaterThanOrEqual(2);
  });

  it("sends a pulse in the receiver's color, with no sender's color, along a sent message's route and says it arrived when the pulse ends", async () => {
    fixture.componentInstance.colors.set(new Map([["leader", "rgb(1, 2, 3)"]]));
    fixture.componentInstance.flows.set([new OrganizationFlow("f1", "you", "leader", OrganizationFlowStage.Sent)]);
    await Wait.until(() => expect(overlay.querySelector(".pulse")).not.toBeNull());
    const pulse = PartReads.one(overlay, ".pulse");

    pulse.dispatchEvent(new AnimationEvent("animationend"));

    expect([PartReads.one(overlay, "path.route").classList.contains("sent"), pulse.style.offsetPath, getComputedStyle(pulse).backgroundColor,
      getComputedStyle(pulse).animationDuration, fixture.componentInstance.arrived])
      .toEqual([true, 'path("M 101 10 L 101 30")', "rgb(1, 2, 3)", `${Resources.organizationFlowPulseDuration / 1000}s`, ["f1"]]);
  });

  it("lights the receiving node over its box in its color once a message arrives, and says it finished when the light ends", async () => {
    fixture.componentInstance.colors.set(new Map([["leader", "rgb(1, 2, 3)"]]));
    fixture.componentInstance.flows.set([new OrganizationFlow("f1", "you", "leader", OrganizationFlowStage.Arrived)]);
    await Wait.until(() => expect(overlay.querySelector(".glow")).not.toBeNull());
    const glow = PartReads.one(overlay, ".glow");
    const canvas = PartReads.one(PartReads.elementOf(fixture.nativeElement), ".canvas").getBoundingClientRect();
    const box = glow.getBoundingClientRect();

    glow.dispatchEvent(new AnimationEvent("animationend"));

    expect([box.left - canvas.left, box.top - canvas.top, box.width, box.height, getComputedStyle(glow).getPropertyValue("--nol-teamrun-flow-color"),
      getComputedStyle(glow).animationDuration, overlay.querySelector("path"), fixture.componentInstance.finished])
      .toEqual([60, 30, 100, 40, "rgb(1, 2, 3)", `${Resources.organizationFlowGlowDuration / 1000}s`, null, ["f1"]]);
  });

  it("fades an abandoned message's route and says it finished when the fade ends", async () => {
    fixture.componentInstance.flows.set([new OrganizationFlow("f1", "you", "leader", OrganizationFlowStage.Abandoned)]);
    await Wait.until(() => expect(overlay.querySelector("path.abandoned")).not.toBeNull());
    const route = PartReads.one(overlay, "path.abandoned");

    route.dispatchEvent(new AnimationEvent("animationend"));

    expect([getComputedStyle(route).animationDuration, fixture.componentInstance.finished])
      .toEqual([`${Resources.organizationFlowFadeDuration / 1000}s`, ["f1"]]);
  });

  it("draws no route to a node it can't find", async () => {
    fixture.componentInstance.flows.set([new OrganizationFlow("f1", "you", "missing", OrganizationFlowStage.Writing),
      new OrganizationFlow("f2", "you", "leader", OrganizationFlowStage.Writing)]);
    await Wait.until(() => expect(FlowLine.all(overlay).length).toBe(1));

    expect(overlay.querySelectorAll(".pulse, .glow").length).toBe(0);
  });

  it("colors a route in the sender's color first, also when the receiver has one, and in the accent when neither has one", async () => {
    const line = (): HTMLElement => PartReads.one(overlay, ".writing");
    const own = (): string => line().style.getPropertyValue("--nol-teamrun-flow-color");
    fixture.componentInstance.colors.set(new Map([["you", "rgb(4, 5, 6)"], ["leader", "rgb(1, 2, 3)"]]));
    fixture.componentInstance.flows.set([new OrganizationFlow("f1", "you", "leader", OrganizationFlowStage.Writing)]);
    await Wait.until(() => expect(overlay.querySelector(".writing")).not.toBeNull());
    const both = FlowLine.colorOf(line());

    fixture.componentInstance.colors.set(new Map([["you", "rgb(4, 5, 6)"]]));
    await Wait.until(() => expect(own()).toBe("rgb(4, 5, 6)"));
    const sender = FlowLine.colorOf(line());

    fixture.componentInstance.colors.set(new Map([["other", "rgb(7, 8, 9)"]]));
    await Wait.until(() => expect(own()).toBe(""));

    expect([both, sender, own()]).toEqual(["rgb(4, 5, 6)", "rgb(4, 5, 6)", ""]);
    expect(["rgb(4, 5, 6)", "rgb(7, 8, 9)"]).not.toContain(FlowLine.colorOf(line()));
  });

  it("redraws a route along its nodes' new places when its container is resized", async () => {
    fixture.componentInstance.flows.set([new OrganizationFlow("f1", "you", "leader", OrganizationFlowStage.Writing)]);
    await Wait.until(() => expect(overlay.querySelector(".writing")).not.toBeNull());
    const before = FlowLine.textOf(PartReads.one(overlay, ".writing"));

    PartReads.one(PartReads.elementOf(fixture.nativeElement), ".canvas").style.width = "400px";
    await Wait.until(() => expect(FlowLine.textOf(PartReads.one(overlay, ".writing"))).toBe("201 10, 201 30"));

    expect([before, overlay.getBoundingClientRect().width]).toEqual(["101 10, 101 30", 400]);
  });
});
