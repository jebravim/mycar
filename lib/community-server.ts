import { isCommunityId, maxCommunityPhotoBytes } from "@/lib/community";
import { auth } from "@/lib/auth/server";
import { decodeJpeg } from "@/lib/uploaded-photo";
import { visiblePublicText } from "@/lib/content-language";

export function visibleCommunityName(name: string) {
  return visiblePublicText(name, "Motorista");
}

export function visibleCommunityMessage<T extends { author: string; body: string }>(item: T): T {
  return { ...item, author: visibleCommunityName(item.author), body: visiblePublicText(item.body, "Texto ocultado por linguagem ofensiva.") };
}

export async function communityMember() {
  const { data: session } = await auth.getSession();
  if (!session?.user?.id) return null;
  const value = session.user.name?.trim() ?? "";
  const name = value && !value.includes("@") ? visibleCommunityName(value.split(/\s+/).slice(0, 2).join(" ").slice(0, 60)) : "Motorista";
  return { id: String(session.user.id), name };
}

export function communityError(error: string, status: number) {
  return Response.json({ error }, { status });
}

export function communityJson(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function parseCommunityCursor(value: string | null) {
  if (!value) return { time: null, id: null };
  const [time, id, extra] = value.split("~");
  if (extra !== undefined || !isCommunityId(id) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(time)
    || !Number.isFinite(Date.parse(time))) return null;
  return { time, id };
}

export function communityPage<T extends { id: string; createdAt: string }>(rows: T[], size: number) {
  const items = rows.slice(0, size);
  const last = items.at(-1);
  return { items, next: rows.length > size && last ? `${last.createdAt}~${last.id}` : null };
}

export function communityPhoto(value: unknown) {
  return decodeJpeg(value, maxCommunityPhotoBytes);
}
