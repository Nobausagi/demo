#!/usr/bin/env node

console.error("pattern-based generate.js は廃止されました。");
console.error("今後は参照PPTXを analyze して design-spec.json と fixed-slides/ を作成し、pptx-{company} skill で表紙/ヘッダー固定流用 + 本文生成の流れを使ってください。");
console.error("例:");
console.error("  node workflow.js analyze ref-01.pptx ref-02.pptx --company acme");
console.error("  node workflow.js init-skill references/acme/reference.pptx --company acme");
process.exit(1);
