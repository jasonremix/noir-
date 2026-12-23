// What the browser keeps for us: the cart, the voucher code, a started booking. Some browsers do not allow that (all
// cookies blocked) and throw an error instead. Then it lasts as long as the page is open, and buying still works.
function box(name) {
  const memory = new Map(); // only what the browser refused to keep
  return {
    get(key) {
      if (memory.has(key)) return memory.get(key);
      try { return globalThis[name].getItem(key); } catch { return null; }
    },
    set(key, value) {
      try { globalThis[name].setItem(key, value); memory.delete(key); } catch { memory.set(key, value); }
    },
    remove(key) {
      memory.delete(key);
      try { globalThis[name].removeItem(key); } catch { /* nothing was kept */ }
    },
  };
}
export const local = box("localStorage"); // stays
export const session = box("sessionStorage"); // until the tab is closed
