import { test } from "node:test";
import assert from "node:assert/strict";
import { barcodeLength, cleanBarcode } from "./barcode";

test("el mismo código con y sin el cero de delante es uno", () => {
  assert.equal(cleanBarcode("0075992731324"), cleanBarcode("075992731324"));
});

test("espacios y guiones no cuentan, y un código europeo no se toca", () => {
  assert.equal(cleanBarcode("5 099902-987613"), "5099902987613");
  assert.equal(cleanBarcode("01234565"), "01234565");
});

test("corto, largo y bien", () => {
  assert.equal(barcodeLength("1234"), "short");
  assert.equal(barcodeLength("0075 9927 31324"), "ok");
  assert.equal(barcodeLength("12345678901234567890"), "long");
});
