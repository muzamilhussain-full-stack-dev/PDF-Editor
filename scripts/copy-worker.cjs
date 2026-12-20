// Copy pdfjs worker to public/, prepending a Map.getOrInsertComputed
// polyfill: pdfjs-dist 6.x uses it, but it only exists in very new
// browsers, so tools would break on older Chrome/Safari without this.
const fs = require("fs");
const poly = [
  "if(!Map.prototype.getOrInsertComputed){Map.prototype.getOrInsertComputed=function(k,cb){if(!this.has(k))this.set(k,cb(k));return this.get(k);};}",
  "if(!Map.prototype.getOrInsert){Map.prototype.getOrInsert=function(k,v){if(!this.has(k))this.set(k,v);return this.get(k);};}",
  "if(!WeakMap.prototype.getOrInsertComputed){WeakMap.prototype.getOrInsertComputed=function(k,cb){if(!this.has(k))this.set(k,cb(k));return this.get(k);};}",
  "if(!WeakMap.prototype.getOrInsert){WeakMap.prototype.getOrInsert=function(k,v){if(!this.has(k))this.set(k,v);return this.get(k);};}",
  "",
].join("\n");
fs.writeFileSync(
  "public/pdf.worker.min.mjs",
  poly + fs.readFileSync("node_modules/pdfjs-dist/build/pdf.worker.min.mjs", "utf8")
);
