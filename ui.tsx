import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  PenLine,
  Files,
  CalendarDays,
  History,
  Users,
  Activity,
  Moon,
  Plus,
  Sun,
  Radio,
} from "lucide-react";
import "./style.css";
const session = fetch("/session").then((r) => r.json());
async function api(action: string, input: any = {}) {
  const res = await fetch("/local", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-session": (await session).key,
    },
    body: JSON.stringify({ action, input }),
  });
  if (!res.ok) throw Error();
  return res.json();
}
const pages = {
  Composer: PenLine,
  Drafts: Files,
  Calendar: CalendarDays,
  History,
  Accounts: Users,
  Activity,
};
const empty = {
  platform: "Bluesky",
  body: "",
  title: "",
  category: "",
  target: "",
};
const website = "https://woodenbowl000.github.io/quiver/";
const repo = "https://github.com/Woodenbowl000/quiver";
function App() {
  const [state, set] = useState<any>(),
    [page, go] = useState(location.hash ? "Accounts" : "Composer"),
    [d, edit] = useState<any>(empty),
    [id, select] = useState<string>(),
    [date, when] = useState(""),
    [review, show] = useState<any>(),
    [dark, theme] = useState(localStorage.theme === "dark"),
    [month, move] = useState(new Date()),
    [notice, msg] = useState("");
  const refresh = () => api("state").then(set);
  useEffect(() => {
    void refresh().catch(() => msg("Dashboard offline"));
    const timer = setInterval(
      () => refresh().catch(() => msg("Dashboard offline")),
      8000,
    );
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.theme = dark ? "dark" : "light";
  }, [dark]);
  async function act(fn: () => Promise<any>) {
    try {
      msg("");
      await fn();
      await refresh();
    } catch {
      msg("Action failed. Check credentials, post fields and current status.");
    }
  }
  if (!state)
    return <main className="p-10">{notice || "Opening workspace…"}</main>;
  const { posts, accounts, limits, active, events } = state;
  const p = d.platform;
  const account = (p: string) => accounts.find((a: any) => a.platform === p);
  const drafts = posts.filter((a: any) => a.state === "draft");
  const queued = posts.filter((a: any) =>
    ["pending", "scheduled"].includes(a.state),
  );
  function compose(data: any = empty, id?: string) {
    select(id);
    edit(data);
    when("");
    go("Composer");
  }
  function field(name: string, label: string) {
    return (
      <label>
        {label}
        <input
          value={d[name] || ""}
          onChange={(e) => edit({ ...d, [name]: e.target.value || undefined })}
        />
      </label>
    );
  }
  async function save() {
    const post = await api("save", { data: d, id });
    select(post.id);
    return post;
  }
  function preview(a: any) {
    return (
      <>
        <div className="row">
          <b>{a.platform}</b> {account(a.platform)?.handle}{" "}
          <small>
            {a.target} {a.category}
          </small>
        </div>
        {["Reddit", "GitHub Discussions", "DEV.to"].includes(a.platform) && (
          <h2 className="mt-4">{a.title}</h2>
        )}
        <pre className="my-4">{a.link || a.body}</pre>
        {a.media && <Photo id={a.media} />}
      </>
    );
  }
  function card(post: any) {
    const a = post.data;
    return (
      <article key={post.id}>
        <div className="row justify-between">
          <span className="tag">{post.state}</span>
          <small>
            {post.due
              ? new Date(post.due).toLocaleString()
              : new Date(post.created * 1000).toLocaleString()}
          </small>
        </div>
        <div className="mt-4">{preview(a)}</div>
        <div className="row">
          {post.state === "draft" && (
            <>
              <button onClick={() => compose(a, post.id)}>Edit</button>
              <button
                onClick={() => act(() => api("delete_draft", { id: post.id }))}
              >
                Delete
              </button>
            </>
          )}
          {post.state === "pending" && (
            <button
              className="primary"
              onClick={() =>
                show({ ...post, slot: account(post.data.platform)?.slot })
              }
            >
              Review
            </button>
          )}
          {["pending", "scheduled"].includes(post.state) && (
            <button
              onClick={() =>
                act(() => api("cancel_scheduled_post", { id: post.id }))
              }
            >
              Cancel request
            </button>
          )}
          {post.remote && <small>{post.remote}</small>}
          {post.remote && ["Mastodon", "DEV.to"].includes(a.platform) && (
            <button
              onClick={() =>
                act(async () =>
                  alert(
                    JSON.stringify(
                      await api("get_post_analytics", { id: post.id }),
                    ),
                  ),
                )
              }
            >
              Analytics
            </button>
          )}
        </div>
      </article>
    );
  }
  return (
    <div className="md:grid md:grid-cols-[230px_1fr] min-h-screen">
      <aside className="flex flex-col gap-2">
        <div className="row mb-7 text-xl font-bold">
          <span className="primary p-2 rounded-xl">
            <Layers />
          </span>
          PostFerry
        </div>
        <button
          className="primary justify-center mb-4"
          onClick={() => compose()}
        >
          <Plus />
          New post
        </button>
        {Object.entries(pages).map(([name, Icon]) => (
          <button
            key={name}
            className={page === name ? "selected" : ""}
            onClick={() => go(name)}
          >
            <Icon />
            {name}
            <span className="ml-auto">
              {name === "Drafts"
                ? drafts.length
                : name === "Calendar"
                  ? queued.length
                  : ""}
            </span>
          </button>
        ))}
        <button className="mt-auto" onClick={() => theme(!dark)}>
          {dark ? <Sun /> : <Moon />}
          {dark ? "Light" : "Dark"} theme
        </button>
        <small className="row px-3">
          <Radio />
          {active ? "MCP connected" : "MCP idle"}
        </small>
      </aside>
      <main className="p-5 lg:p-10 max-w-6xl w-full mx-auto min-w-0">
        <header className="row justify-between mb-7">
          <h1>{page}</h1>
          <button onClick={() => go("Accounts")}>
            <Users />
            {accounts.length} connected
          </button>
        </header>
        {notice && (
          <button role="alert" onClick={() => msg("")}>
            {notice} ×
          </button>
        )}
        {page === "Composer" && (
          <div className="grid lg:grid-cols-[1.35fr_1fr] gap-6 items-start">
            <article>
              <label>
                Platform
                <select
                  value={p}
                  onChange={(e) =>
                    edit({
                      ...empty,
                      platform: e.target.value,
                      body: d.body,
                      title: d.title,
                    })
                  }
                >
                  {Object.keys(limits).map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              {["Reddit", "DEV.to", "GitHub Discussions"].includes(p) &&
                field("title", "Title")}
              {(
                {
                  Reddit: "Subreddit without r/",
                  Telegram: "Chat ID or @channel",
                  Discord: "Channel ID",
                  "GitHub Discussions": "Repository node ID",
                } as any
              )[p] &&
                field(
                  "target",
                  (
                    {
                      Reddit: "Subreddit without r/",
                      Telegram: "Chat ID or @channel",
                      Discord: "Channel ID",
                      "GitHub Discussions": "Repository node ID",
                    } as any
                  )[p],
                )}
              {p === "GitHub Discussions" &&
                field("category", "Category node ID")}
              {p === "Reddit" && (
                <>
                  {field("category", "Flair ID (optional)")}
                  {field("link", "HTTPS link (replaces text on submission)")}
                  <button
                    onClick={() =>
                      act(async () =>
                        alert(
                          (
                            await api("get_subreddit_rules", {
                              community: d.target,
                            })
                          ).join("\n"),
                        ),
                      )
                    }
                  >
                    Community rules
                  </button>
                </>
              )}
              <label>
                Post
                <textarea
                  rows={8}
                  placeholder="What would you like to share?"
                  value={d.body}
                  onChange={(e) => edit({ ...d, body: e.target.value })}
                />
              </label>
              <div className="row justify-between">
                <small>
                  {d.body.length} / {limits[p]}
                </small>
                <button
                  onClick={() =>
                    compose({
                      ...empty,
                      platform: p,
                      title: "Introducing Quiver",
                      body:
                        "Quiver is an open-source Windows download manager with parallel downloads, crash recovery and a live segment map. Try it at " +
                        website +
                        " and share your feedback on GitHub " +
                        repo,
                    })
                  }
                >
                  Load Quiver example
                </button>
              </div>
              {["Discord", "Telegram"].includes(p) && (
                <label>
                  Image
                  <input
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file || file.size > 8000000)
                        return msg("Choose a file under 8 MB");
                      const reader = new FileReader();
                      reader.onload = () =>
                        act(async () =>
                          edit({
                            ...d,
                            ...(await api("upload_media", {
                              base64: String(reader.result).split(",")[1],
                            })),
                          }),
                        );
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
              )}
              {d.media && (
                <button onClick={() => edit({ ...d, media: undefined })}>
                  Remove image
                </button>
              )}
              {p !== "X" && (
                <label>
                  Local delivery time · optional
                  <input
                    type="datetime-local"
                    value={date}
                    onChange={(e) => when(e.target.value)}
                  />
                </label>
              )}
              <div className="row">
                <button
                  onClick={() =>
                    act(async () => {
                      await save();
                      go("Drafts");
                    })
                  }
                >
                  Save draft
                </button>
                {p !== "X" && (
                  <button
                    className="primary"
                    onClick={() =>
                      act(async () => {
                        const post = await save();
                        const next = await api(
                          date ? "schedule_post" : "publish_post",
                          {
                            id: post.id,
                            ...(date
                              ? { at: new Date(date).toISOString() }
                              : {}),
                          },
                        );
                        compose();
                        go("Calendar");
                        show({ ...next, slot: account(p)?.slot });
                      })
                    }
                  >
                    Review {date ? "schedule" : "post"}
                  </button>
                )}
                {["Reddit", "X"].includes(p) && (
                  <button
                    onClick={() =>
                      act(async () => {
                        if (p === "Reddit" && !/^\w{2,21}$/.test(d.target))
                          return msg("Enter a subreddit");
                        await save();
                        const url =
                          p === "X"
                            ? "https://twitter.com/intent/tweet?" +
                              new URLSearchParams({ text: d.body })
                            : "https://www.reddit.com/r/" +
                              d.target +
                              "/submit?" +
                              new URLSearchParams({
                                title: d.title,
                                ...(d.link
                                  ? { url: d.link }
                                  : { text: d.body, selftext: "true" }),
                              });
                        window.open(url, "_blank", "noopener,noreferrer");
                      })
                    }
                  >
                    Open {p} composer
                  </button>
                )}
              </div>
            </article>
            <section>
              <h2>Post preview</h2>
              <article>
                {preview(d)}
                <small>
                  {p === "X"
                    ? "Manual publishing"
                    : account(p)?.handle || "Account disconnected"}
                </small>
              </article>
              <h2 className="mt-7">Awaiting approval</h2>
              {queued.filter((a: any) => a.state === "pending").map(card)}
              {!queued.some((a: any) => a.state === "pending") && (
                <small>No pending requests</small>
              )}
            </section>
          </div>
        )}
        {page === "Accounts" && (
          <div className="grid lg:grid-cols-2 gap-4">
            {Object.keys(limits).map((k) => (
              <article key={k}>
                <h2>{k}</h2>
                {account(k) ? (
                  <div className="row">
                    {account(k).handle}
                    <button
                      onClick={() =>
                        act(async () =>
                          msg(
                            (await api("check_connection", { platform: k }))
                              .verified
                              ? "Verified"
                              : "Verification failed",
                          ),
                        )
                      }
                    >
                      Verify
                    </button>
                    <button
                      onClick={() =>
                        act(() => api("disconnect_account", { platform: k }))
                      }
                    >
                      Disconnect
                    </button>
                  </div>
                ) : k === "X" ? (
                  "Manual composer"
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const form = e.currentTarget;
                      const values = Object.fromEntries(new FormData(form));
                      form.reset();
                      act(async () => {
                        const r = await api("connect", {
                          platform: k,
                          handle: "",
                          client: "",
                          ...values,
                        });
                        if (r.url) location.assign(r.url);
                      });
                    }}
                  >
                    {k === "Reddit" ? (
                      <label>
                        Approved OAuth client ID
                        <input name="client" required />
                      </label>
                    ) : (
                      <label>
                        {k === "Bluesky" ? "Handle" : "Account label"}
                        <input name="handle" required />
                      </label>
                    )}
                    <label>
                      {(
                        {
                          Reddit: "OAuth secret",
                          Bluesky: "App password",
                          Discord: "Bot token",
                          Telegram: "Bot token",
                          "DEV.to": "API key",
                        } as any
                      )[k] || "Access token"}
                      <input
                        type="password"
                        name="secret"
                        autoComplete="off"
                        required
                      />
                    </label>
                    <button className="primary">Connect</button>
                  </form>
                )}
              </article>
            ))}
          </div>
        )}
        {page === "Calendar" && (
          <article className="mb-6">
            <div className="row justify-between">
              <button
                onClick={() =>
                  move(new Date(month.getFullYear(), month.getMonth() - 1, 1))
                }
              >
                ←
              </button>
              <b>
                {month.toLocaleString("en", { month: "long", year: "numeric" })}
              </b>
              <button
                onClick={() =>
                  move(new Date(month.getFullYear(), month.getMonth() + 1, 1))
                }
              >
                →
              </button>
            </div>
            <div className="grid grid-cols-7">
              {"SMTWTFS".split("").map((v, i) => (
                <small key={i}>{v}</small>
              ))}
              {Array.from({ length: 42 }, (_, i) => {
                const day = new Date(
                  month.getFullYear(),
                  month.getMonth(),
                  1 -
                    new Date(
                      month.getFullYear(),
                      month.getMonth(),
                      1,
                    ).getDay() +
                    i,
                );
                return (
                  <div key={i} className="border-t border-gray-400/30 py-3">
                    {day.getMonth() === month.getMonth() && (
                      <>
                        {day.getDate()}
                        {queued
                          .filter(
                            (a: any) =>
                              new Date(a.due).toDateString() ===
                              day.toDateString(),
                          )
                          .map((a: any) => (
                            <div key={a.id} className="tag">
                              {a.data.platform}
                            </div>
                          ))}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </article>
        )}
        {page === "Activity" ? (
          <article>
            {events.map((e: any, i: number) => (
              <div key={i} className="row py-2">
                <small>{new Date(e.time * 1000).toLocaleString()}</small>
                {e.action}
                <small>{e.id}</small>
              </div>
            ))}
          </article>
        ) : (
          ["Drafts", "History", "Calendar"].includes(page) && (
            <div className="grid gap-4">
              {(page === "Drafts"
                ? drafts
                : page === "Calendar"
                  ? queued
                  : posts.filter(
                      (a: any) =>
                        !["pending", "scheduled", "draft"].includes(a.state),
                    )
              ).map(card)}
              {!(
                page === "Drafts"
                  ? drafts
                  : page === "Calendar"
                    ? queued
                    : posts.filter(
                        (a: any) =>
                          !["pending", "scheduled", "draft"].includes(a.state),
                      )
              ).length && <small>No posts here yet</small>}
            </div>
          )
        )}
        {review && (
          <dialog
            ref={(el) => {
              if (el && !el.open) el.showModal();
            }}
            onCancel={() => show(null)}
          >
            <h2>Confirm publication</h2>
            {preview(review.data)}
            <p>{new Date(review.due).toLocaleString()}</p>
            <button onClick={() => show(null)}>Close</button>
            {review.slot &&
            review.slot === account(review.data.platform)?.slot ? (
              <button
                className="primary"
                onClick={() =>
                  act(async () => {
                    await api("approve", review);
                    show(null);
                  })
                }
              >
                Approve delivery
              </button>
            ) : (
              <p>Connect this account first.</p>
            )}
          </dialog>
        )}
      </main>
    </div>
  );
}
function Photo({ id }: { id: string }) {
  const [image, set] = useState("");
  useEffect(() => {
    api("image", id)
      .then(set)
      .catch(() => set(""));
  }, [id]);
  return image ? (
    <img alt="Attached image" src={"data:image/png;base64," + image} />
  ) : (
    <span>Loading attachment…</span>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
