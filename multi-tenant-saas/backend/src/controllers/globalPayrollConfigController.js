import db from "../config/database.js";

export const getGlobalPayrollConfig = async (_req, res) => {
  try {
    const [bonuses, years, slabs] = await Promise.all([
      db.query("SELECT id, name, category, amount, is_taxable, is_active FROM global_bonus_catalog ORDER BY category, name"),
      db.query("SELECT DISTINCT tax_year FROM global_tax_slabs ORDER BY tax_year DESC"),
      db.query("SELECT id, tax_year, annual_lower_limit, annual_upper_limit, base_tax, marginal_rate FROM global_tax_slabs ORDER BY tax_year DESC, annual_lower_limit"),
    ]);
    return res.json({ success: true, bonuses: bonuses.rows, tax_years: years.rows.map((row) => row.tax_year), tax_slabs: slabs.rows });
  } catch (error) {
    console.error("Global payroll configuration fetch failed:", error);
    return res.status(500).json({ error: "Unable to load shared payroll configuration." });
  }
};

export const saveGlobalBonus = async (req, res) => {
  const id = req.params.bonusId || null;
  const name = String(req.body?.name || "").trim();
  const category = String(req.body?.category || "").trim();
  const amount = req.body?.amount;
  const isTaxable = req.body?.is_taxable !== false;
  if (!name || !category || amount === "" || amount === null || amount === undefined || !Number.isFinite(Number(amount)) || Number(amount) < 0) {
    return res.status(400).json({ error: "Bonus name, category and a non-negative amount are required." });
  }
  try {
    const result = id
      ? await db.query(
          "UPDATE global_bonus_catalog SET name = $1, category = $2, amount = $3, is_taxable = $4, updated_by = $5, updated_at = NOW() WHERE id = $6::uuid RETURNING id, name, category, amount, is_taxable, is_active",
          [name, category, Number(amount), isTaxable, req.user.id, id],
        )
      : await db.query(
          "INSERT INTO global_bonus_catalog (name, category, amount, is_taxable, created_by, updated_by) VALUES ($1, $2, $3, $4, $5, $5) RETURNING id, name, category, amount, is_taxable, is_active",
          [name, category, Number(amount), isTaxable, req.user.id],
        );
    if (!result.rows.length) return res.status(404).json({ error: "Bonus not found." });
    if (id) {
      await db.query(
        "UPDATE monthly_payroll_bonus_selections b SET bonus_name_snapshot = $1, amount_snapshot = $2, is_taxable_snapshot = $3 " +
        "WHERE b.bonus_id = $4::uuid AND NOT EXISTS (SELECT 1 FROM employee_monthly_payrolls p WHERE p.employee_id = b.employee_id AND p.month = b.month)",
        [name, Number(amount), isTaxable, id],
      );
    }
    return res.status(id ? 200 : 201).json({ success: true, data: result.rows[0] });
  } catch (error) {
    if (error.code === "23505") return res.status(409).json({ error: "A bonus with this name already exists." });
    console.error("Global bonus save failed:", error);
    return res.status(500).json({ error: "Unable to save this bonus." });
  }
};

export const deleteGlobalBonus = async (req, res) => {
  try {
    const result = await db.query("UPDATE global_bonus_catalog SET is_active = FALSE, updated_by = $2, updated_at = NOW() WHERE id = $1::uuid AND is_active = TRUE RETURNING id", [req.params.bonusId, req.user.id]);
    if (!result.rows.length) return res.status(404).json({ error: "Bonus not found." });
    await db.query("DELETE FROM monthly_payroll_bonus_selections b WHERE b.bonus_id = $1::uuid AND NOT EXISTS (SELECT 1 FROM employee_monthly_payrolls p WHERE p.employee_id = b.employee_id AND p.month = b.month)", [req.params.bonusId]);
    return res.json({ success: true });
  } catch (error) {
    console.error("Global bonus delete failed:", error);
    return res.status(500).json({ error: "Unable to delete this bonus." });
  }
};

export const saveGlobalTaxSlab = async (req, res) => {
  const { tax_year, annual_lower_limit, annual_upper_limit = null, base_tax = 0, marginal_rate } = req.body || {};
  const lower = Number(annual_lower_limit);
  const upper = annual_upper_limit === "" || annual_upper_limit === null ? null : Number(annual_upper_limit);
  const base = Number(base_tax);
  const rate = Number(marginal_rate);
  if (!/^\d{4}-\d{2}$/.test(String(tax_year || "")) || !Number.isFinite(lower) || lower < 0 ||
      (upper !== null && (!Number.isFinite(upper) || upper <= lower)) ||
      !Number.isFinite(base) || base < 0 || !Number.isFinite(rate) || rate < 0 || rate > 1) {
    return res.status(400).json({ error: "Enter a valid tax year, annual limits, base tax and marginal rate (0 to 1)." });
  }
  try {
    const result = await db.query(
      "INSERT INTO global_tax_slabs (tax_year, annual_lower_limit, annual_upper_limit, base_tax, marginal_rate, created_by, updated_by) " +
      "VALUES ($1, $2, $3, $4, $5, $6, $6) ON CONFLICT (tax_year, annual_lower_limit) DO UPDATE SET annual_upper_limit = EXCLUDED.annual_upper_limit, base_tax = EXCLUDED.base_tax, marginal_rate = EXCLUDED.marginal_rate, updated_by = EXCLUDED.updated_by, updated_at = NOW() " +
      "RETURNING id, tax_year, annual_lower_limit, annual_upper_limit, base_tax, marginal_rate",
      [tax_year, lower, upper, base, rate, req.user.id],
    );
    return res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    console.error("Global tax slab save failed:", error);
    return res.status(500).json({ error: "Unable to save this tax slab." });
  }
};

export const deleteGlobalTaxSlab = async (req, res) => {
  try {
    const result = await db.query("DELETE FROM global_tax_slabs WHERE id = $1::uuid RETURNING id", [req.params.slabId]);
    if (!result.rows.length) return res.status(404).json({ error: "Tax slab not found." });
    return res.json({ success: true });
  } catch (error) {
    console.error("Global tax slab delete failed:", error);
    return res.status(500).json({ error: "Unable to delete this tax slab." });
  }
};
