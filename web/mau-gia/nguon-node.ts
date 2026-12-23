// Đọc bộ số mẫu từ đĩa, cho `pnpm mau` và may-chu.ts.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Nguon } from "./api.ts";

const MAU = import.meta.dirname;
export const nguonNode: Nguon = {
  co: (ten) => existsSync(resolve(MAU, ten)),
  docJson: (ten) => JSON.parse(readFileSync(resolve(MAU, ten), "utf8")),
  nap: (ten) => import(/* @vite-ignore */ pathToFileURL(resolve(MAU, ten)).href),
};
