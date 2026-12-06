import { dbQuery } from "@/lib/db";
import { parseIdentityDetails, type CommunityProfile } from "@/lib/community-identities";
import { communityError, communityJson, communityMember } from "@/lib/community-server";
import { insultError } from "@/lib/content-language";

export async function PUT(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para editar seu perfil.", 401);
  if (member.suspendedUntil) return communityError("Suas interações na Comunidade estão suspensas temporariamente.", 403);
  const input = await request.json().catch(() => null);
  const mode = input?.mode;
  if (mode !== "personal" && mode !== "professional") return communityError("Escolha o tipo de perfil.", 400);
  const details = parseIdentityDetails(input, mode);
  if (!details) return communityError("Confira o nome, a descrição e o link público do perfil.", 400);
  const languageError = insultError({ "o nome do perfil": details.name, "a apresentação": details.bio, "a cidade": details.city });
  if (languageError) return languageError;

  const { rows: [profile] } = await dbQuery<CommunityProfile>(
    `INSERT INTO community_profiles (user_id,name,mode,category,bio,city,contact_url)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (user_id) DO UPDATE SET (name,mode,category,bio,city,contact_url)=
       (EXCLUDED.name,EXCLUDED.mode,EXCLUDED.category,EXCLUDED.bio,EXCLUDED.city,EXCLUDED.contact_url)
     RETURNING name,mode,category,bio,city,contact_url AS "contactUrl"`,
    [member.id, details.name, mode, details.category, details.bio, details.city, details.contactUrl],
  );
  return communityJson({ profile });
}
