// src/routes/adminRoutes.jsx
import { Route } from "react-router-dom";
import DeveloperAttendancePreview from "../practice/DeveloperAttendancePreview";
import PlannrShifts from "../practice/PlannrShifts";
import PlannrPeoples from "../practice/PlannrPeople";
import WorkspaceHome from "../practice/WorkspaceHome";
import TimesheetsHome from "../practice/TimesheetsHome";
import PlannrOrganization from "../practice/PlannrOrganization";
import MyProfile from "../practice/MyProfile";
import Team from "../practice/Team";
import StaffSchedule from "../practice/StaffSchedule";
import MyTimesheets from "../practice/MyTimesheets";
import BudgetPerformance from "../practice/BudgetPerformance";
import AccessManagement from "../practice/AccessManagement";
import AdminLayout from "../practice/AdminLayout";
export const adminRoutes = (
  <>

    <Route element={<AdminLayout />}>
      <Route path="admin2" element={<WorkspaceHome />} />
      <Route path="admin2/my-schedule" element={<StaffSchedule personalOnly />} />
      <Route path="admin2/my-hours" element={<MyTimesheets personalOnly />} />
      <Route path="admin2/dashboard" element={<WorkspaceHome />} />
      <Route path="admin2/shifts" element={<PlannrShifts />} />
      <Route path="admin2/people" element={<PlannrPeoples />} />
      <Route path="admin2/timesheets" element={<TimesheetsHome />} />
      <Route path="admin2/team" element={<Team />} />
      <Route path="admin2/profile" element={<MyProfile />} />
      <Route path="admin2/organizations" element={<PlannrOrganization />} />
      <Route path="admin2/budget-performance" element={<BudgetPerformance />} />
      <Route path="admin2/access-management" element={<AccessManagement />} />
      <Route path="admin2/attendance" element={<DeveloperAttendancePreview />} />
    </Route>
  </>
);
