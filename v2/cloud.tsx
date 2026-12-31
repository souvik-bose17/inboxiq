import type { Space } from "./spaces";
import React, { useState as state, useEffect } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { type Row } from "./logic";
export function Cloud({
  db,
  owner,
  space,
  snapshot,
  restore,
  locked,
}: {
  db: SupabaseClient;
  owner: string;
  space: Space;
  snapshot: () => Row;
  restore: (r: Row) => void;
  locked: boolean;
}) {
  const [pending, ask] = state("");
  const [list, set] = state<Row[]>([]),
    [title, name] = state(""),
    [note, msg] = state(""),
    [busy, wait] = state(false),
    [stats, show] = state<Row[]>([]);
  async function run(op = "refresh", item?: Row) {
    if (!item) ask("");
    wait(true);
    msg("");
    try {
      const versions = () => db.from(space.id ? "iq_versions" : "workspaces");
      const where = space.id ? { team: space.id } : { owner };
      if (op === "save") {
        const slot = Array.from({ length: 10 }, (_, i) => i + 1).find(
          (n) => !list.some((x) => x.slot === n),
        );
        if (!slot) throw Error("All ten versions used. Remove one first.");
        if (
          space.id &&
          !confirm(
            "Share this version, including imported data, reports and drafts, with all members of " +
              space.title +
              "?",
          )
        )
          return;
        const payload = snapshot();
        if (new Blob([JSON.stringify(payload)]).size > 2800000)
          throw Error("Version too large. Use a smaller import.");
        const { error } = await versions().insert({
          ...(space.id ? { team: space.id } : {}),
          slot,
          title: title.trim(),
          payload,
        });
        if (error)
          throw Error(
            "Save failed. Refresh the list and check the size before retrying.",
          );
        name("");
        msg("Saved to " + space.title + ".");
      }
      if (item) {
        const match = { ...where, slot: item.slot, saved_at: item.saved_at };
        if (pending !== op + item.saved_at) {
          ask(op + item.saved_at);
          msg(
            op === "open"
              ? "Opening replaces unsaved changes. Select Confirm open to proceed."
              : "This deletes a saved version permanently. Select Confirm delete to proceed.",
          );
          return;
        }
        ask("");
        if (op === "open") {
          const { data, error } = await versions()
            .select("payload")
            .match(match)
            .single();
          if (error) throw Error("Could not open this version.");
          restore(data.payload);
          msg("Opened " + item.title + ". Save edits as a new version.");
        } else if (op === "remove") {
          const { error } = await versions()
            .delete()
            .match(match)
            .select("slot")
            .single();
          if (error) throw Error("Could not remove this version.");
          msg("Version deleted.");
        }
      }
      const [a, b] = await Promise.all([
        versions()
          .select("slot,title,saved_at")
          .match(where)
          .order("saved_at", { ascending: false }),
        space.id
          ? Promise.resolve({ data: [], error: null })
          : db
              .from("activity_daily")
              .select("*")
              .order("day", { ascending: false }),
      ]);
      if (a.error || b.error)
        throw Error("Unable to refresh. Check your connection.");
      set(a.data);
      show(b.data);
    } catch (e) {
      msg(e instanceof Error ? e.message : "Request failed");
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void run();
  }, []);
  const total = stats.reduce((s, x) => s + x.hits, 0);
  return (
    <details className="vault">
      <summary>Saved versions · {list.length}/10</summary>
      <p>
        {space.id
          ? "All members can read versions saved here, including imported campaigns,"
          : "Save a private copy including imported campaigns,"}
        pseudonymous audience rows, filters, brief, draft, recommendations,
        experiment notes, DNS findings and displayed provider reports. Use
        fictional or authorized data only. Up to 2.8 MB per version. Nothing
        saves automatically.
      </p>
      <div className="row">
        {space.role !== "viewer" ? (
          <>
            <label>
              Version name
              <input
                maxLength={80}
                value={title}
                onChange={(e) => name(e.target.value)}
              />
            </label>
            <button
              className="primary"
              disabled={busy || locked || !title.trim()}
              onClick={() => run("save")}
            >
              Save version
            </button>
          </>
        ) : (
          <p>Viewer · Open versions without saving changes.</p>
        )}
        <button disabled={busy} onClick={() => run()}>
          Refresh list
        </button>
      </div>
      <p role="status">{note}</p>
      {list.map((x) => (
        <p key={x.slot}>
          <b>{x.title}</b> · {new Date(x.saved_at).toLocaleString()}{" "}
          <button disabled={busy || locked} onClick={() => run("open", x)}>
            {pending === "open" + x.saved_at ? "Confirm open" : "Open"}
          </button>{" "}
          {space.role === "owner" && (
            <button disabled={busy} onClick={() => run("remove", x)}>
              {pending === "remove" + x.saved_at ? "Confirm delete" : "Delete"}
            </button>
          )}
        </p>
      ))}
      {!space.id && (
        <>
          <h3>My activity · last 30 days</h3>
          <p>
            {total} events · {new Set(stats.map((x) => x.day)).size} active days
            ·{" "}
            {stats
              .filter((x) => x.action === "Generated")
              .reduce((s, x) => s + x.hits, 0)}{" "}
            AI outputs. Enable sharing in Workspace settings to record future
            actions. Refresh to update.
          </p>
          {stats.length > 0 && (
            <details>
              <summary>Daily breakdown · UTC</summary>
              {stats.map((x) => (
                <p key={x.day + x.action}>
                  {x.day} · {x.action} · {x.hits}
                </p>
              ))}
            </details>
          )}
        </>
      )}{" "}
    </details>
  );
}
