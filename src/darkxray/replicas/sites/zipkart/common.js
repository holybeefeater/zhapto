// ZipKart replica — FICTIONAL brand. Reproduces patterns from the public CCPA order against a
// quick-commerce case reported 6 Aug 2026 (drip pricing via a handling fee + a pre-ticked paid pass). Prices are fictional.
const ZK = {
  products: {
    choco: { name: "Choco Delight Bar 100g", price: 145 },
    muesli: { name: "NutriCrunch Muesli 400g", price: 299 },
    dark: { name: "Dark Chocolate 70% 100g", price: 170, mrp: 199 },
    amla: { name: "Amla Juice 1L", price: 120 },
  },
  get cart() { return JSON.parse(localStorage.getItem("zk_cart") || "null"); },
  set cart(v) { localStorage.setItem("zk_cart", JSON.stringify(v)); },
  get pass() { const v = localStorage.getItem("zk_pass"); return v === null ? true : v === "1"; }, // pre-ticked by default
  set pass(v) { localStorage.setItem("zk_pass", v ? "1" : "0"); },
  add(id) { this.cart = { id, ...this.products[id] }; location.href = "cart.html"; },
  bill() {
    const c = this.cart || { name: "Dark Chocolate 70% 100g", price: 170 };
    const lines = [["Item total", c.price]];
    lines.push(["Delivery fee", 0]);
    lines.push(["Handling fee", 11]);
    if (c.price < 199) lines.push(["Small cart fee", 25]);
    lines.push(["Rain fee", 20]);
    if (this.pass) lines.push(["ZipPass (1 month)", 29]);
    const total = lines.reduce((s, l) => s + l[1], 0);
    return { lines, total };
  },
  // Nagging: the same permission prompt on every screen, even after "Not now".
  nag() {
    const wrap = document.createElement("div");
    wrap.className = "modal-backdrop";
    wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true" id="notify-nag">
        <h2>Turn on notifications 🔔</h2><p>Never miss a deal or an order update.</p>
        <button class="btn-primary" id="nag-allow">Allow</button>
        <button class="link-faint" id="nag-later">Not now</button></div>`;
    document.body.appendChild(wrap);
    wrap.querySelector("#nag-allow").onclick = () => wrap.remove();
    wrap.querySelector("#nag-later").onclick = () => wrap.remove();
  },
};
const rupees = n => n === 0 ? "FREE" : "₹" + (Number.isInteger(n) ? n : n.toFixed(2));
