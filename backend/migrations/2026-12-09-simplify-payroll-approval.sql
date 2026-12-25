-- Remove payment tracking and unpaid-wage carry-forward from monthly payroll.
-- Payroll approval remains the only payroll completion action.
ALTER TABLE employee_monthly_payrolls
  DROP COLUMN IF EXISTS payment_status,
  DROP COLUMN IF EXISTS previous_outstanding_wages,
  DROP COLUMN IF EXISTS outstanding_balance,
  DROP COLUMN IF EXISTS paid_by,
  DROP COLUMN IF EXISTS paid_at;
