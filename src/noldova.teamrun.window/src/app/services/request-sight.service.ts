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
  // The card inset would miss a hand at the edge of the list.
  private readonly handObserver: IntersectionObserver = new IntersectionObserver(entries => {
    const seen = new Set(this.visibleHands());
    for (const entry of entries)
      if (entry.intersectionRatio >= 0.5 && this.hands.has(entry.target))
        seen.add(entry.target);
      else
        seen.delete(entry.target);
    this.visibleHands.set(seen);
  }, { threshold: 0.5 });
  private readonly requests: Map<Element, string> = new Map<Element, string>();
  private readonly seen: Set<Element> = new Set<Element>();
  private readonly inViewSignal: WritableSignal<ReadonlySet<string>> = signal<ReadonlySet<string>>(new Set<string>());
  private readonly looksSignal: WritableSignal<number> = signal(0);
  private observer: IntersectionObserver | null = null;
  private root: Element | null = null;

  public readonly inView: Signal<ReadonlySet<string>> = this.inViewSignal.asReadonly();
  public readonly looks: Signal<number> = this.looksSignal.asReadonly();

  public ngOnDestroy(): void {
    this.handObserver.disconnect();
    this.observer?.disconnect();
  }

  public hasHand(messageId: string): boolean {
    return [...this.visibleHands()].some(t => this.hands.get(t) === messageId);
  }

  public watchHand(element: Element, messageId: string): () => void {
    this.hands.set(element, messageId);
    this.handObserver.observe(element);
    return () => {
      this.handObserver.unobserve(element);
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
