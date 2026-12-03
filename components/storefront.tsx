"use client";
import Link from "next/link";
import { ProductVisual } from "./product-visual";
import { AllergenLegend, ProductAllergens, AllergenContext } from "./allergens";
import { allergenNames } from "@/lib/menu-data";
import { useMemo, useState, useEffect, useContext } from "react";
import {
  ArrowRight,
  ArrowLeft,
  Search,
  ShoppingBag,
  MapPin,
  Coffee,
  UtensilsCrossed,
  Plus,
  Minus,
  Trash2,
  SlidersHorizontal,
} from "lucide-react";
import { CartItem, Menu, Product } from "@/types";
import { money, normalize, menuName } from "@/lib/format";
import { useCart } from "@/hooks/use-cart";
import { Brand } from "./brand";
import { Modal } from "./modal";
import { ProductDetail } from "./product-detail";
const mealCategories = [
  "Entradas",
  "Saladas",
  "Menu sertanejo",
  "Seleção premium do chef",
  "Pratos executivos",
  "Menu clássico",
  "Carnes na brasa",
  "Carnes / porções",
  "Porções",
  "Sucos",
  "Vitaminas",
  "Sobremesas da casa",
  "Bolo fatia",
  "Bolo inteiro",
  "Refrigerantes",
  "Bebidas",
  "Água",
  "Energéticos",
  "Cervejas",
  "Whisky garrafa",
  "Whisky dose",
  "Aperitivos",
  "Aguardente",
];
const cafeCategories = [
  "Café regional",
  "Porções",
  "Café da casa",
  "Cafés especiais",
  "Tapiocas",
  "Tapiocas doces",
  "Crepiocas e crepes",
  "Adicionais",
  "Massa salgada",
  "Sanduíches",
  ...mealCategories.slice(9),
];
export function Storefront({
  products,
  tables,
  table,
  menu,
  demoMode,
}: {
  products: Product[];
  tables: string[];
  table?: string;
  menu?: Menu;
  demoMode: boolean;
}) {
  const { items, setItems, note, setNote } = useCart(table);
  const allergens = useContext(AllergenContext);
  const [maxPrice, setMaxPrice] = useState("");
  const [sort, setSort] = useState("original");
  const [excluded, setExcluded] = useState<string[]>([]);
  const [reviewedOnly, setReviewedOnly] = useState(false);
  const [compact, setCompact] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  function clearFilters() {
    setQuery("");
    setCategory("Todos");
    setMaxPrice("");
    setSort("original");
    setExcluded([]);
    setReviewedOnly(false);
  }
  const [query, setQuery] = useState(""),
    [category, setCategory] = useState("Todos"),
    [detail, setDetail] = useState<{
      product: Product;
      item?: CartItem;
    } | null>(null),
    [cart, setCart] = useState(false),
    [chooseTable, setChooseTable] = useState(false),
    [tableConfirmed, setTableConfirmed] = useState(false),
    [customerName, setCustomerName] = useState(""),
    [comandaTable, setComandaTable] = useState<string | null>(null),
    [showComanda, setShowComanda] = useState(false);
  useEffect(() => {
    const confirmed =
      !!table && sessionStorage.getItem("cacique-confirmed-table") === table;
    setTableConfirmed(confirmed);
    setChooseTable(false);
  }, [table]);
  useEffect(() => {
    if (items.length === 0) {
      setCustomerName("");
      setComandaTable(null);
    }
  }, [items.length]);
  const selectedComandaTable = comandaTable ?? (tableConfirmed ? table : "");
  const base = table ? `/mesa/${table}` : "";
  const link = (m: Menu) =>
    `${base}/${m === "CAFE_DA_MANHA" ? "cafe-da-manha" : "refeicoes"}`;
  const available = products.filter((p) => p.active && p.menu === menu);
  const categories = [
    ...new Set([
      ...(menu === "REFEICOES" ? mealCategories : cafeCategories),
      ...available.map((p) => p.category),
    ]),
  ].filter((c) => available.some((p) => p.category === c));
  const visible = useMemo(
    () =>
      available
        .filter(
          (p) =>
            (category === "Todos" || p.category === category) &&
            (!maxPrice ||
              p.price <= Number(maxPrice.replace(",", ".")) * 100) &&
            (!reviewedOnly || allergens[p.id]?.reviewed) &&
            !excluded.some((a) =>
              [
                ...(allergens[p.id]?.source || []),
                ...(allergens[p.id]?.review || []),
              ].includes(a),
            ) &&
            normalize(
              `${p.name} ${p.code || ""} ${p.category} ${p.description}`,
            ).includes(normalize(query)),
        )
        .sort((a, b) =>
          sort === "low"
            ? a.price - b.price
            : sort === "high"
              ? b.price - a.price
              : sort === "name"
                ? a.name.localeCompare(b.name, "pt-BR")
                : a.sort_order - b.sort_order,
        ),
    [
      available,
      query,
      category,
      maxPrice,
      sort,
      excluded,
      reviewedOnly,
      allergens,
    ],
  );
  const invalidItems = items.some((item) => {
    const p = products.find((p) => p.id === item.productId);
    return (
      !p?.active ||
      item.options.some(
        (id) => !p.options.some((g) => g.values.some((v) => v.id === id)),
      ) ||
      p.options.some((g) => {
        const n = g.values.filter((v) => item.options.includes(v.id)).length;
        return n < g.min || n > g.max;
      })
    );
  });
  const getPrice = (i: CartItem) => {
    const p = products.find((p) => p.id === i.productId);
    return p
      ? (p.price +
          p.options
            .flatMap((g) => g.values)
            .filter((v) => i.options.includes(v.id))
            .reduce((s, v) => s + v.price, 0)) *
          i.quantity
      : 0;
  };
  const total = items.reduce((s, i) => s + getPrice(i), 0),
    count = items.reduce((s, i) => s + i.quantity, 0);
  function update(next: CartItem[]) {
    setItems(next);
  }
  return (
    <>
      <header className="site-header">
        <div className="header-content">
          <Brand href={base || "/"} />
          <nav className="header-nav">
            <span className="heritage">História, tradição e muito sabor.</span>
            <button
              className="table-button"
              onClick={() => setChooseTable(true)}
            >
              <MapPin size={16} />
              {table && tableConfirmed ? `Mesa ${table}` : "Escolher mesa"}
            </button>
            {items.length > 0 && (
              <button
                className="icon-button header-bag"
                aria-label="Abrir pedido"
                onClick={() => setCart(true)}
              >
                <ShoppingBag size={20} />
                <b>{count}</b>
              </button>
            )}
          </nav>
        </div>
      </header>
      {demoMode && (
        <div className="demo-banner">
          Demonstração local · mesas 01–20 ilustrativas
        </div>
      )}
      <div className="demo-banner">
        Cardápio para consulta · pedidos feitos presencialmente com o garçom.
      </div>
      {!menu ? (
        <main className="home">
          <section className="welcome">
            <span className="eyebrow ornament">BEM-VINDO À NOSSA MESA</span>
            <h1>
              O sabor da nossa terra.
              <br />
              <i>O carinho de sempre.</i>
            </h1>
            <p>
              Da primeira xícara à refeição em família,
              <br />a tradição cearense tem lugar à mesa.
            </p>
            <div className="divider">✦</div>
            <h2>Escolha seu cardápio</h2>
            <span className="muted">
              Sinta-se como na cozinha da sua própria casa.
            </span>
          </section>
          <section className="menu-choices">
            <Link
              className="menu-choice breakfast"
              href={link("CAFE_DA_MANHA")}
            >
              <div className="choice-photo">
                <img
                  src="https://images.unsplash.com/photo-1442512595331-e89e73853f31?auto=format&fit=crop&w=1000&q=85"
                  alt="Café, fotografia ilustrativa de banco de imagens"
                />
                <span className="photo-caption">Imagem ilustrativa</span>
                <span className="choice-number">01</span>
              </div>
              <div className="choice-copy">
                <Coffee size={25} />
                <span>
                  <small>PARA COMEÇAR BEM O DIA</small>
                  <h2>Café da manhã</h2>
                  <p>Café regional, tapiocas, pães e muito mais.</p>
                </span>
                <ArrowRight />
              </div>
            </Link>
            <Link className="menu-choice meals" href={link("REFEICOES")}>
              <div className="choice-photo">
                <img
                  src="https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=1000&q=85"
                  alt="Refeição, fotografia ilustrativa de banco de imagens"
                />
                <span className="photo-caption">Imagem ilustrativa</span>
                <span className="choice-number">02</span>
              </div>
              <div className="choice-copy">
                <UtensilsCrossed size={25} />
                <span>
                  <small>TRADIÇÃO EM CADA PRATO</small>
                  <h2>Refeições</h2>
                  <p>Sabores do sertão, da brasa à sua mesa.</p>
                </span>
                <ArrowRight />
              </div>
            </Link>
          </section>
          <div className="home-note">
            <span>✧</span>
            <p>
              Escolha seus favoritos. Prepare seu pedido.
              <br />
              <b>A gente cuida do resto.</b>
            </p>
          </div>
        </main>
      ) : (
        <main className="menu-page">
          <div className="menu-intro">
            <Link href={base || "/"} className="back">
              <ArrowLeft size={14} /> Trocar cardápio
            </Link>
            <div className="intro-row">
              <div>
                <span className="eyebrow">CACIQUE · COZINHA REGIONAL</span>
                <h1>{menuName(menu)}</h1>
                <p>
                  {menu === "REFEICOES"
                    ? "Receitas que contam a nossa história."
                    : "Comece o dia com os sabores da nossa terra."}
                </p>
              </div>
              <span className="intro-ornament">❧</span>
            </div>
          </div>
          <AllergenLegend available />
          {!query &&
            category === "Todos" &&
            !maxPrice &&
            !excluded.length &&
            !reviewedOnly &&
            available.some((p) => p.featured) && (
              <section className="house-section" aria-label="Sugestões da casa">
                <div className="section-title">
                  <h2>Sugestões da casa</h2>
                  <span>✦</span>
                  <div />
                </div>
                <p className="muted">
                  Sabores do Cacique para inspirar sua escolha.
                </p>
                <div className="house-grid">
                  {available
                    .filter((p) => p.featured)
                    .map((p) => (
                      <button
                        className="house-card"
                        key={p.id}
                        onClick={() => setDetail({ product: p })}
                        aria-label={`Conhecer sugestão: ${p.name}`}
                      >
                        <ProductVisual product={p} />
                        <span>
                          <small>{p.category}</small>
                          <strong>{p.name}</strong>
                          <span>{p.unit}</span>
                          <b>{money(p.price)}</b>
                        </span>
                      </button>
                    ))}
                </div>
              </section>
            )}
          <div className="menu-toolbar">
            <label className="search">
              <Search size={19} />
              <input
                placeholder="Prato, ingrediente ou código"
                aria-label="Buscar produtos"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button onClick={() => setQuery("")} aria-label="Limpar busca">
                  ×
                </button>
              )}
            </label>
            <span className="menu-count">
              {visible.length} de {available.length} opções
            </span>
            <button
              className="secondary"
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen(!filtersOpen)}
            >
              <SlidersHorizontal size={16} /> Filtros
              {excluded.length || maxPrice || reviewedOnly ? " ativos" : ""}
            </button>
            <button
              className="secondary"
              aria-pressed={compact}
              onClick={() => setCompact(!compact)}
            >
              {compact ? "Ver com fotos" : "Lista compacta"}
            </button>
          </div>
          {filtersOpen && (
            <section className="search-filters" aria-label="Filtros da busca">
              <div className="filter-fields">
                <label className="field">
                  Preço máximo (R$)
                  <input
                    inputMode="decimal"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Sem limite"
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(e.target.value)}
                  />
                </label>
                <label className="field">
                  Ordenar dentro da categoria
                  <select
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                  >
                    <option value="original">Ordem do cardápio</option>
                    <option value="low">Menor preço</option>
                    <option value="high">Maior preço</option>
                    <option value="name">Nome A–Z</option>
                  </select>
                </label>
              </div>
              <fieldset>
                <legend>Ocultar itens com estas marcações</legend>
                <div className="allergen-checks">
                  {allergenNames.map((a) => (
                    <label key={a}>
                      <input
                        type="checkbox"
                        checked={excluded.includes(a)}
                        onChange={() =>
                          setExcluded((v) =>
                            v.includes(a)
                              ? v.filter((x) => x !== a)
                              : [...v, a],
                          )
                        }
                      />
                      {a}
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="check-line">
                <input
                  type="checkbox"
                  checked={reviewedOnly}
                  onChange={(e) => setReviewedOnly(e.target.checked)}
                />{" "}
                Mostrar apenas fichas conferidas pela cozinha
              </label>
              <p className="hint">
                O filtro usa as marcações cadastradas, não garante ausência de
                alergênicos. Confirme com a equipe antes de pedir.
              </p>
              <button className="secondary" onClick={clearFilters}>
                Limpar filtros
              </button>
            </section>
          )}
          <label className="mobile-category field">
            Ir para uma categoria
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option>Todos</option>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <div className="menu-layout">
            <aside className="categories">
              <div className="category-heading">
                <SlidersHorizontal size={15} /> NOSSO CARDÁPIO
              </div>
              {["Todos", ...categories].map((c) => (
                <button
                  key={c}
                  className={c === category ? "active" : ""}
                  onClick={() => setCategory(c)}
                >
                  {c}
                  <span>
                    {c === "Todos"
                      ? available.length
                      : available.filter((p) => p.category === c).length}
                  </span>
                </button>
              ))}
            </aside>
            <div
              className={`catalog-content ${compact ? "compact-catalog" : ""}`}
            >
              {visible.length === 0 ? (
                <div className="empty">
                  <Search />
                  <h2>Nenhum produto encontrado</h2>
                  <p>Tente outro nome ou código.</p>
                  <button onClick={clearFilters}>Limpar filtros</button>
                </div>
              ) : (
                categories.map((c) => {
                  const list = visible.filter((p) => p.category === c);
                  if (!list.length) return null;
                  return (
                    <section className="category-section" key={c}>
                      <div className="section-title">
                        <h2>{c}</h2>
                        <span>✦</span>
                        <div />
                      </div>
                      <div className="product-grid">
                        {list.map((p) => (
                          <article key={p.id} className="product-card">
                            <button
                              className="product-open"
                              onClick={() => setDetail({ product: p })}
                              aria-label={`Ver ${p.name}`}
                            >
                              <ProductVisual product={p} />
                              <div className="product-info">
                                <small className="product-code">
                                  {p.code ? "CÓD. " + p.code : c}
                                </small>
                                <h3>{p.name}</h3>
                                <ProductAllergens id={p.id} />
                                {p.description && <p>{p.description}</p>}
                                <span className="unit">{p.unit || " "}</span>
                              </div>
                            </button>
                            <div className="product-footer">
                              <strong>{money(p.price)}</strong>
                              <button
                                onClick={() => setDetail({ product: p })}
                                aria-label={`Adicionar ${p.name}`}
                              >
                                <Plus size={15} /> Adicionar
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                    </section>
                  );
                })
              )}
            </div>
          </div>
        </main>
      )}
      <footer className="site-footer">
        <Brand href={base || "/"} />
        <div className="footer-notes">
          <p>Desde 1965, acolhendo você à nossa mesa.</p>
          <p>O cardápio inclui imagens ilustrativas geradas por IA. A apresentação dos produtos pode variar.</p>
        </div>
      </footer>
      {count > 0 && (
        <div className="cart-bar">
          <div>
            <ShoppingBag size={23} />
            <span>
              <b>
                {count} {count === 1 ? "item" : "itens"} no pedido
              </b>
              <small>
                {table && tableConfirmed
                  ? `Mesa ${table}`
                  : "Escolha sua mesa ao confirmar"}
              </small>
            </span>
          </div>
          <strong>{money(total)}</strong>
          <button onClick={() => setCart(true)}>
            Ver pedido <ArrowRight size={17} />
          </button>
        </div>
      )}
      {detail && (
        <ProductDetail
          product={
            products.find((p) => p.id === detail.product.id) || detail.product
          }
          item={detail.item}
          onClose={() => setDetail(null)}
          onSave={(item) => {
            update(
              detail.item
                ? items.map((i) => (i.key === item.key ? item : i))
                : [...items, item],
            );
            setDetail(null);
          }}
        />
      )}
      {chooseTable && (
        <Modal title="Escolha sua mesa" onClose={() => setChooseTable(false)}>
          <div className="dialog-content">
            <MapPin className="large-icon" />
            <span className="eyebrow">SEU LUGAR À MESA</span>
            <h2>Em qual mesa você está?</h2>
            <p className="muted">
              Selecione o número da sua mesa para começar. Nenhuma mesa é
              confirmada sem a sua escolha.
              {demoMode
                ? " Para a demonstração, selecione uma mesa abaixo."
                : " Selecione a mesa em que você está sentado."}
            </p>
            <div className="table-grid">
              {tables.map((t) => (
                <Link
                  className={tableConfirmed && t === table ? "selected" : ""}
                  key={t}
                  href={`/mesa/${t}${menu ? "/" + (menu === "CAFE_DA_MANHA" ? "cafe-da-manha" : "refeicoes") : ""}`}
                  onClick={() => {
                    sessionStorage.setItem("cacique-confirmed-table", t);
                    setTableConfirmed(t === table);
                    if (items.length) {
                      sessionStorage.setItem(
                        "cacique-cart-v1-" + t,
                        JSON.stringify(items),
                      );
                      sessionStorage.setItem("cacique-cart-note-v1-" + t, note);
                      if (t !== table) {
                        sessionStorage.removeItem(
                          "cacique-cart-v1-" + (table || "consulta"),
                        );
                        sessionStorage.removeItem(
                          "cacique-cart-note-v1-" + (table || "consulta"),
                        );
                      }
                    }
                    setChooseTable(false);
                  }}
                >
                  {" "}
                  {t}{" "}
                </Link>
              ))}
            </div>
            <button
              className="secondary full"
              onClick={() => setChooseTable(false)}
            >
              Só quero conhecer o cardápio
            </button>
          </div>
        </Modal>
      )}
      {cart && !showComanda && (
        <Modal title="Seu pedido" onClose={() => setCart(false)}>
          <div className="dialog-content">
            <span className="eyebrow">
              {selectedComandaTable
                ? "MESA " + selectedComandaTable
                : "RESTAURANTE CACIQUE"}
            </span>
            <h2>Seu pedido</h2>
            <p className="muted">Confira os sabores que vão à sua mesa.</p>
            <fieldset className="comanda-identification">
              <legend>Identificação da comanda (opcional)</legend>
              <label className="field">
                Seu nome (opcional)
                <input
                  type="text"
                  maxLength={80}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  autoComplete="off"
                  placeholder="Como podemos chamar você?"
                />
              </label>
              <label className="field">
                Mesa da comanda (opcional)
                <select
                  value={selectedComandaTable || ""}
                  onChange={(e) => setComandaTable(e.target.value)}
                >
                  <option value="">Prefiro não informar</option>
                  {tables.map((t) => (
                    <option key={t} value={t}>
                      Mesa {t}
                    </option>
                  ))}
                </select>
              </label>
              <p className="hint">
                Você pode continuar sem preencher. O nome vale somente para esta
                seleção.
              </p>
            </fieldset>
            {items.length === 0 ? (
              <p>Seu pedido ainda está vazio.</p>
            ) : (
              items.map((item) => {
                const p = products.find((p) => p.id === item.productId);
                return (
                  <div className="cart-item" key={item.key}>
                    <div className="cart-item-title">
                      <h3>{p?.name || "Produto indisponível"}</h3>
                      <strong>{money(getPrice(item))}</strong>
                    </div>
                    <small>
                      {p && menuName(p.menu)} · {p?.unit}
                    </small>
                    <p>
                      {p?.options
                        .flatMap((g) => g.values)
                        .filter((v) => item.options.includes(v.id))
                        .map((v) => v.name)
                        .join(", ")}
                    </p>
                    {item.note && (
                      <p className="item-note">Obs.: {item.note}</p>
                    )}
                    <div className="cart-actions">
                      <div className="stepper">
                        <button
                          disabled={item.quantity === 1}
                          aria-label="Diminuir item"
                          onClick={() =>
                            update(
                              items.map((i) =>
                                i.key === item.key
                                  ? { ...i, quantity: i.quantity - 1 }
                                  : i,
                              ),
                            )
                          }
                        >
                          <Minus size={14} />
                        </button>
                        <b>{item.quantity}</b>
                        <button
                          disabled={item.quantity === 20}
                          aria-label="Aumentar item"
                          onClick={() =>
                            update(
                              items.map((i) =>
                                i.key === item.key
                                  ? { ...i, quantity: i.quantity + 1 }
                                  : i,
                              ),
                            )
                          }
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                      <button
                        onClick={() => {
                          if (p) {
                            setDetail({ product: p, item });
                            setCart(false);
                          }
                        }}
                      >
                        Editar
                      </button>
                      <button
                        className="icon-button"
                        aria-label="Remover item"
                        onClick={() =>
                          update(items.filter((i) => i.key !== item.key))
                        }
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
            <label className="field">
              Observação do pedido
              <textarea
                maxLength={500}
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                }}
                placeholder="Anote aqui para conversar com o garçom."
              />
            </label>
            <div className="total-row">
              <span>Subtotal</span>
              <span>{money(total)}</span>
            </div>
            <div className="total-row grand">
              <b>Total do pedido</b>
              <strong>{money(total)}</strong>
            </div>
            <p className="hint">
              Mostre sua comanda ao garçom para conferir e registrar o pedido.
            </p>
            {invalidItems && (
              <p role="alert" className="error">
                Um item ficou indisponível ou suas opções mudaram. Edite ou
                remova esse item antes de apresentar a comanda.
              </p>
            )}
            <button
              className="primary full"
              disabled={!items.length || invalidItems}
              onClick={() => setShowComanda(true)}
            >
              Mostrar ao garçom
              <ArrowRight size={18} />
            </button>
          </div>
        </Modal>
      )}
      {showComanda && (
        <Modal
          title="Comanda para o garçom"
          onClose={() => setShowComanda(false)}
        >
          <div className="dialog-content comanda">
            <span className="eyebrow">RESTAURANTE CACIQUE</span>
            <h2>Sua comanda</h2>
            <span className="comanda-status">
              PARA CONFERÊNCIA · NÃO ENVIADA
            </span>
            <p className="muted">
              Confira com o garçom. Ele registra o pedido no sistema do
              restaurante.
            </p>
            <div className="comanda-meta">
              <strong>
                {selectedComandaTable
                  ? `Mesa ${selectedComandaTable}`
                  : "Mesa não informada"}
              </strong>
              <span>
                {count} {count === 1 ? "item" : "itens"}
              </span>
            </div>
            {customerName.trim() && (
              <p className="comanda-customer">
                <b>Cliente:</b> {customerName.trim()}
              </p>
            )}
            <ol className="comanda-items">
              {items.map((item) => {
                const p = products.find((p) => p.id === item.productId);
                return (
                  <li key={item.key}>
                    <div className="comanda-item-heading">
                      <strong className="comanda-quantity">
                        {item.quantity}×
                      </strong>
                      <h3>{p?.name || "Produto indisponível"}</h3>
                    </div>
                    <p className="comanda-product-meta">
                      {[
                        p?.code ? `Cód. ${p.code}` : null,
                        p && menuName(p.menu),
                        p?.unit,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {p?.options.map((group) => {
                      const selected = group.values.filter((v) =>
                        item.options.includes(v.id),
                      );
                      return selected.length ? (
                        <p className="comanda-options" key={group.id}>
                          <b>{group.name}:</b>{" "}
                          {selected
                            .map(
                              (v) =>
                                v.name +
                                (v.price ? ` (+${money(v.price)})` : ""),
                            )
                            .join(", ")}
                        </p>
                      ) : null;
                    })}
                    {item.note && (
                      <p className="item-note">Obs.: {item.note}</p>
                    )}
                    <div className="comanda-price">
                      <span>
                        Prato: {money(p?.price || 0)}
                        {getPrice(item) / item.quantity !== p?.price && (
                          <>
                            {" "}
                            + adicionais:{" "}
                            {money(
                              getPrice(item) / item.quantity - (p?.price || 0),
                            )}
                          </>
                        )}
                        <br />
                        {money(getPrice(item) / item.quantity)} ×{" "}
                        {item.quantity}
                      </span>
                      <strong>{money(getPrice(item))}</strong>
                    </div>
                  </li>
                );
              })}
            </ol>
            {note && (
              <section
                className="comanda-note"
                aria-label="Observação da comanda"
              >
                <h3>Observação da comanda</h3>
                <p>{note}</p>
              </section>
            )}
            <div className="total-row grand">
              <b>Total da comanda</b>
              <strong>{money(total)}</strong>
            </div>
            <button
              className="secondary full"
              onClick={() => setShowComanda(false)}
            >
              Voltar e editar
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
