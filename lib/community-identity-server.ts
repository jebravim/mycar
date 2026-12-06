import { dbQuery } from "@/lib/db";
import type { CommunityProfile } from "@/lib/community-identities";

export async function readCommunityProfile(member: { id: string; name: string }): Promise<CommunityProfile> {
  const { rows: [profile] } = await dbQuery<CommunityProfile>(
    'SELECT name,mode,category,bio,city,contact_url AS "contactUrl" FROM community_profiles WHERE user_id=$1', [member.id],
  );
  return profile ?? { name: member.name, mode: "personal", category: null, bio: "", city: "", contactUrl: null };
}
