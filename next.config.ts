import type { NextConfig } from "next";

const config: NextConfig = {
  // the names of the film packs change with their content, so browsers can keep them for good
  headers: async () => [{ source: "/film/:file", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }],
};
export default config;
