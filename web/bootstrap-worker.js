import { bootstrapMeans } from "./stats.js";

self.onmessage = ({ data }) => {
  const values = bootstrapMeans(data, 800, 1n);
  self.postMessage(values.sort((a, b) => a - b));
};
