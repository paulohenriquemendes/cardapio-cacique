import assert from "node:assert/strict";
import fs from "node:fs";
import { parseEnv } from "node:util";
import { createClient } from "@supabase/supabase-js";
const env = parseEnv(fs.readFileSync(".env.local", "utf8"));
const client = () =>
  createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
const anon = client(),
  editor = client();
const credentials = JSON.parse(
  fs.readFileSync(".local/photo-admin.json", "utf8"),
);
const login = await editor.auth.signInWithPassword(credentials);
assert.equal(login.error, null);
const id = "fb194187-dead-5aa8-9786-dc6187fc03a2";
const pub = await anon.from("menu_public").select("*");
assert.equal(pub.error, null);
assert.equal(pub.data.length, 429);
const original = pub.data.find((x) => x.product_id === id);
assert.ok(original);
for (const table of ["menu_management", "menu_history"]) {
  const r = await anon.from(table).select("*");
  assert.ok(r.error || r.data.length === 0, "private " + table);
}
const denied = await anon
  .from("menu_public")
  .update({ reviewed: true })
  .eq("product_id", id);
assert.ok(denied.error);
let m = (
  await editor.from("menu_management").select("*").eq("product_id", id).single()
).data;
assert.ok(m);
assert.deepEqual(m.draft, original.payload, "Do not run over a pending kitchen draft");
const call = (payload, version, publish = false) =>
  editor.rpc("save_menu_item", {
    p_id: id,
    p_payload: payload,
    p_version: version,
    p_publish: publish,
    p_review: false,
    p_note: "Teste técnico do painel; valores originais preservados.",
  });
const guest = await anon.rpc("save_menu_item", {
  p_id: id,
  p_payload: original.payload,
  p_version: m.version,
});
assert.ok(guest.error);
assert.ok((await call(original.payload, null)).error, "version is required");
assert.ok((await call(original.payload, m.version, null)).error, "publish flag is required");
for (const invalid of [
  { ...original.payload, price: -1 },
  { ...original.payload, source: ["INVÁLIDO"] },
  { ...original.payload, option_prices: { fake: 100 } },
]) {
  const r = await call(invalid, m.version);
  assert.ok(r.error);
}
const changed = { ...m.draft, price: m.draft.price + 1 };
try {
  const draft = await call(changed, m.version);
  assert.equal(draft.error, null);
  m.version = draft.data;
  const unchanged = await anon
    .from("menu_public")
    .select("payload")
    .eq("product_id", id)
    .single();
  assert.deepEqual(unchanged.data.payload, original.payload);
  const stale = await call(changed, m.version - 1);
  assert.match(stale.error.message, /Outra pessoa/);
  const publish = await call(original.payload, m.version, true);
  assert.equal(publish.error, null);
  m.version = publish.data;
  const persisted = await anon
    .from("menu_public")
    .select("*")
    .eq("product_id", id)
    .single();
  assert.deepEqual(persisted.data, original);
  const history = await editor
    .from("menu_history")
    .select("action,actor")
    .eq("product_id", id)
    .order("created_at", { ascending: false })
    .limit(2);
  assert.equal(history.error, null);
  assert.deepEqual(
    history.data.map((x) => x.action),
    ["PUBLICADO", "RASCUNHO"],
  );
  assert.ok(history.data.every((x) => x.actor));
  console.log(
    "PASS: 429 public records; anonymous write/private read blocked; invalid payloads rejected; draft isolated; optimistic concurrency; publish and audit verified; original values restored.",
  );
} finally {
  const latest = await editor
    .from("menu_management")
    .select("*")
    .eq("product_id", id)
    .single();
  if (
    latest.data &&
    latest.data.version === m.version &&
    JSON.stringify(latest.data.draft) !== JSON.stringify(original.payload)
  )
    assert.equal(
      (await call(original.payload, latest.data.version)).error,
      null,
    );
  await editor.auth.signOut();
}
