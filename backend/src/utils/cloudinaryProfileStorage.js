import crypto from "node:crypto";

const getCloudinaryConfig = () => {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new Error("Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.");
  }
  return { cloudName: CLOUDINARY_CLOUD_NAME, apiKey: CLOUDINARY_API_KEY, apiSecret: CLOUDINARY_API_SECRET };
};

const cloudinaryRequest = async (endpoint, formData) => {
  const { cloudName, apiKey, apiSecret } = getCloudinaryConfig();
  const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/${endpoint}`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}`,
    },
    body: formData,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.error) {
    throw new Error(result.error?.message || `Cloudinary request failed with status ${response.status}.`);
  }
  return result;
};

export const uploadCloudinaryProfileImage = async (buffer, contentType, userId) => {
  if (!Buffer.isBuffer(buffer) || !buffer.length) throw new Error("A valid image buffer is required.");
  const { apiKey } = getCloudinaryConfig();
  const timestamp = Math.floor(Date.now() / 1000);
  const publicId = `shiftpulse/profiles/${String(userId).replace(/[^a-zA-Z0-9_-]/g, "")}-${crypto.randomUUID()}`;
  const form = new FormData();
  form.append("file", new Blob([buffer], { type: contentType }), "profile-image");
  form.append("timestamp", String(timestamp));
  form.append("public_id", publicId);
  form.append("api_key", apiKey);
  return cloudinaryRequest("upload", form);
};

export const deleteCloudinaryProfileImage = async (publicId) => {
  if (!publicId || typeof publicId !== "string") return;
  const { apiKey } = getCloudinaryConfig();
  const timestamp = Math.floor(Date.now() / 1000);
  const form = new FormData();
  form.append("public_id", publicId);
  form.append("timestamp", String(timestamp));
  form.append("api_key", apiKey);
  return cloudinaryRequest("destroy", form);
};

export const getCloudinaryProfileImageUrl = (publicId) => {
  const { cloudName } = getCloudinaryConfig();
  const safePublicId = String(publicId).split("/").map(encodeURIComponent).join("/");
  return `https://res.cloudinary.com/${encodeURIComponent(cloudName)}/image/upload/f_auto,q_auto,c_fill,g_face,w_400,h_400/${safePublicId}`;
};


export const uploadCloudinaryOrganizationLogo = async (buffer, contentType, organizationId) => {
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    throw new Error("A valid organization logo is required.");
  }
  const { apiKey } = getCloudinaryConfig();
  const timestamp = Math.floor(Date.now() / 1000);
  const safeId = String(organizationId).replace(/[^a-zA-Z0-9_-]/g, "");
  const publicId = `shiftpulse/organizations/${safeId}-${crypto.randomUUID()}`;
  const form = new FormData();
  form.append("file", new Blob([buffer], { type: contentType }), "organization-logo");
  form.append("timestamp", String(timestamp));
  form.append("public_id", publicId);
  form.append("api_key", apiKey);
  return cloudinaryRequest("upload", form);
};

export const getCloudinaryOrganizationLogoUrl = (publicId) => {
  const { cloudName } = getCloudinaryConfig();
  const safePublicId = String(publicId).split("/").map(encodeURIComponent).join("/");
  return `https://res.cloudinary.com/${encodeURIComponent(cloudName)}/image/upload/f_auto,q_auto,c_limit,w_480,h_240/${safePublicId}`;
};
