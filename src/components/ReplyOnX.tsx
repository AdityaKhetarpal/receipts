// A "Reply on X" button: opens X's post composer, as a reply to the checked post
// when we know its id, with the counts and a link to the full result.
import type { CheckBundle } from "@/lib/claims/types";

export function replyText(bundle: CheckBundle): string {
  const { counts } = bundle;
  const when = bundle.post.postedAt ? "at the time it was posted" : "today";
  return `I checked this post's claims against CoinGecko data ${when}: ${counts.true} true, ${counts.false} false, ${counts.cant_check} can't be checked. Each claim with its source:`;
}

export function ReplyOnX({ bundle, shareUrl }: { bundle: CheckBundle; shareUrl: string }) {
  const q = new URLSearchParams({ text: replyText(bundle), url: shareUrl });
  if (bundle.post.postId) q.set("in_reply_to", bundle.post.postId);
  return (
    <a className="btn" href={`https://x.com/intent/post?${q.toString()}`} target="_blank" rel="noreferrer">
      Reply on X with this check
    </a>
  );
}
