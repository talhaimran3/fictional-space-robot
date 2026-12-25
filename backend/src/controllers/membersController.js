import db from "../config/database.js";

export const getMembers = async (req, res) => {
  // Prefer the authenticated organization from middleware
  const organizationId = req.organization?.id || req.params.organizationId;

  if (!organizationId) {
    return res.status(400).json({
      success: false,
      message: "Organization ID is required.",
    });
  }

  try {
    const { rows } = await db.query(
      `
      SELECT
        id,
        full_name AS name,
        email,
        role,
        created_at
      FROM users
      WHERE organization_id = $1
      ORDER BY full_name ASC
      `,
      [organizationId]
    );

    res.json({
      success: true,
      members: rows,
    });
  } catch (error) {
    console.error("Error fetching members:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch members.",
    });
  }
};

// Read-only team data. This deliberately excludes email, attendance, payroll,
// notes, hourly rates and other private employee information.
export const getTeamOverview = async (req, res) => {
  try {
    const isDeveloper = req.user?.role === "developer";
    const organizationId = req.user?.organizationId || null;

    if (!isDeveloper && !organizationId) {
      return res.status(403).json({ success: false, message: "Your account is not assigned to an organization." });
    }

    const scope = [isDeveloper, organizationId];
    const [membersResult, shiftsResult] = await Promise.all([
      db.query(
        `
          SELECT u.id, u.full_name AS name, u.role, o.id AS organization_id,
                 o.name AS organization_name
          FROM users u
          INNER JOIN organizations o ON o.id = u.organization_id
          WHERE u.status <> 'inactive'
            AND ($1::boolean = TRUE OR u.organization_id = $2::uuid)
          ORDER BY o.name ASC, u.full_name ASC
        `,
        scope,
      ),
      db.query(
        `
          SELECT s.id, s.organization_id, s.employee_id,
                 u.full_name AS employee_name, u.role AS employee_role,
                 o.name AS organization_name, s.name, s.start_time, s.end_time,
                 s.status
          FROM shifts s
          INNER JOIN users u
            ON u.id = s.employee_id
           AND u.organization_id = s.organization_id
          INNER JOIN organizations o ON o.id = s.organization_id
          WHERE u.status <> 'inactive'
            AND s.employee_id IS NOT NULL
            AND s.status::text NOT IN ('cancelled', 'no-show', 'no_show')
            AND s.start_time >= NOW() - INTERVAL '30 days'
            AND s.start_time < NOW() + INTERVAL '90 days'
            AND ($1::boolean = TRUE OR s.organization_id = $2::uuid)
          ORDER BY s.start_time ASC
        `,
        scope,
      ),
    ]);

    return res.json({
      success: true,
      members: membersResult.rows,
      shifts: shiftsResult.rows,
    });
  } catch (error) {
    console.error("Failed to fetch team overview:", error);
    return res.status(500).json({ success: false, message: "Unable to load team information." });
  }
};
