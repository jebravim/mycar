export const maxPartPhotoBytes = 600_000;

export function decodeJpeg(value: unknown, maxBytes: number) {
  if (typeof value !== "string" || value.length > Math.ceil(maxBytes / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return null;
  const photo = Buffer.from(value, "base64");
  if (photo.length < 5 || photo.length > maxBytes || photo.toString("base64") !== value
    || photo[0] !== 255 || photo[1] !== 216 || photo[2] !== 255
    || photo[photo.length - 2] !== 255 || photo[photo.length - 1] !== 217) return null;
  return photo;
}
