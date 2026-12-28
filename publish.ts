export function facets(body: string) {
  const links = [];
  for (const match of body.matchAll(/https?:\/\/[^\s<>"']+/gu)) {
    const uri = match[0].replace(/[.,!?;]+$/, "");
    if (!URL.canParse(uri)) continue;
    const byteStart = Buffer.byteLength(body.slice(0, match.index));
    links.push({
      index: { byteStart, byteEnd: byteStart + Buffer.byteLength(uri) },
      features: [{ $type: "app.bsky.richtext.facet#link", uri }],
    });
  }
  return links;
}
import { limits, type Draft, type Store } from "./core.ts";
import { api, credentials, type Platform } from "./auth.ts";
const mast = "https://mastodon.social/api/v1";
const dev = "https://dev.to/api";
const discord = "https://discord.com/api/v10";
const bsky = "https://bsky.social/xrpc/";
const reddit = "https://oauth.reddit.com";
const telegram = (key: string) => "https://api.telegram.org/bot" + key + "/";
export function validate(d: Draft) {
  const { platform: p, body, title, target, category, media, link } = d;
  if (body.length > (media && p === "Telegram" ? 1024 : limits[p]))
    throw Error("Over length limit");
  if (media && !["Discord", "Telegram"].includes(p))
    throw Error("Unsupported attachment");
  if (link && p !== "Reddit") throw Error("Include URL in body");
  if (["Reddit", "DEV.to", "GitHub Discussions"].includes(p) && !title.trim())
    throw Error("Title required");
  if (p === "Reddit" && !/^\w{2,21}$/.test(target))
    throw Error("Subreddit required");
  if (p === "Discord" && !/^\d{15,22}$/.test(target))
    throw Error("Channel ID required");
  if (p === "Telegram" && !/^(-?\d+|@\w+)$/.test(target))
    throw Error("Chat required");
  if (p === "GitHub Discussions" && (!target || !category))
    throw Error("Repository and category IDs required");
  if (p === "X") throw Error("Manual only");
}
export async function read(
  s: Store,
  p: Platform,
  remote?: string,
  community?: string,
) {
  const { token } = await credentials(s, p);
  const bearer = { Authorization: "Bearer " + token };
  switch (p) {
    case "DEV.to": {
      const a = await api(
        dev + (remote ? "/articles/" + remote : "/users/me"),
        { "api-key": token, accept: "application/vnd.forem.api-v1+json" },
      );
      return remote
        ? { comments: a.comments_count, reactions: a.public_reactions_count }
        : !!a.id;
    }
    case "Discord":
      return !!(
        await api(discord + "/users/@me", { Authorization: "Bot " + token })
      ).id;
    case "Telegram":
      return !!(await api(telegram(token) + "getMe")).ok;
    case "GitHub Discussions":
      return !!(await api("https://api.github.com/user", bearer)).id;
    case "Mastodon": {
      const a = await api(
        mast +
          (remote ? "/statuses/" + remote : "/accounts/verify_credentials"),
        bearer,
      );
      return remote
        ? {
            boosts: a.reblogs_count,
            favourites: a.favourites_count,
            replies: a.replies_count,
          }
        : !!a.id;
    }
    case "Reddit":
      return community
        ? (
            await api(
              reddit + "/r/" + encodeURIComponent(community) + "/about/rules",
              bearer,
            )
          ).rules.map((r: any) => String(r.short_name).slice(0, 200))
        : !!(await api(reddit + "/api/v1/me", bearer)).id;
    case "Bluesky":
      return !!(
        await api(
          bsky + "com.atproto.server.createSession",
          {},
          { identifier: (await credentials(s, p)).handle, password: token },
        )
      ).did;
    default:
      throw Error();
  }
}
export async function send(s: Store, d: Draft, id: string) {
  const { platform: p, target, category, title, body, media, link } = d;
  validate(d);
  const { token, handle, slot } = await credentials(s, p);
  const bearer = { Authorization: "Bearer " + token };
  const form = new FormData();
  if (media)
    form.append(
      p === "Discord" ? "files[0]" : "photo",
      new Blob([s.rows("select image from media where id=?", media)[0].image], {
        type: "image/png",
      }),
      "photo.png",
    );
  let remote;
  switch (p) {
    case "DEV.to":
      remote = (
        await api(
          dev + "/articles",
          { "api-key": token, accept: "application/vnd.forem.api-v1+json" },
          { article: { title, body_markdown: body, published: true } },
        )
      ).id;
      break;
    case "Mastodon":
      remote = (
        await api(
          mast + "/statuses",
          { ...bearer, "Idempotency-Key": id },
          { status: body, visibility: "public" },
        )
      ).id;
      break;
    case "Discord": {
      const payload = {
        content: body,
        allowed_mentions: { parse: [] },
        nonce: id.replaceAll("-", "").slice(0, 24),
        enforce_nonce: true,
      };
      form.append("payload_json", JSON.stringify(payload));
      remote = (
        await api(
          discord + "/channels/" + target + "/messages",
          { Authorization: "Bot " + token },
          media ? form : payload,
        )
      ).id;
      break;
    }
    case "Telegram": {
      form.append("chat_id", target);
      form.append("caption", body);
      remote = (
        await api(
          telegram(token) + (media ? "sendPhoto" : "sendMessage"),
          {},
          media ? form : { chat_id: target, text: body },
        )
      ).result.message_id;
      break;
    }
    case "GitHub Discussions":
      remote = (
        await api("https://api.github.com/graphql", bearer, {
          query:
            "mutation($input:CreateDiscussionInput!){createDiscussion(input:$input){discussion{id}}}",
          variables: {
            input: { repositoryId: target, categoryId: category, title, body },
          },
        })
      ).data.createDiscussion.discussion.id;
      break;
    case "Bluesky": {
      const session = await api(
        bsky + "com.atproto.server.createSession",
        {},
        { identifier: handle, password: token },
      );
      if (!s.rows("select slot from accounts where slot=?", slot).length)
        throw Error();
      remote = (
        await api(
          bsky + "com.atproto.repo.createRecord",
          { Authorization: "Bearer " + session.accessJwt },
          {
            repo: session.did,
            collection: "app.bsky.feed.post",
            record: {
              $type: "app.bsky.feed.post",
              text: body,
              facets: facets(body),
              createdAt: new Date().toISOString(),
            },
          },
        )
      ).uri;
      break;
    }
    case "Reddit": {
      const result = await api(
        reddit + "/api/submit",
        bearer,
        new URLSearchParams({
          api_type: "json",
          sr: target,
          title,
          resubmit: "false",
          kind: link ? "link" : "self",
          ...(link ? { url: link } : { text: body }),
          ...(category ? { flair_id: category } : {}),
        }),
      );
      remote = result.json.data.name;
      break;
    }
  }
  if (!remote) throw Error();
  return String(remote);
}
export async function tick(s: Store, publish = send) {
  const next = s.rows(
    "select id,json_extract(data,'$.platform') p from posts where state='scheduled' and due<=? and not exists(select 1 from throttle where name=json_extract(posts.data,'$.platform') and until>?) order by due limit 1",
    Date.now(),
    Date.now(),
  )[0];
  if (!next) return;
  const { id, p } = next;
  const now = Date.now();
  if (
    s.rows("select name from throttle where name=? and until>?", p, now).length
  )
    return;
  let d;
  try {
    d = s.claim(id);
  } catch {
    s.run(
      "update posts set state='duplicate' where id=? and state='scheduled'",
      id,
    );
    return;
  }
  s.run(
    "insert or replace into throttle values(?,?)",
    p,
    now + (p === "Reddit" ? 600000 : 15000),
  );
  try {
    const remote = await publish(s, d, id);
    s.run("update posts set state='published',remote=? where id=?", remote, id);
  } catch (error) {
    const limited = error instanceof Error && error.message === "HTTP 429";
    if (limited)
      s.run("update throttle set until=? where name=?", now + 3600000, p);
    s.run(
      "update posts set state=? where id=?",
      limited ? "limited" : "uncertain",
      id,
    );
  }
  s.run(
    "insert into events select unixepoch(),state,id from posts where id=?",
    id,
  );
}
