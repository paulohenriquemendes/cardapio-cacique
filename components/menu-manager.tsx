"use client";
import { useEffect, useState } from "react";
import catalog from "@/database/catalog.json";
import { photoClient } from "@/lib/photos";
import {
  allergenNames,
  loadMenu,
  initialPayload,
  type MenuPayload,
  type ManagedMenu,
  type PublishedMenu,
} from "@/lib/menu-data";
import { money, normalize } from "@/lib/format";
import type { Product, Menu } from "@/types";
import { Modal } from "./modal";

type History = {
  id: number;
  actor: string;
  action: string;
  created_at: string;
  note: string;
  before_payload: MenuPayload;
  after_payload: MenuPayload;
};
const products = catalog as Product[];
function PriceInput({
  value,
  onChange,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  label: string;
}) {
  const [text, setText] = useState(() =>
    Number.isFinite(value) ? (value / 100).toFixed(2).replace(".", ",") : "",
  );
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      value={text}
      onChange={(e) => {
        const next = e.target.value;
        setText(next);
        onChange(
          /^\d+(?:[.,]\d{0,2})?$/.test(next)
            ? Math.round(Number(next.replace(",", ".")) * 100)
            : NaN,
        );
      }}
    />
  );
}
function changes(a: MenuPayload, b: MenuPayload) {
  const out: string[] = [];
  if (a.price !== b.price)
    out.push(`Preço: ${money(a.price)} → ${money(b.price)}`);
  if (a.active !== b.active)
    out.push(b.active ? "Disponível no cardápio" : "Indisponível no cardápio");
  if (a.featured !== b.featured)
    out.push(
      b.featured
        ? "Incluído nas sugestões da casa"
        : "Retirado das sugestões da casa",
    );
  const before = [...a.source, ...a.review],
    after = [...b.source, ...b.review];
  for (const x of after)
    if (!before.includes(x)) out.push(`Adicionar alergênico: ${x}`);
  for (const x of before)
    if (!after.includes(x)) out.push(`Remover alergênico: ${x}`);
  for (const x of b.source)
    if (a.review.includes(x)) out.push(`Confirmado: ${x}`);
  for (const x of b.review)
    if (a.source.includes(x)) out.push(`A confirmar: ${x}`);
  const n = Object.keys(b.option_prices).filter(
    (k) => b.option_prices[k] !== a.option_prices[k],
  ).length;
  if (n) out.push(`${n} preço(s) de adicionais alterado(s)`);
  return out;
}
export function MenuManager() {
  const [rows, setRows] = useState<ManagedMenu[]>([]),
    [published, setPublished] = useState<PublishedMenu[]>([]);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [menu, setMenu] = useState<Menu>("REFEICOES"),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState<Product | null>(null),
    [draft, setDraft] = useState<MenuPayload | null>(null);
  const [version, setVersion] = useState(0),
    [note, setNote] = useState(""),
    [review, setReview] = useState(false),
    [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false),
    [history, setHistory] = useState<History[]>([]);
  async function refresh() {
    const [a, b] = await Promise.all([
      photoClient().from("menu_management").select("*"),
      loadMenu(),
    ]);
    if (a.error)
      throw new Error(
        "Não foi possível carregar o painel. Verifique a conexão e tente novamente.",
      );
    setRows(a.data);
    setPublished(b);
  }
  useEffect(() => {
    let active = true;
    refresh()
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const publicMap = new Map(published.map((x) => [x.product_id, x]));
  const managedMap = new Map(rows.map((x) => [x.product_id, x]));
  const list = products.filter((p) => {
    const pub = publicMap.get(p.id),
      m = managedMap.get(p.id);
    return (
      p.menu === menu &&
      normalize(`${p.name} ${p.code} ${p.category}`).includes(
        normalize(query),
      ) &&
      (filter === "all" ||
        (filter === "pending" && !pub?.reviewed) ||
        (filter === "reviewed" && pub?.reviewed) ||
        (filter === "featured" && pub?.payload.featured) ||
        (filter === "draft" &&
          m &&
          pub &&
          JSON.stringify(m.draft) !== JSON.stringify(pub.payload)))
    );
  });
  async function open(p: Product) {
    setError("");
    setNotice("");
    setHistory([]);
    setNote("");
    setReview(false);
    setPreview(false);
    const m = managedMap.get(p.id);
    if (!m) {
      setError(
        "Ficha ainda não disponível no banco de dados. Atualize o painel.",
      );
      return;
    }
    setVersion(m.version);
    setDraft(structuredClone(m.draft));
    setSelected(p);
    const h = await photoClient()
      .from("menu_history")
      .select("*")
      .eq("product_id", p.id)
      .order("created_at", { ascending: false })
      .limit(20);
    if (h.error) setError("Não foi possível carregar o histórico.");
    else setHistory(h.data);
  }
  async function save(publish: boolean) {
    if (!selected || !draft || busy) return;
    setBusy(true);
    setError("");
    try {
      const { error } = await photoClient().rpc("save_menu_item", {
        p_id: selected.id,
        p_payload: draft,
        p_version: version,
        p_publish: publish,
        p_review: publish && review,
        p_note: note,
      });
      if (error) throw new Error(error.message);
      setSelected(null);
      setPreview(false);
      setNotice(
        publish
          ? "Publicado. O cardápio atualiza ao abrir, voltar à janela ou em até 60 segundos."
          : "Rascunho salvo. O cardápio público permanece como estava.",
      );
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
      await refresh().catch(() => {});
    } finally {
      setBusy(false);
    }
  }
  const current = selected
    ? publicMap.get(selected.id)?.payload || initialPayload(selected)
    : null;
  const diff = current && draft ? changes(current, draft) : [];
  const removed =
    current && draft
      ? [...current.source, ...current.review].filter(
          (a) => ![...draft.source, ...draft.review].includes(a),
        )
      : [];
  const valid =
    !!draft &&
    Number.isSafeInteger(draft.price) &&
    draft.price >= 0 &&
    draft.price <= 10000000 &&
    Object.values(draft.option_prices).every(
      (v) => Number.isSafeInteger(v) && v >= 0 && v <= 10000000,
    ) &&
    (!removed.length || note.trim().length >= 5);
  const reviewedCount = products.filter(
    (p) => p.menu === menu && publicMap.get(p.id)?.reviewed,
  ).length;
  return (
    <main className="photo-admin menu-admin">
      <span className="eyebrow">GESTÃO DO CARDÁPIO</span>
      <h1>Preços e revisão da cozinha</h1>
      <p>
        Prepare alterações, confira a prévia e publique quando estiver pronto.
      </p>
      <div className="admin-summary">
        <div>
          <strong>{products.filter((p) => p.menu === menu).length}</strong>
          <span>produtos</span>
        </div>
        <div>
          <strong>{reviewedCount}</strong>
          <span>fichas conferidas</span>
        </div>
        <div>
          <strong>
            {products.filter((p) => p.menu === menu).length - reviewedCount}
          </strong>
          <span>aguardando revisão completa</span>
        </div>
      </div>
      <div className="photo-menu-tabs">
        {(["REFEICOES", "CAFE_DA_MANHA"] as Menu[]).map((m) => (
          <button
            key={m}
            className={menu === m ? "primary" : "secondary"}
            onClick={() => setMenu(m)}
          >
            {m === "REFEICOES" ? "Refeições" : "Café da manhã"}
          </button>
        ))}
      </div>
      <div className="filter-fields">
        <label className="field">
          Buscar produto
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nome, código ou categoria"
          />
        </label>
        <label className="field">
          Mostrar
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">Todos os produtos</option>
            <option value="pending">Revisão pendente</option>
            <option value="reviewed">Conferidos pela cozinha</option>
            <option value="draft">Com alterações em rascunho</option>
            <option value="featured">Sugestões da casa</option>
          </select>
        </label>
      </div>
      {error && !selected && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="save-notice" role="status">
          {notice}
        </p>
      )}
      <button
        className="secondary"
        disabled={loading || busy}
        onClick={() => {
          setLoading(true);
          setError("");
          void refresh()
            .catch((e) => setError(e.message))
            .finally(() => setLoading(false));
        }}
      >
        Atualizar painel
      </button>
      {loading ? (
        <p role="status">Carregando fichas…</p>
      ) : (
        <div className="admin-product-list">
          {list.map((p) => {
            const pub = publicMap.get(p.id),
              m = managedMap.get(p.id);
            const a = pub?.payload || initialPayload(p);
            return (
              <button
                key={p.id}
                className="admin-product-row"
                onClick={() => void open(p)}
                aria-label={`Editar ${p.name} código ${p.code || ""}`}
              >
                <span>
                  <small>
                    {p.category} · {p.code || "Sem código"} · {p.unit}
                  </small>
                  <strong>{p.name}</strong>
                  <small>
                    {pub?.reviewed
                      ? "Conferido pela cozinha"
                      : "Revisão pendente"}
                    {a.featured ? " · Sugestão da casa" : ""}
                    {!a.active ? " · Indisponível" : ""}
                    {m &&
                    pub &&
                    JSON.stringify(m.draft) !== JSON.stringify(pub.payload)
                      ? " · Rascunho"
                      : ""}
                  </small>
                </span>
                <b>{money(a.price)}</b>
                <span>Editar →</span>
              </button>
            );
          })}
          {!list.length && <p>Nenhum produto encontrado.</p>}
        </div>
      )}
      {selected && draft && current && (
        <Modal
          title={`Editar ${selected.name}`}
          onClose={() => {
            if (!busy) setSelected(null);
          }}
        >
          <div className="dialog-content editor-form">
            <span className="eyebrow">
              {selected.category} · CÓD. {selected.code}
            </span>
            <h2>{selected.name}</h2>
            <p>{selected.unit}</p>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            {preview ? (
              <>
                <h3>Conferir antes de publicar</h3>
                <p>
                  Preço no cardápio: <b>{money(draft.price)}</b>
                </p>
                <p>
                  Marcações:{" "}
                  {[...draft.source, ...draft.review].join(", ") ||
                    "Nenhuma marcação — não significa ausência de alergênicos"}
                </p>
                <ul className="change-list">
                  {diff.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
                {!diff.length && <p>Os valores e as marcações não mudaram.</p>}
                {review && (
                  <p>Esta publicação também concluirá a revisão da cozinha.</p>
                )}
                {note && (
                  <p>
                    <b>Observação:</b> {note}
                  </p>
                )}
                <div className="editor-actions">
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() => setPreview(false)}
                  >
                    Voltar e editar
                  </button>
                  <button
                    className="primary"
                    disabled={busy || !valid}
                    onClick={() => void save(true)}
                  >
                    {busy ? "Publicando…" : "Confirmar publicação"}
                  </button>
                </div>
              </>
            ) : (
              <>
                <label className="field">
                  Preço do produto (R$)
                  <PriceInput
                    label="Preço do produto (R$)"
                    value={draft.price}
                    onChange={(price) => setDraft({ ...draft, price })}
                  />
                </label>
                <label className="check-line">
                  <input
                    type="checkbox"
                    checked={draft.active}
                    onChange={(e) =>
                      setDraft({ ...draft, active: e.target.checked })
                    }
                  />
                  Disponível no cardápio
                </label>
                <label className="check-line">
                  <input
                    type="checkbox"
                    checked={draft.featured}
                    onChange={(e) =>
                      setDraft({ ...draft, featured: e.target.checked })
                    }
                  />
                  Sugestão da casa
                </label>
                <fieldset>
                  <legend>Alergênicos do produto</legend>
                  <p className="hint">
                    Mantenha “A confirmar” enquanto houver dúvida. Para remover
                    uma marcação, registre o motivo abaixo.
                  </p>
                  {allergenNames.map((a) => (
                    <label className="allergen-editor-row" key={a}>
                      <span>{a}</span>
                      <select
                        aria-label={`Marcação de ${a}`}
                        value={
                          draft.source.includes(a)
                            ? "source"
                            : draft.review.includes(a)
                              ? "review"
                              : "none"
                        }
                        onChange={(e) => {
                          const source = draft.source.filter((x) => x !== a),
                            review = draft.review.filter((x) => x !== a);
                          if (e.target.value === "source") source.push(a);
                          if (e.target.value === "review") review.push(a);
                          setDraft({ ...draft, source, review });
                          setReview(false);
                        }}
                      >
                        <option value="none">Sem marcação</option>
                        <option value="source">Identificado</option>
                        <option value="review">A confirmar</option>
                      </select>
                    </label>
                  ))}
                </fieldset>
                {selected.options.length > 0 && (
                  <details className="option-prices">
                    <summary>
                      Preços das opções e adicionais deste produto
                    </summary>
                    {selected.options.map((g) => (
                      <fieldset key={g.id}>
                        <legend>{g.name}</legend>
                        {g.values.map((v) => (
                          <label className="allergen-editor-row" key={v.id}>
                            <span>{v.name}</span>
                            <PriceInput
                              label={`Preço de ${v.name}`}
                              value={draft.option_prices[v.id]}
                              onChange={(price) =>
                                setDraft({
                                  ...draft,
                                  option_prices: {
                                    ...draft.option_prices,
                                    [v.id]: price,
                                  },
                                })
                              }
                            />
                          </label>
                        ))}
                      </fieldset>
                    ))}
                  </details>
                )}
                <label className="field">
                  Observação da revisão
                  <textarea
                    maxLength={1000}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Registre ingredientes conferidos e o motivo de eventuais remoções."
                  />
                </label>
                {!!removed.length && note.trim().length < 5 && (
                  <p className="error">
                    Informe o motivo da remoção de: {removed.join(", ")}.
                  </p>
                )}
                <label className="check-line review-confirm">
                  <input
                    type="checkbox"
                    checked={review}
                    disabled={draft.review.length > 0}
                    onChange={(e) => setReview(e.target.checked)}
                  />
                  Confirmo que a cozinha conferiu toda a ficha, incluindo
                  ingredientes e acompanhamentos.
                </label>
                {!!draft.review.length && (
                  <p className="hint">
                    Há alergênicos a confirmar. Você pode publicar as alterações
                    mantendo a revisão pendente.
                  </p>
                )}
                {publicMap.get(selected.id)?.reviewed && (
                  <p className="hint">
                    Última revisão: {managedMap.get(selected.id)?.reviewed_by} ·{" "}
                    {new Date(
                      publicMap.get(selected.id)!.reviewed_at!,
                    ).toLocaleString("pt-BR", {
                      timeZone: "America/Fortaleza",
                    })}
                  </p>
                )}
                <div className="editor-actions">
                  <button
                    className="secondary"
                    disabled={busy || !valid}
                    onClick={() => void save(false)}
                  >
                    {busy ? "Salvando…" : "Salvar rascunho"}
                  </button>
                  <button
                    className="primary"
                    disabled={busy || !valid}
                    onClick={() => setPreview(true)}
                  >
                    Revisar e publicar
                  </button>
                </div>
                <details className="editor-history">
                  <summary>Histórico de alterações ({history.length})</summary>
                  {history.map((h) => (
                    <section key={h.id}>
                      <strong>
                        {h.action === "REVISADO"
                          ? "Revisão concluída"
                          : h.action === "PUBLICADO"
                            ? "Publicação"
                            : "Rascunho"}
                      </strong>
                      <p>
                        {h.actor} ·{" "}
                        {new Date(h.created_at).toLocaleString("pt-BR", {
                          timeZone: "America/Fortaleza",
                        })}
                      </p>
                      <ul>
                        {changes(h.before_payload, h.after_payload).map((c) => (
                          <li key={c}>{c}</li>
                        ))}
                      </ul>
                      <p>{h.note}</p>
                    </section>
                  ))}
                  {!history.length && (
                    <p>Nenhuma edição registrada neste painel.</p>
                  )}
                </details>
              </>
            )}
          </div>
        </Modal>
      )}
    </main>
  );
}
