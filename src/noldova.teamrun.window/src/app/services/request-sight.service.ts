/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Injectable, type OnDestroy, type Signal, signal, type WritableSignal } from "@angular/core";
import "@noldova/context.core";

import { Resources } from "../../resources";

@Injectable()
export class RequestSightService implements OnDestroy {
  private readonly hands: Map<Element, string> = new Map();
  private readonly visibleHands: WritableSignal<ReadonlySet<Element>> = signal<ReadonlySet<Element>>(new Set<Element>());
  private readonly floating: WritableSignal<readonly string[]> = signal<readonly string[]>([], {
    equal: (a, b) => a.length === b.length && a.every((id, i) => id === b[i])
  });
  private handObserver: IntersectionObserver | null = null;
  private handRoot: Element | null = null;
  private covered: number = 0;
  private readonly requests: Map<Element, string> = new Map<Element, string>();
  private readonly seen: Set<Element> = new Set<Element>();
  private readonly inViewSignal: WritableSignal<ReadonlySet<string>> = signal<ReadonlySet<string>>(new Set<string>());
  private readonly looksSignal: WritableSignal<number> = signal(0);
  private observer: IntersectionObserver | null = null;
  private root: Element | null = null;

  public readonly inView: Signal<ReadonlySet<string>> = this.inViewSignal.asReadonly();
  public readonly looks: Signal<number> = this.looksSignal.asReadonly();

  public ngOnDestroy(): void {
    this.handObserver?.disconnect();
    this.observer?.disconnect();
  }

  public hasHand(messageId: string): boolean {
    return [...this.visibleHands()].some(t => this.hands.get(t) === messageId);
  }

  public rowHasHand(messageId: string | null): boolean {
    return !Object.isNull(messageId) && this.floating().includes(messageId) && !this.hasHand(messageId);
  }

  public aboveCard(viewport: Element, card: Element | null, messages: readonly string[]): void {
    this.floating.set(Object.isNull(card) ? [] : messages);
    const covered = Object.isNull(card) ? 0 : Math.max(0, Math.round(viewport.getBoundingClientRect().bottom - card.getBoundingClientRect().top));
    this.handsIn(viewport, covered);
  }

  public watchHand(element: Element, messageId: string): () => void {
    this.hands.set(element, messageId);
    this.handsIn(this.handRoot, this.covered).observe(element);
    return () => {
      this.handObserver?.unobserve(element);
      this.hands.delete(element);
      const seen = new Set(this.visibleHands());
      if (seen.delete(element))
        this.visibleHands.set(seen);
    };
  }

  public watch(element: Element, approvalId: string): () => void {
    this.requests.set(element, approvalId);
    this.observerFor(element.closest(Resources.listViewportSelector))?.observe(element);
    return () => {
      this.observer?.unobserve(element);
      this.requests.delete(element);
      if (this.seen.delete(element))
        this.look(this.root);
    };
  }

  public look(viewport: Element | null): void {
    const observer = this.observerFor(viewport);
    const rows = viewport?.querySelector(Resources.listRowsSelector);
    if (Object.isNull(observer) || Object.isNullOrUndefined(rows))
      return;
    observer.unobserve(rows);
    observer.observe(rows);
  }

  private handsIn(root: Element | null, covered: number): IntersectionObserver {
    if (!Object.isNull(this.handObserver) && this.handRoot === root && this.covered === covered)
      return this.handObserver;
    this.handObserver?.takeRecords();
    this.handObserver?.disconnect();
    this.handRoot = root;
    this.covered = covered;
    this.handObserver = new IntersectionObserver(entries => {
      const seen = new Set(this.visibleHands());
      for (const entry of entries)
        if (entry.intersectionRatio >= 0.5 && this.hands.has(entry.target))
          seen.add(entry.target);
        else
          seen.delete(entry.target);
      this.visibleHands.set(seen);
    }, { root, rootMargin: `0px 0px -${covered}px`, threshold: 0.5 });
    for (const hand of this.hands.keys())
      this.handObserver.observe(hand);
    return this.handObserver;
  }

  private observerFor(root: Element | null): IntersectionObserver | null {
    if (Object.isNull(root) || root === this.root)
      return this.observer;
    this.observer?.disconnect();
    this.root = root;
    this.observer = new IntersectionObserver(entries => this.take(entries, root), { root, rootMargin: Resources.requestSightMargin });
    for (const element of this.requests.keys())
      this.observer.observe(element);
    return this.observer;
  }

  private take(entries: readonly IntersectionObserverEntry[], root: Element): void {
    if (root.clientHeight === 0)
      return;
    for (const entry of entries)
      if (entry.isIntersecting && this.requests.has(entry.target))
        this.seen.add(entry.target);
      else
        this.seen.delete(entry.target);
    this.inViewSignal.set(new Set([...this.seen].map(t => this.requests.get(t)).filter(t => Object.isString(t))));
    if (entries.some(t => !this.requests.has(t.target)))
      this.looksSignal.update(t => t + 1);
  }
}
