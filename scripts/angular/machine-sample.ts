/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { cpus, freemem } from "node:os";

import { CpuTimes } from "./cpu-times.ts";
import type { IProcessBrowser } from "./interfaces/i-process-browser.ts";
import type { IProcessSession } from "./interfaces/i-process-session.ts";
import { MachineReading } from "./machine-reading.ts";

export class MachineSample {
  private browser: IProcessBrowser | null = null;
  private session: Promise<IProcessSession> | null = null;
  private previous: CpuTimes = MachineSample.times();
  private counting: boolean = false;
  private browsers: number | null = null;

  public observe(browser: IProcessBrowser | null): void {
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

  public read(): MachineReading {
    const next = MachineSample.times();
    const total = next.total - this.previous.total;
    const cpuPercent = total > 0 ? Math.round(100 * (next.busy - this.previous.busy) / total) : null;
    this.previous = next;
    const browsers = this.browsers;
    this.browsers = null;
    if (!this.counting && !Object.isNull(this.browser))
      void this.countAsync(this.browser);
    return new MachineReading(Math.round(freemem() / 1_048_576), cpuPercent, browsers);
  }

  private async countAsync(browser: IProcessBrowser): Promise<void> {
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

  private static times(): CpuTimes {
    let busy = 0;
    let idle = 0;
    for (const { times } of cpus()) {
      busy += times.user + times.nice + times.sys + times.irq;
      idle += times.idle;
    }
    return new CpuTimes(busy, busy + idle);
  }
}
