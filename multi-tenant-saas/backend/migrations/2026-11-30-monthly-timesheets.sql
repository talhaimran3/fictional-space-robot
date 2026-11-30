-- Monthly timesheet support: historical monthly pay rates and unscheduled-day attendance.
-- Run once against the Neon PostgreSQL database before deploying this API.

CREATE TABLE IF NOT EXISTS monthly_employee_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month DATE NOT NULL CHECK (EXTRACT(DAY FROM month) = 1),
  hourly_rate NUMERIC(12, 2) NOT NULL CHECK (hourly_rate >= 0),
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (employee_id, month)
);

CREATE TABLE IF NOT EXISTS manual_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  clock_in_at TIMESTAMPTZ,
  clock_out_at TIMESTAMPTZ,
  break_minutes INTEGER NOT NULL DEFAULT 0 CHECK (break_minutes >= 0),
  worked_hours NUMERIC(8, 2),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'absent')),
  additional_notes TEXT,
  labor_cost NUMERIC(12, 2) CHECK (labor_cost IS NULL OR labor_cost >= 0),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (employee_id, attendance_date),
  CHECK (clock_out_at IS NULL OR clock_in_at IS NOT NULL),
  CHECK (clock_out_at IS NULL OR clock_out_at > clock_in_at)
);

CREATE INDEX IF NOT EXISTS manual_attendance_org_date_idx ON manual_attendance (organization_id, attendance_date);
CREATE INDEX IF NOT EXISTS monthly_employee_rates_org_month_idx ON monthly_employee_rates (organization_id, month);

-- Keep this migration safe to re-run if the original tables already exist.
ALTER TABLE manual_attendance
  ADD COLUMN IF NOT EXISTS labor_cost NUMERIC(12, 2)
  CHECK (labor_cost IS NULL OR labor_cost >= 0);
