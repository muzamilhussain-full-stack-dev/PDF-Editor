// pdfjs-dist 6.x uses Map.getOrInsertComputed, which only exists in very
// new browsers. Polyfill it so the tools also work on older Chrome/Safari.
// (The pdfjs worker gets the same polyfill via scripts/copy-worker.cjs.)
if (typeof Map !== "undefined" && !Map.prototype.getOrInsertComputed) {
  Map.prototype.getOrInsertComputed = function (key, callback) {
    if (!this.has(key)) this.set(key, callback(key));
    return this.get(key);
  };
}
if (typeof Map !== "undefined" && !Map.prototype.getOrInsert) {
  Map.prototype.getOrInsert = function (key, value) {
    if (!this.has(key)) this.set(key, value);
    return this.get(key);
  };
}
if (typeof WeakMap !== "undefined" && !WeakMap.prototype.getOrInsertComputed) {
  WeakMap.prototype.getOrInsertComputed = function (key, callback) {
    if (!this.has(key)) this.set(key, callback(key));
    return this.get(key);
  };
}
if (typeof WeakMap !== "undefined" && !WeakMap.prototype.getOrInsert) {
  WeakMap.prototype.getOrInsert = function (key, value) {
    if (!this.has(key)) this.set(key, value);
    return this.get(key);
  };
}
