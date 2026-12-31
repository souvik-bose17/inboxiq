import React, { useState as state, useEffect } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
export type Space = {
  id: string;
  title: string;
  role: "owner" | "editor" | "viewer";
  slot: number;
};
export const personal: Space = {
  id: "",
  title: "Personal",
  role: "owner",
  slot: 0,
};
type Member = { member: string; team: string; privilege: "editor" | "viewer" };
export function Spaces({
  db,
  owner,
  current,
  change,
}: {
  db: SupabaseClient;
  owner: string;
  current: Space;
  change: (s: Space) => void;
}) {
  const [teams, set] = state<Space[]>([]),
    [members, roster] = state<Member[]>([]),
    [title, name] = state(""),
    [member, who] = state(""),
    [role, grant] = state("viewer"),
    [note, msg] = state(""),
    [busy, wait] = state(false);
  const [next, select] = state(current.id);
  const mine = current.role === "owner";
  const ticket = React.useRef(0);
  async function refresh() {
    const n = ++ticket.current;
    const [a, b] = await Promise.all([
      db.from("iq_teams").select("id,owner,title,slot").order("title"),
      db.from("iq_members").select("team,member,privilege"),
    ]);
    if (n !== ticket.current) return;
    if (a.error || b.error) {
      msg("Cannot refresh access. Check your connection and retry.");
      return;
    }
    const list: Space[] = a.data.map((x) => ({
      id: x.id,
      title: x.title,
      slot: x.slot,
      role:
        x.owner === owner
          ? "owner"
          : b.data.find((m) => m.team === x.id && m.member === owner)
              ?.privilege || "viewer",
    }));
    set(list);
    roster(b.data.filter((m) => m.team === current.id));
    if (current.id) {
      const selected = list.find((x) => x.id === current.id);
      if (!selected) change(personal);
      else if (
        selected.title !== current.title ||
        selected.role !== current.role
      )
        change(selected);
    }
  }
  useEffect(() => {
    void refresh();
    const check = () => {
      void refresh();
    };
    window.addEventListener("focus", check);
    const timer = current.id ? setInterval(check, 60000) : undefined;
    return () => {
      ticket.current++;
      window.removeEventListener("focus", check);
      clearInterval(timer);
    };
  }, [current.id]);
  async function execute(op: string, id = "") {
    wait(true);
    msg("");
    try {
      const admin = db.from("iq_teams"),
        people = db.from("iq_members");
      if (op === "create") {
        const slot = Array.from({ length: 10 }, (_, i) => i + 1).find(
          (i) => !teams.some((t) => t.role === "owner" && t.slot === i),
        );
        if (!slot) return msg("You already own ten customer workspaces.");
        const { data, error } = await admin
          .insert({ slot, title: title.trim() })
          .select("id")
          .single();
        if (error) throw Error();
        select(data.id);
        name("");
        msg("Workspace created. Save your changes before switching.");
      } else if (op === "add") {
        if (
          member.trim() === owner ||
          !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(member.trim())
        )
          return msg("Enter another user's InboxIQ account ID.");
        if (
          !confirm(
            "Give " +
              member.trim() +
              " " +
              role +
              " access to all versions in " +
              current.title +
              "?",
          )
        )
          return;
        const { error } = await people.insert({
          team: current.id,
          member: member.trim(),
          privilege: role,
        });
        if (error)
          return msg("Could not add member. Check the ID and existing access.");
        who("");
        msg("Access granted. Ask the member to refresh their workspace list.");
      } else if (op === "remove" || op === "leave") {
        if (
          !confirm(
            op === "leave"
              ? "Leave this workspace and discard unsaved changes?"
              : "Remove this member’s access?",
          )
        )
          return;
        const { error } = await people
          .delete()
          .match({ team: current.id, member: id })
          .select("member")
          .single();
        if (error) throw Error();
        if (op === "leave") return change(personal);
        msg("Access removed.");
      } else if (op === "delete") {
        if (
          !confirm(
            "Permanently delete " +
              current.title +
              ", its versions and all memberships?",
          )
        )
          return;
        const { error } = await admin
          .delete()
          .eq("id", current.id)
          .select("id")
          .single();
        if (error) throw Error();
        return change(personal);
      } else if (op === "viewer" || op === "editor") {
        if (!confirm("Change " + id + " to " + op + "?")) return;
        const { error } = await people
          .update({ privilege: op })
          .match({ team: current.id, member: id })
          .select("member")
          .single();
        if (error) throw Error();
        msg("Role updated.");
      }
      await refresh();
    } catch {
      msg("Workspace request failed. Refresh access and retry.");
    } finally {
      wait(false);
    }
  }
  const target = [personal, ...teams].find((x) => x.id === next);
  return (
    <details className="vault space">
      <summary>
        Workspaces · {current.title} · {current.role}
      </summary>
      <p>
        Personal versions are private. Members can open every saved version of a
        shared workspace. Editors can add versions. Only owners manage members
        and delete versions.
      </p>
      <div className="row">
        <label>
          Choose workspace
          <select value={next} onChange={(e) => select(e.target.value)}>
            {[personal, ...teams].map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} · {t.role} {t.id.slice(0, 8)}
              </option>
            ))}
          </select>
        </label>
        <button
          className="primary"
          disabled={!target || target.id === current.id || busy}
          onClick={() => {
            if (
              target &&
              confirm(
                "Switch to " +
                  target.title +
                  "? Unsaved work, reports and inputs will be cleared.",
              )
            )
              change(target);
          }}
        >
          Switch workspace
        </button>
        <button disabled={busy} onClick={() => execute("refresh")}>
          Refresh access
        </button>
      </div>
      <div className="row">
        <label>
          New workspace name
          <input
            maxLength={60}
            value={title}
            onChange={(e) => name(e.target.value)}
          />
        </label>
        <button
          disabled={busy || !title.trim()}
          onClick={() => execute("create")}
        >
          Create workspace
        </button>
      </div>
      <p>
        Your account ID · <code>{owner}</code>
      </p>
      {current.id && mine && (
        <>
          <h3>Manage access · {current.title}</h3>
          <p>
            Ask a teammate for the account ID shown here after they sign in.
            Verify it before granting access. No invitation email is sent.
          </p>
          <div className="row">
            <label>
              Member account ID
              <input
                value={member}
                onChange={(e) => who(e.target.value.trim())}
              />
            </label>
            <label>
              Access
              <select value={role} onChange={(e) => grant(e.target.value)}>
                <option value="viewer">Viewer</option>
                <option value="editor">Editor</option>
              </select>
            </label>
            <button disabled={busy || !member} onClick={() => execute("add")}>
              Grant access
            </button>
          </div>
          {members.map((m) => (
            <p key={m.member}>
              {m.member} · {m.privilege}{" "}
              <button
                disabled={busy}
                onClick={() =>
                  execute(
                    m.privilege === "viewer" ? "editor" : "viewer",
                    m.member,
                  )
                }
              >
                {m.privilege === "viewer" ? "Make editor" : "Make viewer"}
              </button>{" "}
              <button
                disabled={busy}
                onClick={() => execute("remove", m.member)}
              >
                Remove access
              </button>
            </p>
          ))}
          <details>
            <summary>Delete workspace</summary>
            <button disabled={busy} onClick={() => execute("delete")}>
              Delete workspace and all versions
            </button>
          </details>
        </>
      )}
      {current.id && !mine && (
        <button disabled={busy} onClick={() => execute("leave", owner)}>
          Leave workspace
        </button>
      )}
      <p role="status">{note}</p>
    </details>
  );
}
