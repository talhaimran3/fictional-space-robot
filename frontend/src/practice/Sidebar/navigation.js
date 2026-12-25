import {
  Building2,
  CalendarDays,
  Clock3,
  Fingerprint,
  LayoutDashboard,
  Users,
  UserRound,
} from "lucide-react";

export const MANAGEMENT_ITEMS = [
  { label: "Dashboard", icon: LayoutDashboard, path: "/admin2" },
  { label: "Shifts", icon: CalendarDays, path: "/admin2/shifts" },
  { label: "Timesheets", icon: Clock3, path: "/admin2/timesheets" },
  { label: "People", icon: Users, path: "/admin2/people" },
  { label: "Team", icon: UserRound, path: "/admin2/team" },
  { label: "Organizations", icon: Building2, path: "/admin2/organizations" },
];

export const STAFF_ITEMS = [
  { label: "My Schedule", icon: CalendarDays, path: "/admin2/my-schedule" },
  { label: "My Timesheets", icon: Clock3, path: "/admin2/my-hours" },
  { label: "Team", icon: UserRound, path: "/admin2/team" },
];

export const DEVELOPER_ITEMS = [
  { label: "Attendance", icon: Fingerprint, path: "/admin2/attendance" },
];
