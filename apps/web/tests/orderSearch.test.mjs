import test from "node:test";
import assert from "node:assert/strict";
import { orderSearch } from "../src/lib/orderSearch.ts";

test("sales staff can search by phone, name or reference", () => {
  for (const role of ["owner", "manager", "cashier"]) {
    assert.deepEqual(orderSearch(role, " +213 555 "), {
      label: "customerSearch",
      maxLength: 80,
      suffix: "&q=%2B213%20555",
    });
    const { suffix } = orderSearch(role, "أحمد &page=9");
    const params = new URLSearchParams("page=1&status=PENDING" + suffix);
    assert.equal(params.get("q"), "أحمد &page=9");
    assert.deepEqual(params.getAll("page"), ["1"]);
    assert.equal(params.get("status"), "PENDING");
  }
});

test("non-sales and unknown roles only search references", () => {
  for (const role of ["driver", "kitchen", "unknown"]) {
    assert.deepEqual(orderSearch(role, " AB#12 "), {
      label: "search",
      maxLength: 40,
      suffix: "&reference=AB%2312",
    });
  }
});

test("clearing search omits the optional filter entirely", () => {
  for (const role of ["owner", "driver"]) {
    assert.equal(orderSearch(role, "  ").suffix, "");
    assert.equal(orderSearch(role, "").suffix, "");
  }
});
