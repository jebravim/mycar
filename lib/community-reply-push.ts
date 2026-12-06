import { sendNotification } from "web-push";
import { dbQuery } from "@/lib/db";
import { browserPushEndpoint } from "@/lib/push";
import { communityDiscussionUrl, type CommunityDiscussion } from "@/lib/community";

export async function sendCommunityReplyPush(recipientId: string, discussion: CommunityDiscussion) {
  const publicKey = process.env.PUSH_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.PUSH_VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return;

  const { rows } = await dbQuery<{ endpoint: string; p256dh: string; auth: string }>(
    `SELECT endpoint,p256dh,auth FROM push_subscriptions WHERE user_id=$1 AND community_replies
       AND NOT EXISTS (SELECT 1 FROM mycar_account_restrictions WHERE user_id=$1::text::uuid AND banned)`, [recipientId],
  );
  const url = communityDiscussionUrl(discussion);
  const payload = JSON.stringify({
    title: "Nova resposta no MyCar", body: "Toque para abrir a conversa na Comunidade.", url, tag: "mycar-reply-" + discussion.postId,
  });
  await Promise.allSettled(rows.map(async row => {
    const endpoint = browserPushEndpoint(row.endpoint);
    if (!endpoint) return;
    try {
      await sendNotification({ endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, payload, {
        vapidDetails: { subject: "https://mycar-br.vercel.app", publicKey, privateKey }, TTL: 43_200, timeout: 6_000,
      });
    } catch (error) {
      const status = error && typeof error === "object" && "statusCode" in error ? error.statusCode : 0;
      if (status === 404 || status === 410) {
        await dbQuery("DELETE FROM push_subscriptions WHERE endpoint=$1 AND user_id=$2 AND p256dh=$3 AND auth=$4",
          [endpoint, recipientId, row.p256dh, row.auth]);
      }
    }
  }));
}
