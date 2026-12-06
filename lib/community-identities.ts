import { communityLink } from "./community.ts";

export const professionalCategories = {
  mechanics: "Mecânica",
  bodywork: "Funilaria e pintura",
  detailing: "Estética automotiva",
  parts: "Peças e acessórios",
  creator: "Criação de conteúdo",
  other: "Outra atividade",
} as const;

export const pageCategories = {
  workshop: "Oficina",
  store: "Loja de peças",
  club: "Clube ou grupo",
  brand: "Marca",
  other: "Outra página",
} as const;

export const identityLabels = { personal: "Perfil pessoal", professional: "Profissional", page: "Página" } as const;
export type IdentityMode = keyof typeof identityLabels;
export type ProfileMode = Exclude<IdentityMode, "page">;
type ProfessionalCategory = keyof typeof professionalCategories;
type PageCategory = keyof typeof pageCategories;
export type IdentityCategory = ProfessionalCategory | PageCategory;
export type IdentityDetails = {
  name: string;
  category: IdentityCategory | null;
  bio: string;
  city: string;
  contactUrl: string | null;
};
export type CommunityProfile = IdentityDetails & { mode: ProfileMode };
export type CommunityPageIdentity = IdentityDetails & { id: string };
export type CommunityAuthorInfo = Omit<IdentityDetails, "name"> & { mode: IdentityMode };

export function identityCategoryLabel(mode: IdentityMode, value: IdentityCategory | null) {
  if (!value || mode === "personal") return "";
  if (mode === "page") return Object.hasOwn(pageCategories, value) ? pageCategories[value as PageCategory] : "";
  return Object.hasOwn(professionalCategories, value) ? professionalCategories[value as ProfessionalCategory] : "";
}

export function parseIdentityDetails(value: unknown, mode: IdentityMode) {
  if (!value || typeof value !== "object") return null;
  const input = value as Partial<Record<keyof IdentityDetails, unknown>>;
  const name = typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
  const bio = typeof input.bio === "string" ? input.bio.trim() : "";
  const city = typeof input.city === "string" ? input.city.trim().replace(/\s+/g, " ") : "";
  const category = input.category == null || input.category === "" ? null : input.category;
  const rawLink = typeof input.contactUrl === "string" ? input.contactUrl.trim() : "";
  if (!name || name.length > 60 || bio.length > 240 || city.length > 80
    || /[@\u0000-\u001f\u007f]/.test(name) || /[\u0000-\u001f\u007f]/.test(city) || bio.includes("\u0000")) return null;
  if (mode === "personal") return { name, bio, city, category: null, contactUrl: null };
  const labels = mode === "page" ? pageCategories : professionalCategories;
  if (category !== null && (typeof category !== "string" || !Object.hasOwn(labels, category))) return null;
  const contactUrl = rawLink ? communityLink(rawLink) : null;
  if (rawLink && (!contactUrl || rawLink.length > 1000)) return null;
  return { name, bio, city, category: category as IdentityCategory | null, contactUrl };
}
