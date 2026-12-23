import { useCallback, useEffect, useMemo, useState } from "react";

const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:3000").replace(/\/$/, "");
const customerSessionKey = "cv_currentUser";
const adminSessionKey = "cv_adminUser";
const categories = ["Men", "Women", "Smartwatches", "Luxury"];
const statuses = ["Pending", "Confirmed", "Shipped", "Delivered", "Cancelled"];
const money = value => new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0
}).format(Number(value || 0));
const readSession = key => {
  try {
    return JSON.parse(localStorage.getItem(key) || "null");
  } catch {
    return null;
  }
};
const getCustomer = () => readSession(customerSessionKey);
const getAdmin = () => readSession(adminSessionKey);
const announceCartChange = () => window.dispatchEvent(new Event("cart-change"));

async function request(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`API request failed (${response.status})${detail ? `: ${detail}` : ""}`);
  }
  return response.status === 204 ? null : response.json();
}

const api = {
  get: path => request(path),
  post: (path, data) => request(path, { method: "POST", body: JSON.stringify(data) }),
  patch: (path, data) => request(path, { method: "PATCH", body: JSON.stringify(data) }),
  delete: path => request(path, { method: "DELETE" })
};

async function addToCart(product, onNotice) {
  const user = getCustomer();
  if (!user) {
    window.location.assign("/login");
    return;
  }
  try {
    const item = await api.get(`/products/${encodeURIComponent(product.id)}`);
    if (Number(item.stock) <= 0) throw new Error("This watch is out of stock.");
    const carts = await api.get(`/carts?userId=${encodeURIComponent(user.id)}`);
    const cart = carts[0] || await api.post("/carts", { userId: user.id, items: [] });
    const items = [...(cart.items || [])];
    const existing = items.find(row => String(row.productId) === String(product.id));
    if (existing) {
      if (existing.qty >= Number(item.stock)) throw new Error("The available stock is already in your bag.");
      existing.qty += 1;
    } else {
      items.push({ productId: product.id, qty: 1 });
    }
    await api.patch(`/carts/${cart.id}`, { items });
    announceCartChange();
    onNotice?.("Added to your shopping bag.");
  } catch (err) {
    onNotice?.(err.message, true);
  }
}

async function toggleWishlist(product, onNotice, onChange) {
  const user = getCustomer();
  if (!user) {
    window.location.assign("/login");
    return;
  }
  try {
    const records = await api.get(`/wishlists?userId=${encodeURIComponent(user.id)}`);
    const current = records[0] || await api.post("/wishlists", { userId: user.id, productIds: [] });
    const ids = current.productIds || [];
    const exists = ids.some(id => String(id) === String(product.id));
    const updated = exists
      ? ids.filter(id => String(id) !== String(product.id))
      : [...ids, product.id];
    await api.patch(`/wishlists/${current.id}`, { productIds: updated });
    onNotice?.(exists ? "Removed from your wishlist." : "Added to your wishlist.");
    onChange?.();
  } catch (err) {
    onNotice?.(err.message, true);
  }
}

function useNotice() {
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const clear = () => {
    setNotice("");
    setError("");
  };
  const fail = err => {
    setError(err instanceof Error ? err.message : String(err));
  };
  return { notice, error, setNotice, setError, clear, fail };
}

function Notice({ notice, error }) {
  if (!notice && !error) return null;
  return <p className={`notice${error ? " error" : ""}`} role={error ? "alert" : "status"}>{error || notice}</p>;
}

function Header() {
  const user = getCustomer();
  const [cartCount, setCartCount] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const refresh = useCallback(async () => {
    if (!user) {
      setCartCount(0);
      return;
    }
    try {
      const carts = await api.get(`/carts?userId=${encodeURIComponent(user.id)}`);
      setCartCount((carts[0]?.items || []).reduce((sum, item) => sum + Number(item.qty || 0), 0));
    } catch (err) {
      console.error("Could not load cart count:", err);
    }
  }, [user?.id]);

  useEffect(() => {
    refresh();
    window.addEventListener("cart-change", refresh);
    return () => window.removeEventListener("cart-change", refresh);
  }, [refresh]);

  const logout = () => {
    localStorage.removeItem(customerSessionKey);
    window.location.assign("/");
  };

  return (
    <header className="site-header">
      <a className="brand" href="/"><span className="brand-mark">C</span> CHRONOVAULT</a>
      <button className="menu-toggle" aria-label="Toggle menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(open => !open)}>☰</button>
      <nav className={`main-nav${menuOpen ? " open" : ""}`} aria-label="Main navigation">
        <a href="/">Home</a>
        {categories.map(category => <a key={category} href={`/shop?category=${encodeURIComponent(category)}`}>{category}</a>)}
      </nav>
      <div className="header-actions">
        <a href="/wishlist">Wishlist</a>
        <a href="/cart">Bag ({cartCount})</a>
        <a href={user ? "/profile" : "/login"}>{user?.name?.split(" ")[0] || "Account"}</a>
        {user && <button className="link-button" onClick={logout}>Logout</button>}
        <a className="admin-shortcut" href="/admin/login">Admin</a>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div><h2>CHRONOVAULT</h2><p>Curated timepieces for every moment.</p></div>
      <div><h3>Explore</h3>{categories.map(category => <a key={category} href={`/shop?category=${encodeURIComponent(category)}`}>{category}</a>)}</div>
      <div><h3>Customer care</h3><a href="/orders">Track orders</a><a href="/profile">My account</a><a href="/cart">Shopping bag</a></div>
      <p className="footer-bottom">© 2026 ChronoVault · Academic demonstration project</p>
    </footer>
  );
}

function StoreFrame({ children }) {
  return <><Header /><main>{children}</main><Footer /></>;
}

function Page({ children, className = "" }) {
  return <section className={`page container ${className}`}>{children}</section>;
}

function ProductCard({ product, onNotice, onChange }) {
  return (
    <article className="product-card">
      <span className="tag">{product.tag || product.category}</span>
      <button className="heart" aria-label={`Toggle ${product.name} wishlist`} onClick={() => toggleWishlist(product, onNotice, onChange)}>♡</button>
      <a href={`/product?id=${encodeURIComponent(product.id)}`}><img src={product.image} alt={product.name} loading="lazy" /></a>
      <div className="product-info">
        <small>{product.brand}</small>
        <h3>{product.name}</h3>
        <b>{money(product.price)}</b>{product.oldPrice > 0 && <span className="old-price">{money(product.oldPrice)}</span>}
        <div className="actions">
          <a className="btn btn-outline" href={`/product?id=${encodeURIComponent(product.id)}`}>Details</a>
          <button className="btn btn-dark" onClick={() => addToCart(product, onNotice)}>Add to bag</button>
        </div>
      </div>
    </article>
  );
}

function ProductGrid({ products, onNotice, onChange }) {
  if (!products.length) return <div className="empty-state">No watches found.</div>;
  return <div className="product-grid">{products.map(product => <ProductCard key={product.id} product={product} onNotice={onNotice} onChange={onChange} />)}</div>;
}

function HomePage() {
  const [products, setProducts] = useState([]);
  const notice = useNotice();
  useEffect(() => {
    api.get("/products").then(items => setProducts(items.slice(0, 4))).catch(notice.fail);
  }, []);
  return (
    <>
      <section className="hero"><div className="hero-inner">
        <div className="eyebrow">The art of keeping time</div>
        <h1>Make every second a statement.</h1>
        <p>Explore a considered collection of premium watches and smartwatches, selected for design, detail and distinction.</p>
        <a className="btn" href="/shop">Explore collection ↗</a>
      </div></section>
      <section className="section container">
        <div className="section-title"><div className="eyebrow">Curated categories</div><h2>Find your signature</h2></div>
        <div className="tiles">{["Men", "Women", "Smartwatches", "Luxury"].map((category, index) =>
          <a className={`tile tile-${index + 1}`} href={`/shop?category=${encodeURIComponent(category)}`} key={category}><h3>{category}</h3></a>
        )}</div>
      </section>
      <section className="section soft"><div className="container">
        <div className="section-title"><div className="eyebrow">Handpicked for you</div><h2>Featured timepieces</h2></div>
        <Notice error={notice.error} />
        <ProductGrid products={products} onNotice={(message, failed) => failed ? notice.setError(message) : notice.setNotice(message)} />
        {notice.notice && <Notice notice={notice.notice} />}
      </div></section>
    </>
  );
}

function ShopPage() {
  const category = new URLSearchParams(window.location.search).get("category") || "All";
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("");
  const notice = useNotice();
  useEffect(() => {
    api.get("/products").then(setProducts).catch(notice.fail);
  }, []);
  const visible = useMemo(() => {
    const filtered = products.filter(product =>
      (category === "All" || product.category === category) &&
      `${product.name} ${product.brand}`.toLowerCase().includes(search.toLowerCase())
    );
    if (sort === "low") filtered.sort((a, b) => a.price - b.price);
    if (sort === "high") filtered.sort((a, b) => b.price - a.price);
    return filtered;
  }, [products, category, search, sort]);
  return <Page>
    <div className="page-head"><div><div className="eyebrow">The collection</div><h1 className="page-title">{category === "All" ? "All Watches" : category}</h1></div>
      <div className="shop-controls"><input className="field" placeholder="Search watches" value={search} onChange={event => setSearch(event.target.value)} aria-label="Search watches" />
        <select value={sort} onChange={event => setSort(event.target.value)} aria-label="Sort products"><option value="">Featured</option><option value="low">Price low to high</option><option value="high">Price high to low</option></select>
      </div></div>
    <Notice error={notice.error} notice={notice.notice} />
    <ProductGrid products={visible} onNotice={(message, failed) => failed ? notice.setError(message) : notice.setNotice(message)} />
  </Page>;
}

function ProductPage() {
  const id = new URLSearchParams(window.location.search).get("id");
  const [product, setProduct] = useState(null);
  const notice = useNotice();
  useEffect(() => {
    if (!id) {
      notice.setError("No watch was selected.");
      return;
    }
    api.get(`/products/${encodeURIComponent(id)}`).then(setProduct).catch(notice.fail);
  }, [id]);
  if (!product) return <Page><Notice error={notice.error} /><p className="muted">Loading watch details…</p></Page>;
  return <Page><Notice notice={notice.notice} error={notice.error} /><div className="detail">
    <div className="detail-image"><img src={product.image} alt={product.name} /></div>
    <div className="detail-copy"><div className="eyebrow">{product.brand} · {product.category}</div><h1>{product.name}</h1><p>{product.description}</p>
      <h2>{money(product.price)}{product.oldPrice > 0 && <span className="old-price">{money(product.oldPrice)}</span>}</h2>
      <p className="muted">Available stock: {product.stock}</p>
      <div className="actions"><ProductActions product={product} onNotice={(message, failed) => failed ? notice.setError(message) : notice.setNotice(message)} /></div>
      <h3>Specifications</h3>{Object.entries(product.specs || {}).map(([key, value]) => <div className="spec-row" key={key}><span>{key}</span><b>{value}</b></div>)}
    </div>
  </div></Page>;
}

function ProductActions({ product, onNotice }) {
  return <>
    <button className="btn btn-dark" onClick={() => addToCart(product, onNotice)}>Add to bag</button>
    <button className="btn btn-outline" onClick={() => toggleWishlist(product, onNotice)}>♡ Wishlist</button>
  </>;
}

async function customerRecord(collection, user) {
  const records = await api.get(`/${collection}?userId=${encodeURIComponent(user.id)}`);
  return records[0] || null;
}

function CartPage() {
  const user = getCustomer();
  const [cart, setCart] = useState(null);
  const [products, setProducts] = useState([]);
  const notice = useNotice();
  const load = useCallback(async () => {
    if (!user) return;
    const [record, catalogue] = await Promise.all([customerRecord("carts", user), api.get("/products")]);
    setCart(record);
    setProducts(catalogue);
  }, [user?.id]);
  useEffect(() => { load().catch(notice.fail); }, [load]);
  if (!user) return <Page><h1 className="page-title">Shopping bag</h1><div className="empty-state"><h2>Sign in to view your bag</h2><a className="btn" href="/login">Login</a></div></Page>;
  const items = (cart?.items || []).map(item => ({ ...item, product: products.find(p => String(p.id) === String(item.productId)) })).filter(item => item.product);
  const total = items.reduce((sum, item) => sum + item.product.price * item.qty, 0);
  const update = async (productId, delta) => {
    try {
      const item = items.find(row => String(row.productId) === String(productId));
      const quantity = Number(item.qty) + delta;
      const next = quantity <= 0
        ? cart.items.filter(row => String(row.productId) !== String(productId))
        : cart.items.map(row => String(row.productId) === String(productId) ? { ...row, qty: quantity } : row);
      await api.patch(`/carts/${cart.id}`, { items: next });
      await load();
      announceCartChange();
    } catch (err) { notice.fail(err); }
  };
  return <Page><h1 className="page-title">Shopping bag</h1><Notice notice={notice.notice} error={notice.error} />
    {!items.length ? <div className="empty-state"><h2>Your bag is empty</h2><a className="btn" href="/shop">Explore watches</a></div> :
      <div className="two-col"><div className="table-wrap"><table><thead><tr><th>Watch</th><th>Price</th><th>Qty</th><th>Action</th></tr></thead><tbody>
        {items.map(item => <tr key={item.productId}><td>{item.product.name}</td><td>{money(item.product.price)}</td><td>
          <button aria-label={`Decrease ${item.product.name} quantity`} onClick={() => update(item.productId, -1)}>−</button> {item.qty} <button aria-label={`Increase ${item.product.name} quantity`} onClick={() => update(item.productId, 1)}>+</button>
        </td><td><button className="link-button" onClick={() => update(item.productId, -Number(item.qty))}>Remove</button></td></tr>)}
      </tbody></table></div><aside className="summary-card"><h3>Order summary</h3><p>Total: <b>{money(total)}</b></p><a className="btn" href="/checkout">Proceed to checkout</a></aside></div>}
  </Page>;
}

function WishlistPage() {
  const user = getCustomer();
  const [products, setProducts] = useState([]);
  const [ids, setIds] = useState([]);
  const notice = useNotice();
  useEffect(() => {
    if (!user) return;
    Promise.all([customerRecord("wishlists", user), api.get("/products")])
      .then(([record, catalogue]) => { setIds(record?.productIds || []); setProducts(catalogue); })
      .catch(notice.fail);
  }, [user?.id]);
  const visible = products.filter(product => ids.some(id => String(id) === String(product.id)));
  const refresh = async () => {
    const [record, catalogue] = await Promise.all([customerRecord("wishlists", user), api.get("/products")]);
    setIds(record?.productIds || []);
    setProducts(catalogue);
  };
  return <Page><h1 className="page-title">Your wishlist</h1><Notice error={notice.error} notice={notice.notice} />
    {!user ? <div className="empty-state"><a href="/login">Login to view wishlist</a></div> : <ProductGrid products={visible} onNotice={(message, failed) => failed ? notice.setError(message) : notice.setNotice(message)} onChange={() => refresh().catch(notice.fail)} />}
  </Page>;
}

function LoginPage() {
  const notice = useNotice();
  const submit = async event => {
    event.preventDefault();
    notice.clear();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const users = await api.get(`/users?email=${encodeURIComponent(data.email.trim().toLowerCase())}&password=${encodeURIComponent(data.password)}&role=customer`);
      if (!users.length) throw new Error("Invalid email or password.");
      const user = users[0];
      localStorage.setItem(customerSessionKey, JSON.stringify({ id: user.id, name: user.name, email: user.email, role: user.role }));
      window.location.assign("/");
    } catch (err) { notice.fail(err); }
  };
  return <Page><form className="form-card" onSubmit={submit}><div className="eyebrow">Welcome back</div><h1>Sign in</h1><Notice error={notice.error} />
    <label htmlFor="login-email">Email</label><input id="login-email" className="field" name="email" type="email" autoComplete="email" required />
    <label htmlFor="login-password">Password</label><input id="login-password" className="field" name="password" type="password" autoComplete="current-password" required />
    <button className="btn">Login</button><p className="form-note">Demo: customer@example.com / watch123</p><p className="form-note">New here? <a href="/register">Create account</a></p>
  </form></Page>;
}

function RegisterPage() {
  const notice = useNotice();
  const submit = async event => {
    event.preventDefault();
    notice.clear();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      if (data.password !== data.confirmPassword) throw new Error("Passwords do not match.");
      const email = data.email.trim().toLowerCase();
      if ((await api.get(`/users?email=${encodeURIComponent(email)}`)).length) throw new Error("Email already registered.");
      const user = await api.post("/users", { name: data.fullName.trim(), email, password: data.password, role: "customer" });
      localStorage.setItem(customerSessionKey, JSON.stringify({ id: user.id, name: user.name, email: user.email, role: user.role }));
      window.location.assign("/");
    } catch (err) { notice.fail(err); }
  };
  return <Page><form className="form-card" onSubmit={submit}><div className="eyebrow">Join the collection</div><h1>Create account</h1><Notice error={notice.error} />
    <label htmlFor="register-name">Full name</label><input id="register-name" className="field" name="fullName" autoComplete="name" required />
    <label htmlFor="register-email">Email</label><input id="register-email" className="field" name="email" type="email" autoComplete="email" required />
    <label htmlFor="register-password">Password</label><input id="register-password" className="field" name="password" type="password" minLength="6" autoComplete="new-password" required />
    <label htmlFor="register-confirm">Confirm password</label><input id="register-confirm" className="field" name="confirmPassword" type="password" autoComplete="new-password" required />
    <button className="btn">Register</button><p className="form-note">Already registered? <a href="/login">Login</a></p>
  </form></Page>;
}

function ProfilePage() {
  const user = getCustomer();
  const [profile, setProfile] = useState(null);
  const notice = useNotice();
  useEffect(() => {
    if (user) api.get(`/users/${encodeURIComponent(user.id)}`).then(setProfile).catch(notice.fail);
  }, [user?.id]);
  const submit = async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const updated = await api.patch(`/users/${encodeURIComponent(user.id)}`, { name: data.name.trim() });
      localStorage.setItem(customerSessionKey, JSON.stringify({ id: updated.id, name: updated.name, email: updated.email, role: updated.role }));
      setProfile(updated);
      notice.setNotice("Profile updated.");
    } catch (err) { notice.fail(err); }
  };
  return <Page><h1 className="page-title">My profile</h1>{!user ? <div className="empty-state"><a href="/login">Login to view profile</a></div> :
    <div className="summary-card"><Notice error={notice.error} notice={notice.notice} /><h2>{profile?.name || user.name}</h2><p>{profile?.email || user.email}</p>
      <form onSubmit={submit}><label htmlFor="profile-name">Full name</label><input id="profile-name" className="field" name="name" defaultValue={profile?.name || user.name} required /><button className="btn">Update profile</button></form>
    </div>}</Page>;
}

function OrdersPage() {
  const user = getCustomer();
  const [orders, setOrders] = useState([]);
  const notice = useNotice();
  useEffect(() => {
    if (user) api.get(`/orders?customerId=${encodeURIComponent(user.id)}`).then(rows => setOrders(rows.reverse())).catch(notice.fail);
  }, [user?.id]);
  return <Page><h1 className="page-title">Order history &amp; tracking</h1><Notice error={notice.error} />
    {!user ? <div className="empty-state"><a href="/login">Login to view orders</a></div> : orders.length ?
      orders.map(order => <div className="summary-card order-card" key={order.id}><b>Order #{order.id}</b> <span className="status">{order.status}</span>
        <p className="muted">{new Date(order.date).toLocaleString("en-IN")}</p><p>{order.items.map(item => `${item.name} × ${item.qty}`).join(", ")}</p><h3>{money(order.total)}</h3>
        <div className="steps">{["Pending", "Confirmed", "Shipped", "Delivered"].map(status => <span className={order.status !== "Cancelled" && statuses.indexOf(order.status) >= statuses.indexOf(status) ? "step-done" : ""} key={status}>{status}</span>)}</div>
      </div>) : <div className="empty-state">No orders yet.</div>}
  </Page>;
}

function CheckoutPage() {
  const user = getCustomer();
  const [cart, setCart] = useState(null);
  const [products, setProducts] = useState([]);
  const notice = useNotice();
  const load = useCallback(async () => {
    if (!user) return;
    const [record, catalogue] = await Promise.all([customerRecord("carts", user), api.get("/products")]);
    setCart(record);
    setProducts(catalogue);
  }, [user?.id]);
  useEffect(() => { load().catch(notice.fail); }, [load]);
  const items = (cart?.items || []).map(item => ({ ...item, product: products.find(product => String(product.id) === String(item.productId)) })).filter(item => item.product);
  const total = items.reduce((sum, item) => sum + item.product.price * item.qty, 0);
  const submit = async event => {
    event.preventDefault();
    notice.clear();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      if (!items.length) throw new Error("Your cart is empty.");
      for (const item of items) {
        if (item.qty > Number(item.product.stock)) throw new Error(`Insufficient stock: ${item.product.name}`);
      }
      const order = await api.post("/orders", {
        customerId: user.id, customerName: data.name, email: user.email, phone: data.phone, date: new Date().toISOString(),
        items: items.map(item => ({ productId: item.product.id, name: item.product.name, image: item.product.image, price: item.product.price, qty: item.qty })),
        total, status: "Pending", address: data.address, city: data.city, pincode: data.pincode, payment: data.payment
      });
      for (const item of items) await api.patch(`/products/${encodeURIComponent(item.product.id)}`, { stock: Number(item.product.stock) - item.qty });
      if (cart) await api.patch(`/carts/${cart.id}`, { items: [] });
      announceCartChange();
      window.location.assign(`/orders?placed=${encodeURIComponent(order.id)}`);
    } catch (err) { notice.fail(err); }
  };
  return <Page><h1 className="page-title">Checkout</h1><Notice error={notice.error} />
    {!user ? <div className="empty-state"><a href="/login">Login to continue</a></div> : !items.length ? <div className="empty-state">Your cart is empty.</div> :
      <div className="two-col"><form className="summary-card checkout-form" onSubmit={submit}><h2>Delivery details</h2>
        <label htmlFor="delivery-name">Full name</label><input id="delivery-name" className="field" name="name" defaultValue={user.name} required />
        <label htmlFor="delivery-phone">Phone</label><input id="delivery-phone" className="field" name="phone" pattern="[0-9]{10}" required />
        <label htmlFor="delivery-address">Address</label><textarea id="delivery-address" name="address" required />
        <label htmlFor="delivery-city">City</label><input id="delivery-city" className="field" name="city" required />
        <label htmlFor="delivery-pincode">PIN code</label><input id="delivery-pincode" className="field" name="pincode" pattern="[0-9]{6}" required />
        <label htmlFor="delivery-payment">Payment</label><select id="delivery-payment" name="payment"><option>Cash on Delivery</option><option>UPI (demo)</option><option>Card (demo)</option></select>
        <button className="btn">Place order</button>
      </form><aside className="summary-card"><h2>Order summary</h2><ul className="checkout-items">{items.map(item => <li key={item.productId}>{item.product.name} × {item.qty} <b>{money(item.product.price * item.qty)}</b></li>)}</ul><h3>{money(total)}</h3><p className="muted">Payment is simulated for this academic project.</p></aside></div>}
  </Page>;
}

function AdminLayout({ children, section }) {
  const admin = getAdmin();
  const logout = () => { localStorage.removeItem(adminSessionKey); window.location.assign("/admin/login"); };
  return <div className="admin-shell"><aside className="admin-sidebar"><h2>CHRONO<span>VAULT</span></h2>
    {[["Dashboard", "/admin"], ["Users", "/admin/users"], ["Products", "/admin/products"], ["Categories", "/admin/categories"], ["Orders", "/admin/orders"]].map(([label, href]) =>
      <a className={section === label ? "active" : ""} href={href} key={href}>{label}</a>)}
    <button className="admin-nav-logout" onClick={logout}>Logout</button>
  </aside><section className="admin-main"><header className="admin-top"><b>{section}</b><span>Admin: <b>{admin?.name || "Admin"}</b></span></header>{children}</section></div>;
}

function AdminGuard({ children, section }) {
  const admin = getAdmin();
  useEffect(() => {
    if (!admin || admin.role !== "admin") window.location.replace("/admin/login");
  }, []);
  if (!admin || admin.role !== "admin") return <Page><p>Redirecting to admin sign in…</p></Page>;
  return <AdminLayout section={section}>{children}</AdminLayout>;
}

function AdminLoginPage() {
  const notice = useNotice();
  const submit = async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const users = await api.get(`/users?email=${encodeURIComponent(data.email.trim().toLowerCase())}&password=${encodeURIComponent(data.password)}&role=admin`);
      if (!users.length) throw new Error("Invalid admin credentials.");
      const user = users[0];
      localStorage.setItem(adminSessionKey, JSON.stringify({ id: user.id, name: user.name, email: user.email, role: user.role }));
      window.location.assign("/admin");
    } catch (err) { notice.fail(err); }
  };
  return <div className="admin-auth"><form onSubmit={submit}><h1>ChronoVault Admin</h1><p className="sub">Sign in to manage your store.</p><Notice error={notice.error} />
    <label htmlFor="admin-email">Email</label><input id="admin-email" name="email" type="email" defaultValue="admin@chronovault.com" required />
    <label htmlFor="admin-password">Password</label><input id="admin-password" name="password" type="password" defaultValue="admin123" required />
    <button className="btn gold">Login</button><p className="sub">Demo: admin@chronovault.com / admin123</p><a href="/admin/register">Create admin account</a><p><a href="/">← Back to store</a></p>
  </form></div>;
}

function AdminRegisterPage() {
  const notice = useNotice();
  const submit = async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const email = data.email.trim().toLowerCase();
      if ((await api.get(`/users?email=${encodeURIComponent(email)}`)).length) throw new Error("Email already exists.");
      await api.post("/users", { name: data.name.trim(), email, password: data.password, role: "admin" });
      window.location.assign("/admin/login");
    } catch (err) { notice.fail(err); }
  };
  return <div className="admin-auth"><form onSubmit={submit}><h1>Create admin account</h1><Notice error={notice.error} />
    <label htmlFor="admin-name">Name</label><input id="admin-name" name="name" required />
    <label htmlFor="new-admin-email">Email</label><input id="new-admin-email" name="email" type="email" required />
    <label htmlFor="new-admin-password">Password</label><input id="new-admin-password" name="password" type="password" minLength="6" required />
    <button className="btn gold">Register</button><p><a href="/admin/login">Login</a></p>
  </form></div>;
}

function AdminDashboard() {
  const [data, setData] = useState({ users: [], products: [], orders: [] });
  const notice = useNotice();
  useEffect(() => {
    Promise.all([api.get("/users"), api.get("/products"), api.get("/orders")])
      .then(([users, products, orders]) => setData({ users, products, orders })).catch(notice.fail);
  }, []);
  const revenue = data.orders.reduce((sum, order) => sum + Number(order.total || 0), 0);
  return <AdminGuard section="Dashboard"><div className="admin-content"><h1>Dashboard</h1><p className="sub">Store overview and activity.</p><Notice error={notice.error} />
    <div className="admin-stats">{[["Customers", data.users.filter(user => user.role === "customer").length], ["Products", data.products.length], ["Orders", data.orders.length], ["Revenue", money(revenue)]].map(([label, value]) =>
      <div className="admin-stat" key={label}><small>{label}</small><strong>{value}</strong><small>Live JSON Server data</small></div>)}</div>
    <div className="admin-grid"><section className="admin-panel"><h3>Sales overview · sample visualization</h3><div className="bars">{[35, 55, 42, 76, 62, 90, 68].map((height, index) => <span style={{ height: `${height}%` }} key={index} />)}</div></section>
      <section className="admin-panel"><h3>Quick actions</h3><p><a className="btn gold" href="/admin/products/new">Add product</a></p><p><a className="btn" href="/admin/orders">Manage orders</a></p><p><a className="btn" href="/admin/users">View users</a></p></section></div>
    <section className="admin-panel"><h3>Recent orders</h3><AdminTable headers={["Order", "Customer", "Amount", "Status"]} rows={data.orders.slice(-5).reverse().map(order => [<>#{order.id}</>, order.customerName || "Customer", money(order.total), order.status])} empty="No orders yet." /></section>
  </div></AdminGuard>;
}

function AdminTable({ headers, rows, empty = "No records found." }) {
  return <div className="table-scroll"><table><thead><tr>{headers.map(header => <th key={header}>{header}</th>)}</tr></thead>
    <tbody>{rows.length ? rows.map((row, index) => <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>) :
      <tr><td colSpan={headers.length}>{empty}</td></tr>}</tbody></table></div>;
}

function AdminProductsPage() {
  const [products, setProducts] = useState([]);
  const notice = useNotice();
  const load = () => api.get("/products").then(setProducts).catch(notice.fail);
  useEffect(() => { load(); }, []);
  const remove = async id => {
    if (!window.confirm("Delete this product?")) return;
    try { await api.delete(`/products/${encodeURIComponent(id)}`); await load(); }
    catch (err) { notice.fail(err); }
  };
  const rows = products.map(product => [
    product.id, product.name, product.category, money(product.price), product.stock,
    <><a className="btn light" href={`/admin/products/edit?id=${encodeURIComponent(product.id)}`}>Edit</a> <button className="btn red" onClick={() => remove(product.id)}>Delete</button></>
  ]);
  return <AdminGuard section="Products"><div className="admin-content"><h1>Products</h1><p className="sub">Manage the watch catalogue.</p><Notice error={notice.error} />
    <p><a className="btn gold" href="/admin/products/new">+ Add product</a></p><section className="admin-panel"><AdminTable headers={["ID", "Name", "Category", "Price", "Stock", "Actions"]} rows={rows} /></section>
  </div></AdminGuard>;
}

function AdminProductFormPage() {
  const query = new URLSearchParams(window.location.search);
  const editId = query.get("id");
  const [product, setProduct] = useState(null);
  const notice = useNotice();
  useEffect(() => {
    if (editId) api.get(`/products/${encodeURIComponent(editId)}`).then(setProduct).catch(notice.fail);
  }, [editId]);
  const submit = async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const item = {
      name: data.name.trim(), brand: data.brand.trim(), category: data.category, price: Number(data.price), oldPrice: Number(data.oldPrice || 0),
      stock: Number(data.stock), tag: data.tag, description: data.description, image: data.image,
      specs: { Movement: data.movement, Case: data.caseSize, Strap: data.strap, WaterResistance: data.water }
    };
    try {
      if (editId) await api.patch(`/products/${encodeURIComponent(editId)}`, item);
      else await api.post("/products", item);
      window.location.assign("/admin/products");
    } catch (err) { notice.fail(err); }
  };
  if (editId && !product) return <AdminGuard section="Products"><div className="admin-content"><Notice error={notice.error} />{!notice.error && <p>Loading product…</p>}<a href="/admin/products">Back to products</a></div></AdminGuard>;
  return <AdminGuard section="Products"><div className="admin-content"><h1>{editId ? "Edit product" : "Add product"}</h1><p className="sub">Enter product information.</p><Notice error={notice.error} />
    <form className="admin-form" onSubmit={submit}><div className="admin-form-grid">
      <AdminField label="Product name" name="name" value={product?.name} required />
      <AdminField label="Brand" name="brand" value={product?.brand} required />
      <label>Category<select className="input" name="category" defaultValue={product?.category || "Men"}>{categories.map(category => <option key={category}>{category}</option>)}</select></label>
      <AdminField label="Price" name="price" type="number" min="0" value={product?.price} required />
      <AdminField label="Old price" name="oldPrice" type="number" min="0" value={product?.oldPrice} />
      <AdminField label="Stock" name="stock" type="number" min="0" value={product?.stock} required />
      <AdminField label="Tag" name="tag" value={product?.tag} />
      <AdminField label="Image URL" name="image" type="url" value={product?.image} />
      <label className="full">Description<textarea className="input" name="description" defaultValue={product?.description || ""} /></label>
      <AdminField label="Movement / Display" name="movement" value={product?.specs?.Movement || product?.specs?.Display} />
      <AdminField label="Case" name="caseSize" value={product?.specs?.Case} />
      <AdminField label="Strap" name="strap" value={product?.specs?.Strap} />
      <AdminField label="Water resistance" name="water" value={product?.specs?.WaterResistance || product?.specs?.["Water resistance"]} />
    </div><button className="btn gold">Save product</button> <a className="btn light" href="/admin/products">Cancel</a></form>
  </div></AdminGuard>;
}

function AdminField({ label, name, value, type = "text", ...props }) {
  return <label>{label}<input className="input" name={name} type={type} defaultValue={value ?? ""} {...props} /></label>;
}

function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const notice = useNotice();
  const load = () => api.get("/users").then(setUsers).catch(notice.fail);
  useEffect(() => { load(); }, []);
  const remove = async id => {
    if (!window.confirm("Delete this user?")) return;
    try { await api.delete(`/users/${encodeURIComponent(id)}`); await load(); }
    catch (err) { notice.fail(err); }
  };
  const rows = users.map(user => [user.id, user.name, user.email, user.role, <button className="btn red" onClick={() => remove(user.id)}>Delete</button>]);
  return <AdminGuard section="Users"><div className="admin-content"><h1>Users</h1><p className="sub">Registered customer and admin accounts.</p><Notice error={notice.error} />
    <section className="admin-panel"><AdminTable headers={["ID", "Name", "Email", "Role", "Action"]} rows={rows} /></section></div></AdminGuard>;
}

function AdminCategoriesPage() {
  const [items, setItems] = useState([]);
  const notice = useNotice();
  const load = () => api.get("/categories").then(setItems).catch(notice.fail);
  useEffect(() => { load(); }, []);
  const submit = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await api.post("/categories", { name: data.name.trim(), description: data.description.trim() });
      form.reset();
      await load();
    } catch (err) { notice.fail(err); }
  };
  const remove = async id => {
    if (!window.confirm("Delete this category?")) return;
    try { await api.delete(`/categories/${encodeURIComponent(id)}`); await load(); }
    catch (err) { notice.fail(err); }
  };
  const rows = items.map(item => [item.id, item.name, item.description || "", <button className="btn red" onClick={() => remove(item.id)}>Delete</button>]);
  return <AdminGuard section="Categories"><div className="admin-content"><h1>Categories</h1><Notice error={notice.error} />
    <section className="admin-panel"><form className="category-form" onSubmit={submit}><label htmlFor="category-name">Category name</label><input id="category-name" className="input" name="name" required />
      <label htmlFor="category-description">Description</label><input id="category-description" className="input" name="description" /><button className="btn gold">Add category</button></form></section>
    <section className="admin-panel"><AdminTable headers={["ID", "Name", "Description", "Action"]} rows={rows} /></section>
  </div></AdminGuard>;
}

function AdminOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [selected, setSelected] = useState({});
  const notice = useNotice();
  const load = () => api.get("/orders").then(rows => {
    setOrders(rows.reverse());
    setSelected(Object.fromEntries(rows.map(order => [order.id, order.status])));
  }).catch(notice.fail);
  useEffect(() => { load(); }, []);
  const update = async id => {
    try { await api.patch(`/orders/${encodeURIComponent(id)}`, { status: selected[id] }); await load(); notice.setNotice("Order status updated."); }
    catch (err) { notice.fail(err); }
  };
  const rows = orders.map(order => [
    `#${order.id}`, order.customerName || order.customer || "Customer", new Date(order.date).toLocaleDateString("en-IN"), money(order.total),
    <select className="input" aria-label={`Status for order ${order.id}`} value={selected[order.id] || order.status} onChange={event => setSelected(current => ({ ...current, [order.id]: event.target.value }))}>
      {statuses.map(status => <option key={status}>{status}</option>)}
    </select>,
    <button className="btn gold" onClick={() => update(order.id)}>Update</button>
  ]);
  return <AdminGuard section="Orders"><div className="admin-content"><h1>Orders management</h1><p className="sub">Review orders and update delivery stages.</p><Notice error={notice.error} notice={notice.notice} />
    <section className="admin-panel"><AdminTable headers={["Order", "Customer", "Date", "Amount", "Status", "Action"]} rows={rows} /></section>
    <section className="admin-panel"><h3>Order stages</h3><p>Pending → Confirmed → Shipped → Delivered. Cancelled is an alternate final status.</p></section>
  </div></AdminGuard>;
}

function NotFound() {
  return <Page><h1 className="page-title">Page not found</h1><p>The page you requested does not exist.</p><a className="btn" href="/">Return to the store</a></Page>;
}

export default function App() {
  let path = window.location.pathname.replace(/\/+$/, "") || "/";
  const adminAliases = {
    "/admin/login.html": "/admin/login",
    "/admin/register.html": "/admin/register",
    "/admin/dashboard.html": "/admin",
    "/admin/products.html": "/admin/products",
    "/admin/add-product.html": "/admin/products/edit",
    "/admin/users.html": "/admin/users",
    "/admin/categories.html": "/admin/categories",
    "/admin/orders.html": "/admin/orders"
  };
  const customerAliases = {
    "/index.html": "/",
    "/category.html": "/shop",
    "/product.html": "/product",
    "/login.html": "/login",
    "/register.html": "/register",
    "/cart.html": "/cart",
    "/wishlist.html": "/wishlist",
    "/profile.html": "/profile",
    "/checkout.html": "/checkout",
    "/orders.html": "/orders"
  };
  path = adminAliases[path] || customerAliases[path] || path;
  if (path === "/admin/login") return <AdminLoginPage />;
  if (path === "/admin/register") return <AdminRegisterPage />;
  if (path === "/admin") return <AdminDashboard />;
  if (path === "/admin/products") return <AdminProductsPage />;
  if (path === "/admin/products/new" || path === "/admin/products/edit") return <AdminProductFormPage />;
  if (path === "/admin/users") return <AdminUsersPage />;
  if (path === "/admin/categories") return <AdminCategoriesPage />;
  if (path === "/admin/orders") return <AdminOrdersPage />;
  let page;
  if (path === "/") page = <HomePage />;
  else if (path === "/shop") page = <ShopPage />;
  else if (path === "/product") page = <ProductPage />;
  else if (path === "/login") page = <LoginPage />;
  else if (path === "/register") page = <RegisterPage />;
  else if (path === "/cart") page = <CartPage />;
  else if (path === "/wishlist") page = <WishlistPage />;
  else if (path === "/profile") page = <ProfilePage />;
  else if (path === "/checkout") page = <CheckoutPage />;
  else if (path === "/orders") page = <OrdersPage />;
  else page = <NotFound />;
  return <StoreFrame>{page}</StoreFrame>;
}
