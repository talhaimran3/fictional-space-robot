import db from "../config/database.js";
import { organizationEmail } from "../templates/emailTemplates.js";
import { sendEmailSafely } from "../services/emailNotificationService.js";
import {
  deleteCloudinaryProfileImage,
  getCloudinaryOrganizationLogoUrl,
  uploadCloudinaryOrganizationLogo,
} from "../utils/cloudinaryProfileStorage.js";

const notifyDeveloper = async (user, action, organization) => {
  if (!user?.email) return;
  await sendEmailSafely({
    to: user.email,
    ...organizationEmail({ action, actor: user, organization }),
  });
};

const getOrganizationInput = (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const slug =
    typeof req.body?.slug === "string"
      ? req.body.slug.trim().toLowerCase()
      : "";

  const country =
    typeof req.body?.country === "string" ? req.body.country.trim() : "";
  const time_zone =
    typeof req.body?.time_zone === "string" ? req.body.time_zone.trim() : "";
  const currency =
    typeof req.body?.currency === "string"
      ? req.body.currency.trim().toUpperCase()
      : "";
  const contact_email =
    typeof req.body?.contact_email === "string"
      ? req.body.contact_email.trim().toLowerCase()
      : null;

  if (name.length < 2 || !slug || !country || !time_zone || !currency) {
    res
      .status(400)
      .json({
        error:
          "Organization name, country, time zone, and currency are required.",
      });
    return null;
  }
  if (contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact_email)) {
    res
      .status(400)
      .json({ error: "Enter a valid organization email address." });
    return null;
  }

  if (slug.length < 2 || !/^[a-z0-9-]+$/.test(slug)) {
    res.status(400).json({
      error:
        "Slug must be at least 2 characters and contain only lowercase letters, numbers, or hyphens.",
    });
    return null;
  }

  return {
    name,
    slug,
    country,
    time_zone,
    currency,
    contact_email: contact_email || null,
  };
};

export const addorganization = async (req, res) => {
  try {
    const input = getOrganizationInput(req, res);
    if (!input) return;
    const { name, slug, country, time_zone, currency, contact_email } = input;
    const created_by = req.user.id;

    const { rows } = await db.query(
      `INSERT INTO organizations (name, slug, country, time_zone, currency, contact_email, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, name, slug, country, time_zone, currency, contact_email, logo_key, status, created_by, created_at;`,
      [name, slug, country, time_zone, currency, contact_email, created_by],
    );

    await notifyDeveloper(req.user, "created", rows[0]);
    return res.status(201).json({ data: rows[0] });
  } catch (error) {
    console.error("Database query failed:", error);
    if (error.code === "23505") {
      return res
        .status(409)
        .json({
          error: "An organization with this name or slug already exists.",
        });
    }
    return res.status(500).json({ error: "Internal server error" });
  }
};

export const editOrganization = async (req, res) => {
  try {
    const { id } = req.params;
    const input = getOrganizationInput(req, res);
    if (!input) return;
    const { name, slug, country, time_zone, currency, contact_email } = input;

    const result = await db.query(
      `UPDATE organizations
       SET name = $1, slug = $2, country = $3, time_zone = $4,
           currency = $5, contact_email = $6
       WHERE id = $7::uuid
       RETURNING id, name, slug, country, time_zone, currency, contact_email, logo_key, status, created_by, created_at;`,
      [name, slug, country, time_zone, currency, contact_email, id],
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: "Organization not found" });
    }

    await notifyDeveloper(req.user, "updated", result.rows[0]);
    return res.json({ data: result.rows[0] });
  } catch (error) {
    console.error("Database query failed:", error);
    if (error.code === "23505") {
      return res
        .status(409)
        .json({
          error: "An organization with this name or slug already exists.",
        });
    }
    if (error.code === "22P02") {
      return res.status(400).json({ error: "Invalid organization ID." });
    }
    return res.status(500).json({ error: "Internal server error" });
  }
};

export const deactivateOrganization = async (req, res) => {
  try {
    const result = await db.query(
      `UPDATE organizations
       SET status = 'inactive'
       WHERE id = $1::uuid AND status = 'active'
       RETURNING id, name, slug, status, created_by, created_at;`,
      [req.params.id],
    );

    if (!result.rows.length) {
      const exists = await db.query(
        "SELECT id, status FROM organizations WHERE id = $1::uuid",
        [req.params.id],
      );
      if (!exists.rows.length)
        return res.status(404).json({ error: "Organization not found." });
      return res
        .status(409)
        .json({ error: "Organization is already inactive." });
    }

    await notifyDeveloper(req.user, "deactivated", result.rows[0]);
    return res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    console.error("Failed to deactivate organization:", error);
    if (error.code === "22P02")
      return res.status(400).json({ error: "Invalid organization ID." });
    return res
      .status(500)
      .json({ error: "Unable to deactivate organization." });
  }
};

export const reactivateOrganization = async (req, res) => {
  try {
    const result = await db.query(
      `UPDATE organizations
       SET status = 'active'
       WHERE id = $1::uuid AND status = 'inactive'
       RETURNING id, name, slug, status, created_by, created_at;`,
      [req.params.id],
    );

    if (!result.rows.length) {
      const exists = await db.query(
        "SELECT id, status FROM organizations WHERE id = $1::uuid",
        [req.params.id],
      );
      if (!exists.rows.length)
        return res.status(404).json({ error: "Organization not found." });
      return res.status(409).json({ error: "Organization is already active." });
    }

    await notifyDeveloper(req.user, "reactivated", result.rows[0]);
    return res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    console.error("Failed to reactivate organization:", error);
    if (error.code === "22P02")
      return res.status(400).json({ error: "Invalid organization ID." });
    return res
      .status(500)
      .json({ error: "Unable to reactivate organization." });
  }
};

export const getAllorganizations = async (req, res) => {
  try {
    const isDeveloper = req.user.role === "developer";
    const organizationId = req.user.organizationId || null;

    const queryText = `
      SELECT
        o.id,
        o.name,
        o.slug,
        o.country,
        o.time_zone,
        o.currency,
        o.contact_email,
        o.logo_key,
        o.status,
        o.created_by,
        o.created_at,
        COALESCE(
          (
            SELECT json_agg(jsonb_build_object(
              'id', u.id,
              'email', u.email,
              'full_name', u.full_name,
              'role', u.role,
              'organization_id', u.organization_id,
              'status', u.status
            ))
            FROM users u
            WHERE u.organization_id = o.id
          ),
          '[]'::json
        ) AS members,
        COALESCE(
          (SELECT json_agg(s.*) FROM shifts s WHERE s.organization_id = o.id),
          '[]'::json
        ) AS shifts
      FROM organizations o
      WHERE ($1::boolean = TRUE OR o.id = $2::uuid)
      ORDER BY o.created_at DESC;
    `;

    const { rows } = await db.query(queryText, [isDeveloper, organizationId]);
    const data = rows.map((organization) => {
      let logo_url = null;
      if (organization.logo_key) {
        try {
          logo_url = getCloudinaryOrganizationLogoUrl(organization.logo_key);
        } catch (error) {
          console.warn(
            "Organization logo URL could not be generated:",
            error.message,
          );
        }
      }
      return { ...organization, logo_url };
    });
    return res.json({ data });
  } catch (error) {
    console.error("Database query failed:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

export const getAllUsers = async (req, res) => {
  try {
    const isDeveloper = req.user.role === "developer";
    const organizationId = req.user.organizationId || null;
    const queryText = `
      SELECT id, email, full_name, role, organization_id, created_at, updated_at
      FROM users
      WHERE ($1::boolean = TRUE OR organization_id = $2::uuid)
      ORDER BY created_at DESC;
    `;
    const result = await db.query(queryText, [isDeveloper, organizationId]);
    return res.json({ data: result.rows });
  } catch (error) {
    console.error("Database query failed:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

export const getAllShifts = async (req, res) => {
  try {
    const isDeveloper = req.user.role === "developer";
    const organizationId = req.user.organizationId || null;
    const queryText = `
      SELECT s.*, u.full_name AS employee_name, u.email AS employee_email,
             u.role AS employee_role
      FROM shifts s
      LEFT JOIN users u ON u.id = s.employee_id
      WHERE ($1::boolean = TRUE OR s.organization_id = $2::uuid)
      ORDER BY s.start_time ASC;
    `;
    const countsQuery = `
      SELECT
        COUNT(*) FILTER (WHERE employee_id IS NULL AND status != 'cancelled') AS unassigned_shifts,
        COUNT(*) FILTER (WHERE employee_id IS NOT NULL AND status != 'cancelled') AS assigned_shifts
      FROM shifts
      WHERE ($1::boolean = TRUE OR organization_id = $2::uuid);
    `;
    const [result, countsResult] = await Promise.all([
      db.query(queryText, [isDeveloper, organizationId]),
      db.query(countsQuery, [isDeveloper, organizationId]),
    ]);
    return res.json({ data: result.rows, counts: countsResult.rows[0] });
  } catch (error) {
    console.error("Database query failed:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

export const uploadOrganizationLogo = async (req, res) => {
  const contentType = String(req.headers["content-type"] || "").toLowerCase();
  const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
  const body = req.body;
  if (
    !allowedTypes.includes(contentType) ||
    !Buffer.isBuffer(body) ||
    !body.length
  ) {
    return res.status(400).json({ error: "Upload a JPEG, PNG, or WebP logo." });
  }
  if (body.length > 5 * 1024 * 1024) {
    return res
      .status(413)
      .json({ error: "Organization logos must be 5 MB or smaller." });
  }

  let uploadedPublicId = null;
  try {
    const current = await db.query(
      "SELECT logo_key FROM organizations WHERE id = $1::uuid",
      [req.params.id],
    );
    if (!current.rows.length)
      return res.status(404).json({ error: "Organization not found." });

    const uploaded = await uploadCloudinaryOrganizationLogo(
      body,
      contentType,
      req.params.id,
    );
    uploadedPublicId = uploaded.public_id;
    const result = await db.query(
      `UPDATE organizations SET logo_key = $1
       WHERE id = $2::uuid
       RETURNING id, name, slug, country, time_zone, currency, contact_email, logo_key, status, created_by, created_at`,
      [uploadedPublicId, req.params.id],
    );

    if (current.rows[0].logo_key) {
      try {
        await deleteCloudinaryProfileImage(current.rows[0].logo_key);
      } catch (deleteError) {
        console.warn(
          "Old organization logo could not be removed:",
          deleteError.message,
        );
      }
    }
    return res.json({
      data: {
        ...result.rows[0],
        logo_url: getCloudinaryOrganizationLogoUrl(uploadedPublicId),
      },
    });
  } catch (error) {
    if (uploadedPublicId) {
      try {
        await deleteCloudinaryProfileImage(uploadedPublicId);
      } catch (cleanupError) {
        console.warn(
          "New organization logo cleanup failed:",
          cleanupError.message,
        );
      }
    }
    console.error("Organization logo upload failed:", error);
    return res
      .status(500)
      .json({ error: "Unable to upload the organization logo." });
  }
};
