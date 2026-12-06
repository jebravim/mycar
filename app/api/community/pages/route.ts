import { dbQuery } from "@/lib/db";
import { parseIdentityDetails, type CommunityPageIdentity } from "@/lib/community-identities";
import { readCommunityProfile } from "@/lib/community-identity-server";
import { communityError, communityJson, communityMember } from "@/lib/community-server";
import { insultError } from "@/lib/content-language";

export async function GET() {
  const member = await communityMember();
  if (!member) return communityError("Entre para acessar sua página.", 401);
  const [result, profile] = await Promise.all([
    dbQuery<CommunityPageIdentity>(
      'SELECT id,name,category,bio,city,contact_url AS "contactUrl" FROM community_pages WHERE owner_user_id=$1', [member.id],
    ),
    readCommunityProfile(member),
  ]);
  return communityJson({ page: result.rows[0] ?? null, profile });
}

export async function PUT(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para salvar sua página.", 401);
  if (member.suspendedUntil) return communityError("Suas interações na Comunidade estão suspensas temporariamente.", 403);
  const body = await request.json().catch(() => null);
  const details = parseIdentityDetails(body, "page");
  if (!details) return communityError("Confira o nome, a descrição e o link público da página.", 400);
  const languageError = insultError({ "o nome da página": details.name, "a apresentação": details.bio, "a cidade": details.city });
  if (languageError) return languageError;
  const changed = (["category", "bio", "city", "contactUrl"] as const).map(field => Object.hasOwn(body, field));
  const { rows: [page] } = await dbQuery<CommunityPageIdentity>(
    `INSERT INTO community_pages (owner_user_id,name,category,bio,city,contact_url) VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (owner_user_id) DO UPDATE SET name=EXCLUDED.name,
       category=CASE WHEN $7 THEN EXCLUDED.category ELSE community_pages.category END,
       bio=CASE WHEN $8 THEN EXCLUDED.bio ELSE community_pages.bio END,
       city=CASE WHEN $9 THEN EXCLUDED.city ELSE community_pages.city END,
       contact_url=CASE WHEN $10 THEN EXCLUDED.contact_url ELSE community_pages.contact_url END
     RETURNING id,name,category,bio,city,contact_url AS "contactUrl"`,
    [member.id, details.name, details.category, details.bio, details.city, details.contactUrl, ...changed],
  );
  return communityJson({ page });
}
