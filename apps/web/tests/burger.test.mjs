import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

test("the 3D hero ships with eight independently movable layers and embedded assets", () => {
  const bytes = readFileSync(new URL("../public/models/burger.glb", import.meta.url));
  assert.equal(bytes.toString("ascii", 0, 4), "glTF");
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const gltf = JSON.parse(bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)));
  const root = gltf.nodes.find((node) => node.name === "Burger");
  assert.deepEqual(root.children.map((i) => gltf.nodes[i].name).sort(), [
    "bun_bottom", "bun_top", "cheese_1", "cheese_2",
    "onions", "patty_1", "patty_2", "pickles",
  ]);
  assert.ok(gltf.images.length > 0);
  for (const image of gltf.images) assert.ok(gltf.bufferViews[image.bufferView]);
  for (const buffer of gltf.buffers) assert.equal(buffer.uri, undefined);
});
