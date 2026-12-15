import { test } from "node:test";
import assert from "node:assert/strict";
import { TOUR, merchUrl } from "../public/assets/js/tour-data.js";

// The "Merch" menu item and section only appear when merchUrl() returns a link.

test("merch: hidden while the shop is not open", () => {
  assert.equal(merchUrl({ open: false, url: "https://shop.zaeven.eu" }), null);
  assert.equal(merchUrl({ url: "https://shop.zaeven.eu" }), null);
  assert.equal(merchUrl({ open: "true", url: "https://shop.zaeven.eu" }), null);
  assert.equal(merchUrl(null), null);
});

test("merch: open shop gives its https link, nothing else", () => {
  assert.equal(merchUrl({ open: true, url: "https://shop.zaeven.eu" }), "https://shop.zaeven.eu/");
  assert.equal(merchUrl({ open: true, url: "http://shop.zaeven.eu" }), null);
  assert.equal(merchUrl({ open: true, url: "javascript:alert(1)" }), null);
  assert.equal(merchUrl({ open: true, url: "" }), null);
  assert.equal(merchUrl({ open: true, url: "shop.zaeven.eu" }), null);
});

test("merch: the tour data holds a shop link that works once open is switched on", () => {
  assert.equal(typeof TOUR.merch.open, "boolean");
  assert.ok(merchUrl({ ...TOUR.merch, open: true }), "merch.url must be a full https:// address");
});
