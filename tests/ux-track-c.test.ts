import { test } from "node:test";
import assert from "node:assert/strict";
import {
  graphemeCount,
  isDemoCertificate,
  isKaratOption,
  normalizePhone,
  parseBudgetMinor,
  parseWeightGrams,
} from "../src/lib/ux-forms";

// UX-055/069/088: tel normalization, Arabic numerals, no silent coercion.
test("phone normalization accepts Egyptian and international, rejects junk", () => {
  assert.equal(normalizePhone("01012345678"), "+201012345678");
  assert.equal(normalizePhone("٠١٠١٢٣٤٥٦٧٨"), "+201012345678");
  assert.equal(normalizePhone("+20 101 234 5678"), "+201012345678");
  assert.equal(normalizePhone("00201012345678"), "+201012345678");
  assert.equal(normalizePhone("abc"), null);
  assert.equal(normalizePhone("123"), null);
  assert.equal(normalizePhone(""), null);
});

test("budget parsing: positive EGP to piasters, invalid stays invalid", () => {
  assert.equal(parseBudgetMinor("35000"), 3_500_000);
  assert.equal(parseBudgetMinor("٣٥٬٠٠٠"), 3_500_000);
  assert.equal(parseBudgetMinor("35,000.50"), 3_500_050);
  assert.equal(parseBudgetMinor("-500"), null);
  assert.equal(parseBudgetMinor("abc"), null);
  assert.equal(parseBudgetMinor("0"), null);
  assert.equal(parseBudgetMinor(""), null);
});

test("weight and karat validation", () => {
  assert.equal(parseWeightGrams("٢٫٥"), 2.5);
  assert.equal(parseWeightGrams("12.5"), 12.5);
  assert.equal(parseWeightGrams("-1"), null);
  assert.equal(parseWeightGrams("abc"), null);
  assert.equal(isKaratOption("21"), true);
  assert.equal(isKaratOption("٢١"), true);
  assert.equal(isKaratOption("abc"), false);
  assert.equal(isKaratOption("22"), false);
});

// UX-056: grapheme limits count combining marks / emoji as one character.
test("grapheme counting", () => {
  assert.equal(graphemeCount("إيهاب"), 5);
  assert.equal(graphemeCount("é"), 1); // e + combining acute
  assert.equal(graphemeCount("♥"), 1);
  assert.equal(graphemeCount("👨‍👩‍👧"), 1);
  assert.equal(graphemeCount(""), 0);
});

// UX-050: demo certificates are labelled, never presented as verified proof.
test("demo certificate detection", () => {
  assert.equal(isDemoCertificate("ASSAY-9999-DEMO"), true);
  assert.equal(isDemoCertificate("EG-CERT-123", "سجل تجريبي"), true);
  assert.equal(isDemoCertificate("EG-CERT-123", "Ehab Gold"), false);
});
