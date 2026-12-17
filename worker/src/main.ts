import * as dotenv from "dotenv";
dotenv.config();

import { runMeetScheduler } from "./tasks/meetScheduler";
import { runMeetReminderJob } from "./tasks/meetReminder";

const SCHEDULER_INTERVAL_SECONDS =
  Number(process.env.SCHEDULER_INTERVAL_SECONDS) * 1000 || 10000;
const RESPONSE_REMINDER_INTERVAL_MS =
  (Number(process.env.RESPONSE_REMINDER_INTERVAL_SECONDS) || 24 * 60 * 60) *
  1000;
const MAX_CONSECUTIVE_SKIPS = 3;
let isRunning = false;
let consecutiveSkips = 0;
let lastResponseReminderRunAt = 0;
let activeJob = "";
let startedAt = 0;

export async function tick() {
  if (isRunning) {
    consecutiveSkips += 1;
    const message = `Scheduler still running ${activeJob} after ${Math.round((Date.now() - startedAt) / 1000)}s; skipping tick ${consecutiveSkips}/${MAX_CONSECUTIVE_SKIPS}`;
    console.warn(message);
    if (consecutiveSkips >= MAX_CONSECUTIVE_SKIPS) {
      throw new Error(message);
    }
    return;
  }
  isRunning = true;
  startedAt = Date.now();
  try {
    consecutiveSkips = 0;
    activeJob = "meet scheduler";
    await runMeetScheduler();
    if (
      Date.now() - lastResponseReminderRunAt >=
      RESPONSE_REMINDER_INTERVAL_MS
    ) {
      activeJob = "meet reminders";
      await runMeetReminderJob();
      lastResponseReminderRunAt = Date.now();
    }
  } catch (err) {
    console.error(`${activeJob} failed:`, err);
    throw err;
  } finally {
    isRunning = false;
    activeJob = "";
  }
}

if (require.main === module) {
  setInterval(() => {
    void tick();
  }, SCHEDULER_INTERVAL_SECONDS);

  // kick off immediately
  void tick();
}
