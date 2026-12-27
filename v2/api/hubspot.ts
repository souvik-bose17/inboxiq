import { createClient } from "@supabase/supabase-js";
export async function counts(key: string) {
  const summary: Record<string, number> = {};
  const signal = AbortSignal.timeout(12000);
  for (const stage of ["all", "lead", "customer"]) {
    const response = await fetch(
      "https://api.hubapi.com/crm/v3/objects/contacts/search",
      {
        method: "POST",
        redirect: "error",
        signal,
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          limit: 1,
          properties: ["hs_object_id"],
          filterGroups:
            stage === "all"
              ? []
              : [
                  {
                    filters: [
                      {
                        propertyName: "lifecyclestage",
                        operator: "EQ",
                        value: stage,
                      },
                    ],
                  },
                ],
        }),
      },
    );
    if (!response.ok)
      throw new Error(
        [401, 403].includes(response.status)
          ? "denied"
          : response.status === 429
            ? "limited"
            : "unavailable",
      );
    const { total } = await response.json();
    if (!Number.isSafeInteger(total) || total < 0) throw Error("invalid");
    summary[stage] = total;
  }
  return summary;
}
export default async function handler(req: any, res: any) {
  res.setHeader("Cache-Control", "private, no-store");
  const fail = (n: number) =>
    res.status(n).json({ error: "Report unavailable" });
  if (req.method !== "POST") return fail(405);
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return fail(401);
  const key = req.body?.key;
  if (
    typeof key !== "string" ||
    !/^\S{16,2048}$/.test(key) ||
    !req.headers["content-type"]?.startsWith("application/json")
  )
    return fail(400);
  try {
    const db = createClient(
      process.env.VITE_SUPABASE_URL!,
      process.env.VITE_SUPABASE_ANON_KEY!,
      { global: { headers: { Authorization: "Bearer " + token } } },
    );
    if (!(await db.auth.getUser(token)).data.user) return fail(401);
    const team = req.body.team ?? "";
    if (team !== "") {
      if (typeof team !== "string" || !/^[0-9a-f-]{36}$/i.test(team))
        return fail(400);
      const access = await db
        .from("iq_teams")
        .select("id")
        .eq("id", team)
        .maybeSingle();
      if (access.error || !access.data) return fail(403);
    }

    return res.status(200).json(await counts(key));
  } catch (e) {
    return fail(
      e instanceof Error && e.message === "denied"
        ? 403
        : e instanceof Error && e.message === "limited"
          ? 429
          : 502,
    );
  }
}
