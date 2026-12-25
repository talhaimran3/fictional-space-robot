-- Shared bonus catalogue and annual salaried tax configuration.
CREATE TABLE IF NOT EXISTS global_bonus_catalog (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount >= 0),
  is_taxable BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS global_tax_slabs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tax_year TEXT NOT NULL,
  annual_lower_limit NUMERIC(14, 2) NOT NULL CHECK (annual_lower_limit >= 0),
  annual_upper_limit NUMERIC(14, 2),
  base_tax NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (base_tax >= 0),
  marginal_rate NUMERIC(6, 5) NOT NULL CHECK (marginal_rate >= 0 AND marginal_rate <= 1),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (annual_upper_limit IS NULL OR annual_upper_limit > annual_lower_limit),
  UNIQUE (tax_year, annual_lower_limit)
);

CREATE INDEX IF NOT EXISTS global_tax_slabs_year_limit_idx
  ON global_tax_slabs (tax_year, annual_lower_limit);
