import { test } from "node:test";
import assert from "node:assert/strict";
import { clamp, moveBy, pictureRect, readNumber } from "../glass-zoom.js";

test("contain: a square photo in a wide box gets empty space left and right", () => {
  assert.deepEqual(pictureRect({ width: 400, height: 200 }, { width: 1000, height: 1000 }, "contain"), { x: 100, y: 0, width: 200, height: 200 });
});
test("cover: a square photo in a wide box is cut at the top and bottom", () => {
  assert.deepEqual(pictureRect({ width: 400, height: 200 }, { width: 1000, height: 1000 }, "cover"), { x: 0, y: -100, width: 400, height: 400 });
});
test("fill, and a photo without a size, use the whole box", () => {
  const all = { x: 0, y: 0, width: 400, height: 200 };
  assert.deepEqual(pictureRect({ width: 400, height: 200 }, { width: 10, height: 10 }), all);
  assert.deepEqual(pictureRect({ width: 400, height: 200 }, { width: 0, height: 0 }, "contain"), all);
});
test("arrow keys move the lens and stop at the edge", () => {
  assert.deepEqual(moveBy({ x: 0.5, y: 0.5 }, "ArrowLeft", 0.25), { x: 0.25, y: 0.5 });
  assert.deepEqual(moveBy({ x: 0.5, y: 1 }, "ArrowDown", 0.25), { x: 0.5, y: 1 });
  assert.deepEqual(moveBy({ x: 0.5, y: 0.5 }, "Tab"), { x: 0.5, y: 0.5 });
});
test("wrong attribute values fall back, large ones are limited", () => {
  assert.equal(readNumber("big", 2.5, 1.2, 8), 2.5);
  assert.equal(readNumber(null, 200, 80, 480), 200);
  assert.equal(readNumber("50", 2.5, 1.2, 8), 8);
  assert.equal(readNumber("180px", 200, 80, 480), 180);
  assert.equal(clamp(-1, 0, 1), 0);
});
