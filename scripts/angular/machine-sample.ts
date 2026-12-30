/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { cpus, freemem } from "node:os";

interface ISession {
  send(method: "SystemInfo.getProcessInfo"): Promise<{ processInfo: readonly unknown[] }>;
  detach(): Promise<void>;
}

interface IBrowser {
  newBrowserCDPSession(): Promise<ISession>;
}

export class MachineSample {
  private browser: IBrowser | null = null;
  private session: Promise<ISession> | null = null;
  private previous = MachineSample.times();
  private counting: boolean = false;
  private browsers: number | null = null;

  public observe(browser: IBrowser | null): void {
    if (this.browser !== browser) {
      this.close();
      this.browser = browser;
    }
  }

  public close(): void {
    void this.session?.then(session => session.detach()).catch(() => undefined);
    this.session = null;
    this.browser = null;
    this.browsers = null;
  }

  public read(): { freeMiB: number; cpuPercent: number | null; browsers: number | null } {
    const next = MachineSample.times();
    const total = next.total - this.previous.total;
    const cpuPercent = total > 0 ? Math.round(100 * (next.busy - this.previous.busy) / total) : null;
    this.previous = next;
    const browsers = this.browsers;
    this.browsers = null;
    if (!this.counting && this.browser)
      void this.countAsync(this.browser);
    return { freeMiB: Math.round(freemem() / 1_048_576), cpuPercent, browsers };
  }

  private async countAsync(browser: IBrowser): Promise<void> {
    this.counting = true;
    try {
      this.session ??= browser.newBrowserCDPSession();
      const session = await this.session;
      const result = await session.send("SystemInfo.getProcessInfo");
      if (browser === this.browser)
        this.browsers = result.processInfo.length;
    } catch {
      if (browser === this.browser)
        this.close();
    } finally {
      this.counting = false;
    }
  }

  private static times(): { busy: number; total: number } {
    let busy = 0;
    let idle = 0;
    for (const { times } of cpus()) {
      busy += times.user + times.nice + times.sys + times.irq;
      idle += times.idle;
    }
    return { busy, total: busy + idle };
  }
}
