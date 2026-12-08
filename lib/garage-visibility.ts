import { isCommunityId } from "./community.ts";

export type GarageVisibility = { enabled: boolean; showVehicle: boolean; showPhoto: boolean; partIds: string[] };
export type SharedGarage = {
  vehicle: string | null;
  hasPhoto: boolean;
  owned: string[];
  wanted: string[];
};

export const privateGarage: GarageVisibility = { enabled: false, showVehicle: false, showPhoto: false, partIds: [] };

export function parseGarageVisibility(value: unknown): GarageVisibility | null {
  if (!value || typeof value !== "object") return null;
  const { enabled, showVehicle, showPhoto, partIds } = value as Partial<GarageVisibility>;
  if (typeof enabled !== "boolean" || typeof showVehicle !== "boolean" || typeof showPhoto !== "boolean"
    || !Array.isArray(partIds) || !partIds.every(isCommunityId)) return null;
  return { enabled, showVehicle, showPhoto: showVehicle && showPhoto, partIds: [...new Set(partIds.map(id => id.toLowerCase()))] };
}
