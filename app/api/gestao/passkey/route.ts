
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticatorTransportFuture,
} from "@simplewebauthn/server";
import { dbQuery, pool } from "@/lib/db";
import { setupCodeHash, staffAccess, staffJson, staffOrigin, validStaffOrigin } from "@/lib/staff";

type StaffKey = { id: string; public_key: Buffer; counter: string; transports: AuthenticatorTransportFuture[] | null };
type Purpose = "register" | "authenticate";

export async function POST(request: Request) {
  if (!validStaffOrigin(request)) return staffJson({ error: "Abra a Gestão pelo endereço oficial do MyCar." }, 403);
  const account = await staffAccess();
  if (!account) return staffJson({ error: "Acesso reservado à equipe com e-mail confirmado." }, 403);
  const input = await request.json().catch(() => null);
  const purpose: Purpose | null = input?.purpose === "register" || input?.purpose === "authenticate" ? input.purpose : null;
  if (!purpose || !["options", "verify"].includes(input?.step)) return staffJson({ error: "Solicitação inválida." }, 400);

  const origin = staffOrigin();
  const rpID = new URL(origin).hostname;
  const { rows: [key] } = await dbQuery<StaffKey>(
    "SELECT id,public_key,counter,transports FROM mycar_staff_keys WHERE user_id=$1", [account.id],
  );
  const setupHash = typeof input.code === "string" && /^[\w-]{32}$/.test(input.code) ? setupCodeHash(input.code) : null;

  if (purpose === "register") {
    if (key) return staffJson({ error: "Esta conta já tem uma chave de acesso." }, 409);
    const { rowCount } = await dbQuery(
      "SELECT 1 FROM mycar_staff WHERE user_id=$1 AND setup_hash=$2 AND setup_expires_at>now()", [account.id, setupHash],
    );
    if (!rowCount) return staffJson({ error: "O código de configuração é inválido ou expirou." }, 403);
  }
  if (purpose === "authenticate" && !key) return staffJson({ error: "Cadastre sua chave de acesso primeiro." }, 409);

  if (input.step === "options") {
    const options = purpose === "register"
      ? await generateRegistrationOptions({
        rpName: "MyCar", rpID, userID: Uint8Array.from(Buffer.from(account.id.replaceAll("-", ""), "hex")),
        userName: account.email, userDisplayName: account.name, attestationType: "none",
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
      })
      : await generateAuthenticationOptions({
        rpID, userVerification: "required", allowCredentials: [{ id: key.id, transports: key.transports ?? undefined }],
      });
    await dbQuery("DELETE FROM mycar_staff_challenges WHERE expires_at<=now()");
    await dbQuery(
      `INSERT INTO mycar_staff_challenges (session_id,user_id,purpose,challenge,expires_at)
       VALUES ($1,$2,$3,$4,now()+interval '5 minutes')
       ON CONFLICT (session_id) DO UPDATE SET purpose=EXCLUDED.purpose,challenge=EXCLUDED.challenge,expires_at=EXCLUDED.expires_at
       WHERE mycar_staff_challenges.user_id=EXCLUDED.user_id`,
      [account.sessionId, account.id, purpose, options.challenge],
    );
    return staffJson(options);
  }

  const { rows: [saved] } = await dbQuery<{ challenge: string }>(
    `DELETE FROM mycar_staff_challenges
     WHERE session_id=$1 AND user_id=$2 AND purpose=$3 AND expires_at>now() RETURNING challenge`,
    [account.sessionId, account.id, purpose],
  );
  if (!saved) return staffJson({ error: "A solicitação expirou. Inicie novamente." }, 400);
  const check = { response: input.response, expectedChallenge: saved.challenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true };
  if (purpose === "register") {
    const result = await verifyRegistrationResponse(check).catch(() => null);
    if (!result?.verified || !result.registrationInfo) return staffJson({ error: "A chave de acesso não pôde ser cadastrada." }, 400);
    const credential = result.registrationInfo.credential;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const redeemed = await client.query(
        `UPDATE mycar_staff SET setup_hash=NULL,setup_expires_at=NULL
         WHERE user_id=$1 AND setup_hash=$2 AND setup_expires_at>now()`, [account.id, setupHash],
      );
      if (!redeemed.rowCount) {
        await client.query("ROLLBACK");
        return staffJson({ error: "O código de configuração expirou ou já foi usado." }, 409);
      }
      await client.query(
        "INSERT INTO mycar_staff_keys (id,user_id,public_key,counter,transports) VALUES ($1,$2,$3,$4,$5)",
        [credential.id, account.id, Buffer.from(credential.publicKey), credential.counter, credential.transports ?? null],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      if ((error as { code?: string }).code === "23505") {
        return staffJson({ error: "Esta chave já está cadastrada. Escolha outra chave de acesso." }, 409);
      }
      throw error;
    } finally {
      client.release();
    }
    return staffJson({ registered: true });
  }

  const result = await verifyAuthenticationResponse({
    ...check, credential: {
      id: key.id, publicKey: Uint8Array.from(key.public_key), counter: Number(key.counter), transports: key.transports ?? undefined,
    },
  }).catch(() => null);
  if (!result?.verified) return staffJson({ error: "A chave de acesso não foi confirmada." }, 403);
  await dbQuery("DELETE FROM mycar_staff_unlocks WHERE expires_at<=now()");
  const unlocked = await dbQuery(
    `WITH used_key AS (
       UPDATE mycar_staff_keys SET counter=$4
       WHERE id=$1 AND user_id=$2 AND counter=$3 RETURNING user_id
     )
     INSERT INTO mycar_staff_unlocks (session_id,user_id,expires_at)
     SELECT $5,user_id,now()+interval '15 minutes' FROM used_key
     ON CONFLICT (session_id) DO UPDATE SET expires_at=EXCLUDED.expires_at
     WHERE mycar_staff_unlocks.user_id=EXCLUDED.user_id RETURNING user_id`,
    [key.id, account.id, key.counter, result.authenticationInfo.newCounter, account.sessionId],
  );
  return unlocked.rowCount ? staffJson({ unlocked: true }) : staffJson({ error: "A chave mudou. Tente novamente." }, 409);
}
