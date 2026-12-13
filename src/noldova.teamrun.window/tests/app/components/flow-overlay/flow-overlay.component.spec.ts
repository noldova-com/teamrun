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
import { FlowOverlayHost } from "../../../fixtures/flow-overlay-host.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("FlowOverlayComponent", () => {
  let fixture: ComponentFixture<FlowOverlayHost>;
  let overlay: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({});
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
    await Wait.until(() => expect(overlay.querySelector("path.route")).not.toBeNull());
    const route = PartReads.one(overlay, "path.route");

    expect([route.getAttribute("d"), route.classList.contains("writing"), getComputedStyle(route).stroke, getComputedStyle(route).animationDuration,
      overlay.querySelectorAll(".pulse, .glow").length]).toEqual(["M 101 10 L 101 30", true, "rgb(1, 2, 3)", `${Resources.organizationFlowWritingDuration / 1000}s`, 0]);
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
    await Wait.until(() => expect(overlay.querySelectorAll("path.route").length).toBe(1));

    expect(overlay.querySelectorAll(".pulse, .glow").length).toBe(0);
  });

  it("colors a route in the sender's color first, also when the receiver has one, and in the accent when neither has one", async () => {
    fixture.componentInstance.colors.set(new Map([["you", "rgb(4, 5, 6)"], ["leader", "rgb(1, 2, 3)"]]));
    fixture.componentInstance.flows.set([new OrganizationFlow("f1", "you", "leader", OrganizationFlowStage.Writing)]);
    await Wait.until(() => expect(overlay.querySelector("path.route")).not.toBeNull());
    const both = getComputedStyle(PartReads.one(overlay, "path.route")).stroke;

    fixture.componentInstance.colors.set(new Map([["you", "rgb(4, 5, 6)"]]));
    await Wait.until(() => expect(PartReads.one(overlay, "path.route").style.getPropertyValue("--nol-teamrun-flow-color")).toBe("rgb(4, 5, 6)"));
    const sender = getComputedStyle(PartReads.one(overlay, "path.route")).stroke;

    fixture.componentInstance.colors.set(new Map([["other", "rgb(7, 8, 9)"]]));
    await Wait.until(() => expect(PartReads.one(overlay, "path.route").style.getPropertyValue("--nol-teamrun-flow-color")).toBe(""));
    const route = PartReads.one(overlay, "path.route");

    expect([both, sender, route.style.getPropertyValue("--nol-teamrun-flow-color")]).toEqual(["rgb(4, 5, 6)", "rgb(4, 5, 6)", ""]);
    expect(["rgb(4, 5, 6)", "rgb(7, 8, 9)"]).not.toContain(getComputedStyle(route).stroke);
  });

  it("redraws a route along its nodes' new places when its container is resized", async () => {
    fixture.componentInstance.flows.set([new OrganizationFlow("f1", "you", "leader", OrganizationFlowStage.Writing)]);
    await Wait.until(() => expect(overlay.querySelector("path.route")).not.toBeNull());
    const before = PartReads.one(overlay, "path.route").getAttribute("d");

    PartReads.one(PartReads.elementOf(fixture.nativeElement), ".canvas").style.width = "400px";
    await Wait.until(() => expect(PartReads.one(overlay, "path.route").getAttribute("d")).toBe("M 201 10 L 201 30"));

    expect([before, overlay.getBoundingClientRect().width]).toEqual(["M 101 10 L 101 30", 400]);
  });
});
