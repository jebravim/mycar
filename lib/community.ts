import type { CommunityAuthorInfo, IdentityMode } from "./community-identities.ts";

export const communityTopics = [
  { id: "geral", label: "Geral" },
  { id: "duvidas", label: "Dúvidas" },
  { id: "manutencao", label: "Manutenção" },
  { id: "pecas", label: "Peças" },
  { id: "projetos", label: "Projetos" },
  { id: "experiencias", label: "Experiências" },
] as const;

export type CommunityTopic = typeof communityTopics[number]["id"];
export type CommunityQuestionTopic = Exclude<CommunityTopic, "duvidas" | "geral">;
export type ReactionKind = "like" | "save";
export type CommunityPart = { name: string; store: string; price: number; url: string };
export type CommunityPartOption = CommunityPart & { id: string };
export type CommunityAuthorKind = "person" | "page";
export type CommunityAuthorPage = { id: string; name: string };
export type CommunityFollow = { id: string; name: string; kind: CommunityAuthorKind; identityMode?: IdentityMode };
export type CommunityPost = {
  id: string;
  author: string;
  authorKind: CommunityAuthorKind;
  authorKey: string;
  authorInfo?: CommunityAuthorInfo;
  followId: string | null;
  body: string;
  topic: CommunityTopic;
  questionTopic?: CommunityQuestionTopic | null;
  link: string | null;
  vehicle: string | null;
  hasPhoto: boolean;
  createdAt: string;
  own: boolean;
  likes: number;
  comments: number;
  liked: boolean;
  saved: boolean;
  acceptedCommentId?: string | null;
  matchesVehicle?: boolean;
  acceptedAnswer?: { author: string; body: string };
  project?: { id: string; title: string; followed: boolean };
  recommendedPart?: CommunityPart | null;
  recommendedPartSaved?: boolean;
};
export type CommunityComment = { id: string; author: string; body: string; createdAt: string; own: boolean; professional?: boolean };
export type CommunityPage<T> = { items: T[]; next: string | null };
export type CommunityDiscussion = { postId: string; commentId?: string };
export type CommunityQuestion = { source: "pecas" | "manutencao" };
export type CommunityReplyNotice = { commentId: string; postId: string; author: string; body: string; createdAt: string; read: boolean };
export type CommunityPreferences = {
  models: { key: string; label: string }[];
  projects: { id: string; title: string; unread: number }[];
};
export const maxCommunityPhotoBytes = 600_000;

export function communitySearchWords(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim().split(/\s+/).filter(Boolean);
}

export function communityQuestionSearch(value: string) {
  const common = new Set(["alguem", "ajuda", "ajudar", "carro", "como", "deste", "duvida", "essa", "esse", "esta", "este",
    "faco", "fazer", "para", "podem", "preciso", "quais", "qual", "sobre", "tenho", "voces"]);
  return [...new Set(communitySearchWords(value.replace(/[^\p{L}\p{N}\s]/gu, " "))
    .filter(word => (word.length >= 4 && !common.has(word)) || /^\d{4}$/.test(word)))].slice(0, 6);
}

export function communityInterests(values: unknown) {
  return Array.isArray(values) ? communityTopics.map(topic => topic.id).filter(id => values.includes(id)) : [];
}

export function communityDiscussionUrl(discussion: CommunityDiscussion, entry: "dashboard" | "login" = "dashboard") {
  const params = new URLSearchParams({ view: "comunidade", post: discussion.postId });
  if (discussion.commentId) params.set("comment", discussion.commentId);
  return (entry === "login" ? "/?" : "/dashboard?") + params;
}

export function isCommunityTopic(value: unknown): value is CommunityTopic {
  return communityTopics.some(topic => topic.id === value);
}

export function isCommunityId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

export function communityLink(value: string) {
  const url = URL.parse(value);
  if (!url || !["http:", "https:"].includes(url.protocol) || url.username || url.password || url.href.length > 1000) return null;
  return url.href;
}

export function communityVehicle(vehicle: {
  brand?: string | null; model?: string | null; year?: string | number | null; engine?: string | null;
}) {
  const makeModel = [vehicle.brand?.trim(), vehicle.model?.trim()].filter(Boolean).join(" ");
  if (!makeModel) return null;
  return [makeModel, vehicle.year || null, vehicle.engine?.trim()].filter(Boolean).join(" · ").slice(0, 240);
}
