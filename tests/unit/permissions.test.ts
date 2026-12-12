import { describe, expect, it } from "vitest";
import {
  canAccessAdminPortal,
  canAccessOrganizerPortal,
  canManageEvent,
  type AuthContext,
} from "@/lib/auth/permissions";

const participantCtx: AuthContext = {
  userId: "u-part",
  email: "student@college.edu",
  profile: null,
  memberships: [
    { id: "m1", role_key: "participant", institution_id: null, department_id: null, status: "active" },
  ],
  eventStaff: [],
};

const coordinatorCtx: AuthContext = {
  userId: "u-coord",
  email: "coord@college.edu",
  profile: null,
  memberships: [
    { id: "m2", role_key: "participant", institution_id: null, department_id: null, status: "active" },
  ],
  eventStaff: [{ event_id: "evt-1", role_key: "event_coordinator" }],
};

describe("Scoped RBAC Authorization", () => {
  it("denies participants access to organizer and admin portals", () => {
    expect(canAccessOrganizerPortal(participantCtx)).toBe(false);
    expect(canAccessAdminPortal(participantCtx)).toBe(false);
    expect(canManageEvent(participantCtx, "evt-1", "inst-1")).toBe(false);
  });

  it("scopes event coordinators strictly to assigned events", () => {
    expect(canAccessOrganizerPortal(coordinatorCtx)).toBe(true);
    expect(canAccessAdminPortal(coordinatorCtx)).toBe(false);
    expect(canManageEvent(coordinatorCtx, "evt-1", "inst-1")).toBe(true);
    expect(canManageEvent(coordinatorCtx, "evt-2", "inst-1")).toBe(false);
  });
});