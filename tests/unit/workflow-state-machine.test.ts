import { describe, expect, it } from "vitest";
import { canTransitionEventStatus } from "@/lib/validation/event";

describe("Event Workflow State Machine", () => {
  it("allows valid lifecycle transitions", () => {
    expect(canTransitionEventStatus("draft", "published")).toBe(true);
    expect(canTransitionEventStatus("draft", "registration_open")).toBe(true);
    expect(canTransitionEventStatus("registration_open", "registration_closed")).toBe(true);
    expect(canTransitionEventStatus("ongoing", "completed")).toBe(true);
    expect(canTransitionEventStatus("completed", "archived")).toBe(true);
  });

  it("blocks invalid transitions", () => {
    expect(canTransitionEventStatus("completed", "draft")).toBe(false);
    expect(canTransitionEventStatus("completed", "registration_open")).toBe(false);
    expect(canTransitionEventStatus("archived", "published")).toBe(false);
    expect(canTransitionEventStatus("cancelled", "ongoing")).toBe(false);
  });
});