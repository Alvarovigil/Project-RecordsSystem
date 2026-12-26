import assert from "node:assert/strict";
import { test } from "node:test";
import { largeCover, throughOurCover } from "./cover";

test("la portada grande cambia la medida solo donde la medida va en el nombre", () => {
  const small = throughOurCover("https://is1-ssl.mzstatic.com/image/thumb/Music/v4/ab/cd.jpg/1000x1000bb.jpg")!;
  assert.match(decodeURIComponent(largeCover(small)), /cd\.jpg\/2000x2000bb\.jpg$/);
  for (const same of ["/covers/uno.jpg", "data:image/svg+xml;utf8,x", throughOurCover("https://i.discogs.com/a/600x600/b.jpg")!])
    assert.equal(largeCover(same), same);
});
