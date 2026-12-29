/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { ReferenceState } from "@noldova/git.hosting.protocol";
import { MethodName, TeammateIssueGiveParams } from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { page } from "vitest/browser";

import { IssueRowComponent } from "../../../../src/app/components/issue-row/issue-row.component";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { TeammateOpenIssues } from "../../../../src/app/services/teammate-open-issues";
import { Resources } from "../../../../src/resources";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { PointedRow } from "../../../fixtures/pointed-row.fixture";
import { PullRequestSamples } from "../../../fixtures/pull-request-samples.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { UnhandledRejections } from "../../../fixtures/unhandled-rejections.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("IssueRowComponent", () => {
  const title = "Keep a note's photos when its trail is renamed while the photos are still being read from the disk";
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<IssueRowComponent>;

  const element = (): HTMLElement => PartReads.elementOf(fixture.nativeElement);

  beforeEach(() => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    context = SampleData.createContext();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    fixture = TestBed.createComponent(IssueRowComponent);
    fixture.componentRef.setInput("item", PullRequestSamples.issue("trail-notes", 214, ReferenceState.Open, title));
    element().style.width = "200px";
    fixture.autoDetectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    TeammateOpenIssues.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows an issue's title, repository and number, the whole title in a tooltip once it is cut, and opens its page", async () => {
    await fixture.whenStable();
    const button = PartReads.one(element(), ".title");
    expect([PartReads.text(element(), ".title"), PartReads.text(element(), ".repository"), PartReads.text(element(), ".number")])
      .toEqual([title, "trail-notes", "#214"]);
    expect(button.getBoundingClientRect().height).toBe(36);

    await page.elementLocator(button).hover();
    await Wait.until(() => expect(document.querySelector("[role=tooltip]")?.textContent.trim()).toBe(title));
    button.click();
    expect(context.links).toEqual(["https://github.com/noldova-com/trail-notes/issues/214"]);
  });

  it("moves, hides and covers nothing in a row under the pointer", async () => {
    fixture.componentRef.setInput("teammateId", "t1");
    fixture.componentRef.setInput("teammateName", "Builder");
    await fixture.whenStable();
    PartReads.one(element(), ".actions");

    expect(await PointedRow.changesAsync(element())).toEqual([]);
  });

  it("offers to take the issue from the teammate it stands beside, on the pointer and the keyboard, and says why it couldn't when that is a failure to expect", async () => {
    expect(element().querySelector(".actions")).toBeNull();
    fixture.componentRef.setInput("teammateId", "t1");
    fixture.componentRef.setInput("teammateName", "Builder");
    await fixture.whenStable();
    const more = PartReads.one(element(), ".actions");
    expect([more.getAttribute("aria-label"), getComputedStyle(more).opacity]).toEqual([`More: ${title}`, "0"]);
    await page.elementLocator(element()).hover();
    expect(getComputedStyle(more).opacity).toBe("1");
    const taken: (string | null)[] = [];
    context.answer(MethodName.TeammateIssueGive, t => {
      const { issue, teammateId, seenTeammateId } = TeammateIssueGiveParams.fromJson(t);
      taken.push(issue, teammateId, seenTeammateId ?? null);
      return Promise.reject(PullRequestSamples.failure("The connection is closed."));
    });

    more.click();
    const item = await Wait.until(() => PartReads.one(document, "[role=menuitem]"));
    expect(item.textContent.trim()).toBe("Remove from Builder");
    item.click();

    await Wait.until(() => expect(PartReads.text(element(), "[role=alert]")).toBe("The connection is closed."));
    expect(taken).toEqual(["https://github.com/noldova-com/trail-notes/issues/214", null, "t1"]);
    const failures = UnhandledRejections.catch();
    onTestFinished(() => failures.stop());
    const fault = new RangeError("Not a read failure.");
    context.answer(MethodName.TeammateIssueGive, () => Promise.reject(fault));
    more.click();
    (await Wait.until(() => PartReads.one(document, "[role=menuitem]"))).click();
    await Wait.until(() => expect(failures.reasons).toEqual([fault]));
    expect(element().querySelector("[role=alert]")).toBeNull();
  });

  it("says in a notification that it couldn't take the issue when the row is gone by then", async () => {
    fixture.componentRef.setInput("teammateId", "t1");
    await fixture.whenStable();
    const answer = new DeferredResponse();
    context.answer(MethodName.TeammateIssueGive, () => answer.promise);
    PartReads.one(element(), ".actions").click();
    (await Wait.until(() => PartReads.one(document, "[role=menuitem]"))).click();
    await Wait.until(() => expect(context.requestCount(Resources.formatQualifiedName(MethodName.TeammateIssueGive))).toBe(1));

    fixture.destroy();
    answer.reject(PullRequestSamples.failure("The connection is closed."));

    await Wait.until(() => expect(context.shownNotices(Resources.chatActionFailedNotice).map(t => [t.title, t.text]))
      .toEqual([["Couldn't remove the issue", "The connection is closed."]]));
  });
});
