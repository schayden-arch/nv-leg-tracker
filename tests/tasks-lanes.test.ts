import { describe, expect, it } from "vitest";
import { dropTask, patchTask, reminderButtonLabel, taskLane } from "../lib/task-model";

describe("task lanes", () => {
  const today = "2027-02-05";

  it("keeps an undated task in the No date lane, including a finished one", () => {
    expect(taskLane({ due: null, status: "To Do" }, today)).toBe("none");
    expect(taskLane({ due: null, status: "Done" }, today)).toBe("none");
    expect(taskLane({ due: "2027-02-04", status: "To Do" }, today)).toBe("overdue");
    expect(taskLane({ due: "2027-02-05", status: "In Progress" }, today)).toBe("today");
    expect(taskLane({ due: "2027-02-06", status: "To Do" }, today)).toBe("upcoming");
    expect(taskLane({ due: "2027-02-04", status: "Done" }, today)).toBe("hidden");
  });

  it("patches and drops a task by id", () => {
    const tasks = [{ id: "a", title: "Call" }, { id: "b", title: "Write" }];
    expect(patchTask(tasks, "a", { title: "Call again" })).toEqual([{ id: "a", title: "Call again" }, { id: "b", title: "Write" }]);
    expect(dropTask(tasks, "b")).toEqual([{ id: "a", title: "Call" }]);
  });

  it("names the reminder button from the browser and the key", () => {
    expect(reminderButtonLabel({ hasNotification: false, permission: "missing", hasKey: true })).toBe("Blocked by browser");
    expect(reminderButtonLabel({ hasNotification: true, permission: "denied", hasKey: true })).toBe("Blocked by browser");
    expect(reminderButtonLabel({ hasNotification: true, permission: "default", hasKey: false })).toBe("Push not configured");
    expect(reminderButtonLabel({ hasNotification: true, permission: "granted", hasKey: true })).toBe("On");
    expect(reminderButtonLabel({ hasNotification: true, permission: "default", hasKey: true })).toBe("Enable reminders");
  });
});
