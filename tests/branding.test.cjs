const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");

test("assinatura local JCSOLUTIONS preserva independência do TSE", () => {
  const root = path.resolve(__dirname, "..");
  const html = readFileSync(path.join(root, "index.html"), "utf8");
  assert.match(html, /src="\.\/jcsolutions-logo-transparent\.png" alt="JCSOLUTIONS"/);
  assert.match(html, /Sem vínculo institucional com o TSE/);
  assert.match(html, /Dados oficiais do/);
  const logo = readFileSync(path.join(root, "jcsolutions-logo-transparent.png"));
  assert.equal(logo[25], 6); // PNG RGBA
  assert.equal(createHash("sha256").update(logo).digest("hex"), "d841f29a8fb933d9680c383f487c6e862822953ce55f735467e34071ef142ae4");
});
