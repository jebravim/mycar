import { dbQuery } from "@/lib/db";
import type { CommunityAuthorPage } from "@/lib/community";
import { communityError, communityJson, communityMember } from "@/lib/community-server";
import { insultError } from "@/lib/content-language";

export async function GET() {
  const member = await communityMember();
  if (!member) return communityError("Entre para acessar sua página.", 401);
  const { rows: [page] } = await dbQuery<CommunityAuthorPage>(
    "SELECT id,name FROM community_pages WHERE owner_user_id=$1", [member.id],
  );
  return communityJson({ page: page ?? null });
}

export async function PUT(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para salvar sua página.", 401);
  if (member.suspendedUntil) return communityError("Suas interações na Comunidade estão suspensas temporariamente.", 403);
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
  if (!name || name.length > 60 || /[\u0000-\u001f\u007f]/.test(name)) {
    return communityError("Informe um nome de até 60 caracteres.", 400);
  }
  const languageError = insultError({ "o nome da página": name });
  if (languageError) return languageError;
  const { rows: [page] } = await dbQuery<CommunityAuthorPage>(
    `INSERT INTO community_pages (owner_user_id,name) VALUES ($1,$2)
     ON CONFLICT (owner_user_id) DO UPDATE SET name=EXCLUDED.name RETURNING id,name`,
    [member.id, name],
  );
  return communityJson({ page });
}
