const MAX_TITLE_LENGTH = 80;
const MAX_BODY_LENGTH = 2000;
const MAX_ALT_TEXT_LENGTH = 120;
const MAX_IMAGES = 9;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export function buildPostCreationResult(input) {
  if (!input.user) return { ok: false, error: "login_required" };
  if (input.user.disabledAt != null) return { ok: false, error: "login_required" };
  if (!input.admission || input.admission.status !== "allowed") {
    return { ok: false, error: "admission_required" };
  }
  if ("status" in input || "authorUserId" in input || "imageCount" in input) {
    return { ok: false, error: "invalid_payload" };
  }

  const title = normalizeText(input.title, MAX_TITLE_LENGTH);
  const body = normalizeText(input.body, MAX_BODY_LENGTH);
  if (!title || !body) return { ok: false, error: "invalid_post_text" };
  if (isOverLimitText(input.title, MAX_TITLE_LENGTH) || isOverLimitText(input.body, MAX_BODY_LENGTH)) {
    return { ok: false, error: "invalid_post_text" };
  }

  const imageInput = input.images ?? [];
  if (!Array.isArray(imageInput) || imageInput.length > MAX_IMAGES) {
    return { ok: false, error: "invalid_image_metadata" };
  }

  const post = {
    id: input.idFactory("post"),
    authorUserId: input.user.id,
    title,
    body,
    status: "pending_review",
    visibility: "public",
    createdAt: input.now,
    updatedAt: input.now,
    publishedAt: null,
    hiddenAt: null,
    deletedAt: null,
    imageCount: imageInput.length,
    viewCount: 0,
    bookmarkCount: 0,
    commentCount: 0,
  };

  const images = [];
  for (const [position, image] of imageInput.entries()) {
    const normalized = normalizeImageMetadata({
      image,
      postId: post.id,
      position,
      now: input.now,
      idFactory: input.idFactory,
    });
    if (!normalized.ok) return normalized;
    images.push(normalized.image);
  }

  return { ok: true, post, images };
}

function normalizeImageMetadata({ image, postId, position, now, idFactory }) {
  if (!isRecord(image)) return { ok: false, error: "invalid_image_metadata" };
  if ("base64" in image || "bytes" in image || "file" in image || "storageKey" in image) {
    return { ok: false, error: "invalid_image_metadata" };
  }

  const placeholderUrl = normalizeOptionalUrl(image.placeholderUrl);
  const altText = normalizeOptionalText(image.altText, MAX_ALT_TEXT_LENGTH);
  const width = normalizeOptionalPositiveInteger(image.width);
  const height = normalizeOptionalPositiveInteger(image.height);
  const mimeType = normalizeOptionalMimeType(image.mimeType);
  const sizeBytes = normalizeOptionalPositiveInteger(image.sizeBytes);

  if (
    placeholderUrl === undefined ||
    altText === undefined ||
    width === undefined ||
    height === undefined ||
    mimeType === undefined ||
    sizeBytes === undefined
  ) {
    return { ok: false, error: "invalid_image_metadata" };
  }

  return {
    ok: true,
    image: {
      id: idFactory("post-image"),
      postId,
      position,
      placeholderUrl,
      storageKey: null,
      altText,
      width,
      height,
      mimeType,
      sizeBytes,
      createdAt: now,
    },
  };
}

function normalizeText(value, maxLength) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function isOverLimitText(value, maxLength) {
  return typeof value === "string" && value.replace(/\s+/g, " ").trim().length > maxLength;
}

function normalizeOptionalText(value, maxLength) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return undefined;
  if (value.replace(/\s+/g, " ").trim().length > maxLength) return undefined;
  return normalizeText(value, maxLength) || null;
}

function normalizeOptionalUrl(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

function normalizeOptionalPositiveInteger(value) {
  if (value === undefined || value === null) return null;
  if (!Number.isInteger(value) || value <= 0) return undefined;
  return value;
}

function normalizeOptionalMimeType(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || !ALLOWED_MIME_TYPES.has(value)) return undefined;
  return value;
}

function isRecord(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
