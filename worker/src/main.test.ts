import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./tasks/meetScheduler", () => ({
  runMeetScheduler: vi.fn(),
}));
vi.mock("./tasks/meetReminder", () => ({
  runMeetReminderJob: vi.fn(),
}));

describe("worker tick", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logs a database failure and allows the next tick to run", async () => {
    const error = new Error("connect ECONNREFUSED");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { runMeetScheduler } = await import("./tasks/meetScheduler");
    const { runMeetReminderJob } = await import("./tasks/meetReminder");
    const scheduler = vi.mocked(runMeetScheduler);
    scheduler.mockRejectedValueOnce(error).mockResolvedValue(undefined);
    vi.mocked(runMeetReminderJob).mockResolvedValue(0);
    const { tick } = await import("./main");

    await expect(tick()).rejects.toThrow("connect ECONNREFUSED");
    expect(log).toHaveBeenCalledWith("meet scheduler failed:", error);

    await expect(tick()).resolves.toBeUndefined();
    expect(scheduler).toHaveBeenCalledTimes(2);
  });

  it("identifies the job holding up consecutive ticks", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { runMeetScheduler } = await import("./tasks/meetScheduler");
    vi.mocked(runMeetScheduler).mockImplementation(
      () => new Promise<void>(() => {}),
    );
    const { tick } = await import("./main");

    void tick();
    await tick();
    await tick();

    await expect(tick()).rejects.toThrow(
      /Scheduler still running meet scheduler after \d+s; skipping tick 3\/3/,
    );
  });
});
