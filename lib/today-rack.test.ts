import test from "node:test";
import assert from "node:assert/strict";
import { dayNumber, todayRack } from "./today-rack";
import type { ListWithRecord } from "./data/types";

const rack = (id: string, itemCount = 10, kind = "custom") => ({ id, itemCount, kind }) as ListWithRecord;

test("el mismo todo el día, aunque cambie el orden; otro al día siguiente", () => {
  const lists = [rack("b"), rack("a"), rack("c")];
  const day = dayNumber(new Date(2026, 11, 27, 9));
  assert.equal(dayNumber(new Date(2026, 11, 27, 23, 59)), day);
  assert.equal(todayRack(lists, day)?.id, todayRack([...lists].reverse(), day)?.id);
  assert.equal(dayNumber(new Date(2026, 11, 28)), day + 1);
  const week = new Set([0, 1, 2].map((d) => todayRack(lists, day + d)?.id));
  assert.equal(week.size, 3);
});

test("ni colecciones enteras, ni deseos, ni racks con cuatro portadas", () => {
  assert.equal(todayRack([rack("a", 90, "collection"), rack("b", 9, "wishlist"), rack("c", 4)], 3), null);
  assert.equal(todayRack([], 3), null);
});
