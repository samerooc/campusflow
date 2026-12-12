const DEFAULT_ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
];

export function validateUploadFile(
  file: { name: string; type: string; size: number },
  options?: { maxSizeMb?: number; allowedMimeTypes?: string[] }
): { valid: true } | { valid: false; error: string } {
  const maxMb = options?.maxSizeMb ?? 10;
  const allowed = options?.allowedMimeTypes?.length
    ? options.allowedMimeTypes
    : DEFAULT_ALLOWED_MIME_TYPES;

  if (file.size <= 0) {
    return { valid: false, error: "File is empty." };
  }
  if (file.size > maxMb * 1024 * 1024) {
    return { valid: false, error: `File exceeds maximum size of ${maxMb} MB.` };
  }
  if (!allowed.includes(file.type)) {
    return {
      valid: false,
      error: `Unsupported file type (${file.type || "unknown"}). Allowed: ${allowed.join(", ")}`,
    };
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "");
  if (!safeName) {
    return { valid: false, error: "Invalid file name." };
  }
  return { valid: true };
}