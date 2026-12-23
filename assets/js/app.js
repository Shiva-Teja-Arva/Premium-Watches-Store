const $ = s => document.querySelector(s);
const money = n => new Intl.NumberFormat("en-IN", {style:"currency",currency:"INR",maximumFractionDigits:0}).format(Number(n||0));
const currentUser = () => { try { return JSON.parse(localStorage.getItem("cv_currentUser")); } catch { return null; } };
const setSession = u => localStorage.setItem("cv_currentUser", JSON.stringify({id:u.id,name:u.name,email:u.email,role:u.role}));
const safe = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function loadShell() {
  const nav = $("#navbarMount"), footer = $("#footerMount");
  if (nav) nav.innerHTML = await (await fetch("components/navbar.html")).text();
  if (footer) footer.innerHTML = await (await fetch("components/footer.html")).text();
  $("#menuToggle")?.addEventListener("click", () => $("#mainNav")?.classList.toggle("open"));
  $("#logoutButton")?.addEventListener("click", () => { localStorage.removeItem("cv_currentUser"); location.href="index.html"; });
  if (currentUser()) { if ($("#accountLink")) $("#accountLink").textContent=currentUser().name.split(" ")[0]; if ($("#logoutButton")) $("#logoutButton").hidden=false; }
  await updateCartCount();
}
async function updateCartCount() {
  if (!currentUser()) return;
  const carts = await API.get(`/carts?userId=${currentUser().id}`);
  if ($("#cartCount")) $("#cartCount").textContent=(carts[0]?.items||[]).reduce((s,x)=>s+Number(x.qty),0);
}
const getProducts = () => API.get("/products");
const getProduct = id => API.get(`/products/${encodeURIComponent(id)}`);
function productCard(p) {
  return `<article class="product-card"><span class="tag">${safe(p.tag||p.category)}</span><button class="heart" data-wish="${p.id}">♡</button><a href="product.html?id=${p.id}"><img src="${safe(p.image)}" alt="${safe(p.name)}"></a><div class="product-info"><small>${safe(p.brand)}</small><h3>${safe(p.name)}</h3><b>${money(p.price)}</b> <span class="old-price">${money(p.oldPrice)}</span><div class="actions"><a class="btn btn-outline" href="product.html?id=${p.id}">Details</a><button class="btn btn-dark" data-add="${p.id}">Add to bag</button></div></div></article>`;
}
async function renderFeatured() { if ($("#featuredGrid")) $("#featuredGrid").innerHTML=(await getProducts()).slice(0,4).map(productCard).join(""); }
async function renderCategory() {
  if (!$("#categoryGrid")) return;
  const category=new URLSearchParams(location.search).get("category")||"All", search=$("#productSearch")?.value.toLowerCase()||"", sort=$("#sortProducts")?.value||"";
  let list=(await getProducts()).filter(p=>(category==="All"||p.category===category)&&(`${p.name} ${p.brand}`.toLowerCase().includes(search)));
  if(sort==="low")list.sort((a,b)=>a.price-b.price); if(sort==="high")list.sort((a,b)=>b.price-a.price);
  if($("#categoryTitle"))$("#categoryTitle").textContent=category==="All"?"All Watches":category;
  $("#categoryGrid").innerHTML=list.length?list.map(productCard).join(""):`<div class="empty-state">No watches found.</div>`;
}
async function renderProduct() {
  if (!$("#productDetail")) return;
  const id=new URLSearchParams(location.search).get("id"); if(!id)return;
  const p=await getProduct(id);
  $("#productDetail").innerHTML=`<div class="detail-image"><img src="${safe(p.image)}" alt="${safe(p.name)}"></div><div class="detail-copy"><div class="eyebrow">${safe(p.brand)} · ${safe(p.category)}</div><h1>${safe(p.name)}</h1><p>${safe(p.description||"")}</p><h2>${money(p.price)} <span class="old-price">${money(p.oldPrice)}</span></h2><p class="muted">Available stock: ${p.stock}</p><div class="actions"><button class="btn btn-dark" data-add="${p.id}">Add to bag</button><button class="btn btn-outline" data-wish="${p.id}">♡ Wishlist</button></div><h3>Specifications</h3>${Object.entries(p.specs||{}).map(([k,v])=>`<div class="spec-row"><span>${safe(k)}</span><b>${safe(v)}</b></div>`).join("")}</div>`;
}
async function customerRecord(collection) { if(!currentUser())return null; return (await API.get(`/${collection}?userId=${currentUser().id}`))[0]||null; }
async function addToCart(id) {
  if(!currentUser()){location.href="login.html";return;}
  const p=await getProduct(id); if(Number(p.stock)<=0)return alert("Out of stock");
  let cart=await customerRecord("carts"); if(!cart)cart=await API.post("/carts",{userId:currentUser().id,items:[]});
  const items=[...(cart.items||[])], found=items.find(x=>String(x.productId)===String(id));
  if(found)found.qty=Math.min(found.qty+1,Number(p.stock)); else items.push({productId:p.id,qty:1});
  await API.patch(`/carts/${cart.id}`,{items}); await updateCartCount(); alert("Added to shopping bag.");
}
async function toggleWishlist(id) {
  if(!currentUser()){location.href="login.html";return;}
  let w=await customerRecord("wishlists"); if(!w)w=await API.post("/wishlists",{userId:currentUser().id,productIds:[]});
  let ids=[...(w.productIds||[])]; ids=ids.some(x=>String(x)===String(id))?ids.filter(x=>String(x)!==String(id)):[...ids,Number(id)];
  await API.patch(`/wishlists/${w.id}`,{productIds:ids}); if($("#wishlistGrid"))await renderWishlist(); alert("Wishlist updated.");
}
async function renderCart() {
  if(!$("#cartContent"))return; if(!currentUser())return $("#cartContent").innerHTML=`<div class="empty-state"><h2>Sign in to view your bag</h2><a class="btn" href="login.html">Login</a></div>`;
  const c=await customerRecord("carts"), ps=await getProducts(), items=(c?.items||[]).map(i=>({...i,p:ps.find(p=>String(p.id)===String(i.productId))})).filter(i=>i.p);
  if(!items.length)return $("#cartContent").innerHTML=`<div class="empty-state"><h2>Your bag is empty</h2><a class="btn" href="category.html">Explore watches</a></div>`;
  const total=items.reduce((s,i)=>s+i.p.price*i.qty,0);
  $("#cartContent").innerHTML=`<div class="two-col"><div class="table-wrap"><table><tr><th>Watch</th><th>Price</th><th>Qty</th><th>Action</th></tr>${items.map(i=>`<tr><td>${safe(i.p.name)}</td><td>${money(i.p.price)}</td><td><button data-qty="${i.p.id}" data-delta="-1">−</button> ${i.qty} <button data-qty="${i.p.id}" data-delta="1">+</button></td><td><button data-remove="${i.p.id}">Remove</button></td></tr>`).join("")}</table></div><aside class="summary-card"><h3>Order summary</h3><p>Total: <b>${money(total)}</b></p><a class="btn" href="checkout.html">Proceed to checkout</a></aside></div>`;
}
async function changeQty(id,delta){const c=await customerRecord("carts");if(!c)return;let items=[...c.items],item=items.find(x=>String(x.productId)===String(id));item.qty+=delta;if(item.qty<=0)items=items.filter(x=>String(x.productId)!==String(id));await API.patch(`/carts/${c.id}`,{items});await renderCart();await updateCartCount();}
async function removeCartItem(id){const c=await customerRecord("carts");if(!c)return;await API.patch(`/carts/${c.id}`,{items:c.items.filter(x=>String(x.productId)!==String(id))});await renderCart();await updateCartCount();}
async function renderWishlist(){if(!$("#wishlistGrid"))return;if(!currentUser())return $("#wishlistGrid").innerHTML=`<div class="empty-state"><a href="login.html">Login to view wishlist</a></div>`;const w=await customerRecord("wishlists"),ps=await getProducts(),ids=w?.productIds||[];const list=ps.filter(p=>ids.some(id=>String(id)===String(p.id)));$("#wishlistGrid").innerHTML=list.length?list.map(productCard).join(""):`<div class="empty-state">Your wishlist is empty.</div>`;}
async function registerCustomer(e){e.preventDefault();const f=e.target,email=f.email.value.trim().toLowerCase();if(f.password.value!==f.confirmPassword.value)return alert("Passwords do not match.");if((await API.get(`/users?email=${encodeURIComponent(email)}`)).length)return alert("Email already registered.");const u=await API.post("/users",{name:f.fullName.value.trim(),email,password:f.password.value,role:"customer"});setSession(u);location.href="index.html";}
async function loginCustomer(e){e.preventDefault();const f=e.target,email=f.email.value.trim().toLowerCase();const users=await API.get(`/users?email=${encodeURIComponent(email)}&password=${encodeURIComponent(f.password.value)}&role=customer`);if(!users.length)return alert("Invalid email or password.");setSession(users[0]);location.href="index.html";}
async function renderProfile(){if(!$("#profileContent"))return;if(!currentUser())return $("#profileContent").innerHTML=`<div class="empty-state"><a href="login.html">Login to view profile</a></div>`;const u=await API.get(`/users/${currentUser().id}`);$("#profileContent").innerHTML=`<div class="summary-card"><h2>${safe(u.name)}</h2><p>${safe(u.email)}</p><form id="profileForm"><label>Full name</label><input class="field" name="name" value="${safe(u.name)}" required><button class="btn">Update profile</button></form></div>`;}
async function updateProfile(e){e.preventDefault();const u=await API.patch(`/users/${currentUser().id}`,{name:e.target.name.value.trim()});setSession(u);await renderProfile();alert("Profile updated.");}
async function renderCheckout(){if(!$("#checkoutContent"))return;if(!currentUser())return $("#checkoutContent").innerHTML=`<div class="empty-state"><a href="login.html">Login to continue</a></div>`;const c=await customerRecord("carts"),ps=await getProducts(),items=(c?.items||[]).map(i=>({...i,p:ps.find(p=>String(p.id)===String(i.productId))})).filter(i=>i.p);if(!items.length)return $("#checkoutContent").innerHTML=`<div class="empty-state">Your cart is empty.</div>`;const total=items.reduce((s,i)=>s+i.p.price*i.qty,0);$("#checkoutContent").innerHTML=`<div class="two-col"><form id="checkoutForm" class="summary-card"><h2>Delivery details</h2><label>Full name</label><input class="field" name="name" value="${safe(currentUser().name)}" required><label>Phone</label><input class="field" name="phone" pattern="[0-9]{10}" required><label>Address</label><textarea name="address" required></textarea><label>City</label><input class="field" name="city" required><label>PIN code</label><input class="field" name="pincode" pattern="[0-9]{6}" required><label>Payment</label><select name="payment"><option>Cash on Delivery</option><option>UPI (demo)</option><option>Card (demo)</option></select><button class="btn">Place order</button></form><aside class="summary-card"><h2>Order summary</h2><h3>${money(total)}</h3><p class="muted">Payment is simulated for this academic project.</p></aside></div>`;}
async function placeOrder(e){e.preventDefault();const c=await customerRecord("carts"),ps=await getProducts(),items=(c?.items||[]).map(i=>({...i,p:ps.find(p=>String(p.id)===String(i.productId))})).filter(i=>i.p);if(!items.length)return alert("Your cart is empty.");for(const i of items)if(i.qty>Number(i.p.stock))return alert(`Insufficient stock: ${i.p.name}`);const total=items.reduce((s,i)=>s+i.p.price*i.qty,0),f=e.target;const o=await API.post("/orders",{customerId:currentUser().id,customerName:f.name.value,email:currentUser().email,phone:f.phone.value,date:new Date().toISOString(),items:items.map(i=>({productId:i.p.id,name:i.p.name,image:i.p.image,price:i.p.price,qty:i.qty})),total,status:"Pending",address:f.address.value,city:f.city.value,pincode:f.pincode.value,payment:f.payment.value});for(const i of items)await API.patch(`/products/${i.p.id}`,{stock:i.p.stock-i.qty});await API.patch(`/carts/${c.id}`,{items:[]});location.href=`orders.html?placed=${o.id}`;}
async function renderOrders(){if(!$("#ordersContent"))return;if(!currentUser())return $("#ordersContent").innerHTML=`<div class="empty-state"><a href="login.html">Login to view orders</a></div>`;const orders=await API.get(`/orders?customerId=${currentUser().id}`);$("#ordersContent").innerHTML=orders.reverse().map(o=>`<div class="summary-card"><b>Order #${o.id}</b> <span class="status">${safe(o.status)}</span><p class="muted">${new Date(o.date).toLocaleString("en-IN")}</p><p>${o.items.map(i=>`${safe(i.name)} × ${i.qty}`).join(", ")}</p><h3>${money(o.total)}</h3><div class="steps">${["Pending","Confirmed","Shipped","Delivered"].map(s=>`<span>${s}</span>`).join("")}</div></div><br>`).join("")||`<div class="empty-state">No orders yet.</div>`;}
document.addEventListener("click",e=>{const a=e.target.closest("[data-add]"),w=e.target.closest("[data-wish]"),q=e.target.closest("[data-qty]"),r=e.target.closest("[data-remove]");if(a)addToCart(a.dataset.add).catch(x=>alert(x.message));if(w)toggleWishlist(w.dataset.wish).catch(x=>alert(x.message));if(q)changeQty(q.dataset.qty,Number(q.dataset.delta));if(r)removeCartItem(r.dataset.remove);});
document.addEventListener("submit",e=>{if(e.target.id==="registerForm")registerCustomer(e).catch(x=>alert(x.message));if(e.target.id==="loginForm")loginCustomer(e).catch(x=>alert(x.message));if(e.target.id==="checkoutForm")placeOrder(e).catch(x=>alert(x.message));if(e.target.id==="profileForm")updateProfile(e).catch(x=>alert(x.message));});
document.addEventListener("DOMContentLoaded",async()=>{try{await loadShell();await Promise.all([renderFeatured(),renderCategory(),renderProduct(),renderCart(),renderWishlist(),renderProfile(),renderCheckout(),renderOrders()]);$("#productSearch")?.addEventListener("input",renderCategory);$("#sortProducts")?.addEventListener("change",renderCategory);}catch(err){console.error(err);if($("#apiError"))$("#apiError").textContent="Cannot connect to JSON Server. Start it with npm run api.";}});
