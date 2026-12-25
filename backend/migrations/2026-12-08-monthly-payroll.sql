-- Monthly employee payroll, adjustments, bonus selections and immutable approval snapshots.
-- Apply after 2026-12-07-global-payroll-config.sql and existing timesheet migrations.

CREATE TABLE IF NOT EXISTS monthly_payroll_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month DATE NOT NULL CHECK (EXTRACT(DAY FROM month) = 1),
  adjustment_type TEXT NOT NULL CHECK (adjustment_type IN ('addition', 'deduction', 'dock')),
  category TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  reason TEXT NOT NULL,
  notes TEXT,
  is_taxable BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS monthly_payroll_adjustments_lookup_idx
  ON monthly_payroll_adjustments (organization_id, employee_id, month);

CREATE TABLE IF NOT EXISTS monthly_payroll_bonus_selections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month DATE NOT NULL CHECK (EXTRACT(DAY FROM month) = 1),
  bonus_id UUID NOT NULL REFERENCES global_bonus_catalog(id) ON DELETE RESTRICT,
  bonus_name_snapshot TEXT NOT NULL,
  amount_snapshot NUMERIC(14,2) NOT NULL CHECK (amount_snapshot >= 0),
  is_taxable_snapshot BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (employee_id, month, bonus_id)
);
CREATE INDEX IF NOT EXISTS monthly_payroll_bonus_lookup_idx
  ON monthly_payroll_bonus_selections (organization_id, employee_id, month);

CREATE TABLE IF NOT EXISTS employee_monthly_payrolls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  employee_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  month DATE NOT NULL CHECK (EXTRACT(DAY FROM month) = 1),
  tax_year TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved')),
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('paid', 'unpaid')),
  hours_worked NUMERIC(12,2) NOT NULL DEFAULT 0,
  hourly_rate_snapshot NUMERIC(14,2) NOT NULL DEFAULT 0,
  current_month_wages NUMERIC(14,2) NOT NULL DEFAULT 0,
  previous_outstanding_wages NUMERIC(14,2) NOT NULL DEFAULT 0,
  bonuses_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  additions_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  deductions_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  gross_earnings NUMERIC(14,2) NOT NULL DEFAULT 0,
  taxable_salary NUMERIC(14,2) NOT NULL DEFAULT 0,
  annual_tax_estimate NUMERIC(14,2) NOT NULL DEFAULT 0,
  tax_deducted_ytd NUMERIC(14,2) NOT NULL DEFAULT 0,
  income_tax NUMERIC(14,2) NOT NULL DEFAULT 0,
  final_take_home NUMERIC(14,2) NOT NULL DEFAULT 0,
  outstanding_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_by UUID REFERENCES users(id) ON DELETE SET NULL,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (employee_id, month)
);
CREATE INDEX IF NOT EXISTS employee_monthly_payrolls_org_month_idx
  ON employee_monthly_payrolls (organization_id, month);

-- Pakistan salaried tax slabs supplied for FY 2026-27. Rates are stored as fractions.
INSERT INTO global_tax_slabs
  (tax_year, annual_lower_limit, annual_upper_limit, base_tax, marginal_rate)
VALUES
  ('2026-27', 0,       600000,  0,       0),
  ('2026-27', 600000,  1200000, 0,       0.01),
  ('2026-27', 1200000, 2200000, 6000,    0.11),
  ('2026-27', 2200000, 3200000, 116000,  0.20),
  ('2026-27', 3200000, 4100000, 316000,  0.25),
  ('2026-27', 4100000, 5600000, 541000,  0.29),
  ('2026-27', 5600000, 7000000, 976000,  0.32),
  ('2026-27', 7000000, NULL,    1424000, 0.35)
ON CONFLICT (tax_year, annual_lower_limit) DO NOTHING;
