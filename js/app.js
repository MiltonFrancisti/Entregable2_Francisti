/*
  app.js - Simulador Interactivo de Carrito (Entrega 2)
  - Interactúa con el DOM.
  - Guarda y lee carrito y órdenes desde localStorage.
  - No usa prompt/alert/console para la interacción principal.
*/

/* -------------------------
   Utilidades y constantes
   ------------------------- */
const SELECTORS = {
  productsList: '#products-list',
  cartCount: '#cart-count',
  btnViewProducts: '#btn-view-products',
  btnViewCart: '#btn-view-cart',
  productsSection: '#products-section',
  cartSection: '#cart-section',
  cartItems: '#cart-items',
  subtotal: '#subtotal',
  discount: '#discount',
  total: '#total',
  coupon: '#coupon',
  cartForm: '#cart-form',
  btnClearCart: '#btn-clear-cart',
  ordersList: '#orders-list',
  ordersSection: '#orders-section'
};

const STORAGE_KEYS = {
  CART: 'simulator_cart_v1',
  ORDERS: 'simulator_orders_v1'
};

let products = []; // cargado desde data/products.json
let cart = loadFromStorage(STORAGE_KEYS.CART) || {}; // { productId: qty }
let orders = loadFromStorage(STORAGE_KEYS.ORDERS) || []; // array de órdenes

/* -------------------------
   Inicialización
   ------------------------- */
document.addEventListener('DOMContentLoaded', async () => {
  bindNavigation();
  await loadProducts();
  renderProducts();
  renderCartCount();
  bindCartForm();
  renderCartSection();
  renderOrders();
});

/* -------------------------
   Fetch local data (simulado)
   ------------------------- */
async function loadProducts(){
  // Intentamos cargar un archivo local 'data/products.json'
  try{
    const resp = await fetch('data/products.json', {cache: "no-store"});
    products = await resp.json();
  }catch(e){
    // Si falla, cargamos una lista por defecto (incluida en el código)
    products = [
      {id:1,name:'Producto A',price:100,img:''},
      {id:2,name:'Producto B',price:200,img:''}
    ];
  }
}

/* -------------------------
   Renderizado de productos
   ------------------------- */
function renderProducts(){
  const container = document.querySelector(SELECTORS.productsList);
  container.innerHTML = '';
  products.forEach(product => {
    const card = document.createElement('article');
    card.className = 'product-card';
    card.innerHTML = `
      <div class="product-info">
        <h3>${escapeHtml(product.name)}</h3>
        <p>Precio: <strong>${formatMoney(product.price)}</strong> $</p>
      </div>
      <div class="product-actions">
        <input type="number" min="1" value="1" class="qty" data-product-id="${product.id}" aria-label="Cantidad ${product.name}">
        <button class="btn primary add-to-cart" data-product-id="${product.id}">Agregar</button>
      </div>
    `;
    container.appendChild(card);
  });

  // Delegación de eventos para botones 'Agregar'
  container.addEventListener('click', (e) => {
    const btn = e.target.closest('.add-to-cart');
    if(!btn) return;
    const id = Number(btn.dataset.productId);
    const qtyInput = container.querySelector(`.qty[data-product-id="${id}"]`);
    const qty = Math.max(1, Number(qtyInput.value) || 1);
    addToCart(id, qty);
  });
}

/* -------------------------
   Carrito: agregar, quitar, actualizar
   ------------------------- */
function addToCart(productId, quantity){
  const id = String(productId);
  const currentQty = cart[id] || 0;
  cart[id] = currentQty + Number(quantity);
  saveToStorage(STORAGE_KEYS.CART, cart);
  renderCartCount();
  renderCartSection();
}

function removeFromCart(productId){
  const id = String(productId);
  delete cart[id];
  saveToStorage(STORAGE_KEYS.CART, cart);
  renderCartCount();
  renderCartSection();
}

function updateCartQuantity(productId, quantity){
  const id = String(productId);
  if(quantity <= 0){ removeFromCart(productId); return; }
  cart[id] = Number(quantity);
  saveToStorage(STORAGE_KEYS.CART, cart);
  renderCartCount();
  renderCartSection();
}

/* -------------------------
   Render del carrito
   ------------------------- */
function renderCartSection(){
  const cartSection = document.querySelector(SELECTORS.cartSection);
  const itemsContainer = document.querySelector(SELECTORS.cartItems);
  itemsContainer.innerHTML = '';

  const cartEntries = Object.entries(cart);
  if(cartEntries.length === 0){
    itemsContainer.innerHTML = '<p>El carrito está vacío. Agrega productos desde la pestaña <strong>Productos</strong>.</p>';
    updateTotals(0,0);
    return;
  }

  cartEntries.forEach(([id, qty]) => {
    const product = products.find(p => p.id === Number(id)) || {name:'Producto desconocido', price:0, img:''};
    const item = document.createElement('div');
    item.className = 'cart-item';
    item.innerHTML = `
      <div>
        <strong>${escapeHtml(product.name)}</strong>
        <div style="color:var(--muted);font-size:14px">Precio unitario: ${formatMoney(product.price)} $</div>
      </div>
      <div>
        <input type="number" min="0" value="${qty}" class="qty-input" data-product-id="${id}" aria-label="Cantidad ${product.name}">
        <div style="font-size:14px;color:var(--muted);margin-top:6px">Subtotal: <span class="item-subtotal">${formatMoney(product.price * qty)}</span> $</div>
      </div>
      <button class="btn remove-item" data-product-id="${id}" aria-label="Eliminar ${product.name}">✕</button>
    `;
    itemsContainer.appendChild(item);
  });

  // Eventos dentro del contenedor de items
  itemsContainer.addEventListener('click', (e) => {
    const btn = e.target.closest('.remove-item');
    if(!btn) return;
    const id = Number(btn.dataset.productId);
    removeFromCart(id);
  });

  itemsContainer.addEventListener('input', (e) => {
    const input = e.target.closest('.qty-input');
    if(!input) return;
    const id = Number(input.dataset.productId);
    const qty = Math.max(0, Number(input.value) || 0);
    updateCartQuantity(id, qty);
  });

  // Calcular totales y mostrar
  const totals = calculateTotals();
  updateTotals(totals.subtotal, totals.discount);
}

/* -------------------------
   Totales y cupón
   ------------------------- */
function calculateTotals(){
  let subtotal = 0;
  Object.entries(cart).forEach(([id, qty]) => {
    const product = products.find(p => p.id === Number(id));
    if(!product) return;
    subtotal += product.price * qty;
  });
  const couponVal = (document.querySelector(SELECTORS.coupon)?.value || '').trim().toUpperCase();
  let discount = 0;
  // Regla: si coupon == PRIMER10 => 10% de descuento sobre subtotal, pero solo si orders está vacío (simula "primer compra")
  if(couponVal === 'PRIMER10' && orders.length === 0){
    discount = subtotal * 0.10;
  }
  return { subtotal, discount, total: subtotal - discount };
}

function updateTotals(subtotal, discount){
  document.querySelector(SELECTORS.subtotal).textContent = formatMoney(subtotal);
  document.querySelector(SELECTORS.discount).textContent = formatMoney(discount);
  document.querySelector(SELECTORS.total).textContent = formatMoney(subtotal - discount);
}

/* -------------------------
   Formulario del carrito (simular compra)
   ------------------------- */
function bindCartForm(){
  const form = document.querySelector(SELECTORS.cartForm);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    // Validación: carrito no vacío
    if(Object.keys(cart).length === 0){
      // mostrar mensaje en DOM en lugar de alert
      showTemporaryMessage('El carrito está vacío. Agrega productos antes de simular la compra.', 'warning');
      return;
    }
    // calcular totales
    const totals = calculateTotals();
    // Crear orden simulada
    const order = {
      id: Date.now(),
      date: new Date().toISOString(),
      items: Object.entries(cart).map(([id, qty]) => {
        const p = products.find(x => x.id === Number(id)) || {name:'--', price:0};
        return { id: Number(id), name: p.name, price: p.price, qty: Number(qty) };
      }),
      subtotal: totals.subtotal,
      discount: totals.discount,
      total: totals.total
    };
    // Guardar orden y vaciar carrito
    orders.push(order);
    saveToStorage(STORAGE_KEYS.ORDERS, orders);
    cart = {};
    saveToStorage(STORAGE_KEYS.CART, cart);
    renderCartCount();
    renderCartSection();
    renderOrders();
    showTemporaryMessage('Compra simulada correctamente y guardada en localStorage ✔', 'success');
  });

  // Cupón: recalcular cuando cambie
  const couponInput = document.querySelector(SELECTORS.coupon);
  couponInput.addEventListener('input', () => {
    const totals = calculateTotals();
    updateTotals(totals.subtotal, totals.discount);
  });

  // Vaciar carrito
  document.querySelector(SELECTORS.btnClearCart).addEventListener('click', () => {
    cart = {};
    saveToStorage(STORAGE_KEYS.CART, cart);
    renderCartCount();
    renderCartSection();
    showTemporaryMessage('Carrito vaciado.', 'info');
  });
}

/* -------------------------
   Órdenes (render)
   ------------------------- */
function renderOrders(){
  const section = document.querySelector(SELECTORS.ordersSection);
  const list = document.querySelector(SELECTORS.ordersList);
  list.innerHTML = '';
  if(orders.length === 0){ section.classList.add('hidden'); return; }
  section.classList.remove('hidden');
  orders.slice().reverse().forEach(order => {
    const li = document.createElement('li');
    li.className = 'order-item';
    li.innerHTML = `<strong>Orden #${order.id}</strong> - ${new Date(order.date).toLocaleString()}<br>
      Items: ${order.items.map(i=>`${i.qty}x ${escapeHtml(i.name)}`).join(', ')}<br>
      Total: ${formatMoney(order.total)} $ (Descuento: ${formatMoney(order.discount)} $)
    `;
    list.appendChild(li);
  });
}

/* -------------------------
   Navegación entre vistas
   ------------------------- */
function bindNavigation(){
  const btnProducts = document.querySelector(SELECTORS.btnViewProducts);
  const btnCart = document.querySelector(SELECTORS.btnViewCart);
  btnProducts.addEventListener('click', () => { showSection('products'); });
  btnCart.addEventListener('click', () => { showSection('cart'); });
}

function showSection(name){
  const productsSection = document.querySelector(SELECTORS.productsSection);
  const cartSection = document.querySelector(SELECTORS.cartSection);
  const btnProducts = document.querySelector(SELECTORS.btnViewProducts);
  const btnCart = document.querySelector(SELECTORS.btnViewCart);
  if(name === 'products'){
    productsSection.classList.remove('hidden');
    cartSection.classList.add('hidden');
    btnProducts.classList.add('active');
    btnCart.classList.remove('active');
  }else{
    productsSection.classList.add('hidden');
    cartSection.classList.remove('hidden');
    btnProducts.classList.remove('active');
    btnCart.classList.add('active');
  }
}

/* -------------------------
   Contadores y helpers
   ------------------------- */
function renderCartCount(){
  const count = Object.values(cart).reduce((a,b)=>a+Number(b),0);
  document.querySelector(SELECTORS.cartCount).textContent = count;
}

/* -------------------------
   Storage helpers
   ------------------------- */
function saveToStorage(key, value){
  localStorage.setItem(key, JSON.stringify(value));
}
function loadFromStorage(key){
  try{
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  }catch(e){ return null; }
}

/* -------------------------
   UI helpers
   ------------------------- */
function formatMoney(n){
  return Number(n).toFixed(2);
}
function escapeHtml(str){
  if(!str) return '';
  return String(str).replace(/[&<>"']/g, function(m){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]); });
}

/* Temporary message rendered in header (no alerts) */
function showTemporaryMessage(text, type='info'){
  // Create or reuse container
  let msg = document.querySelector('.site-message');
  if(!msg){
    msg = document.createElement('div');
    msg.className = 'site-message';
    msg.style.position = 'fixed';
    msg.style.right = '20px';
    msg.style.bottom = '20px';
    msg.style.padding = '10px 14px';
    msg.style.borderRadius = '10px';
    msg.style.boxShadow = '0 8px 18px rgba(0,0,0,0.12)';
    msg.style.zIndex = 1200;
    document.body.appendChild(msg);
  }
  msg.textContent = text;
  msg.style.background = (type==='success') ? '#e6ffef' : (type==='warning' ? '#fff4e5' : '#eef2ff');
  msg.style.color = '#111';
  // disappear after 3s
  setTimeout(() => { if(msg) msg.remove(); }, 3000);
}
