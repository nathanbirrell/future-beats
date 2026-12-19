// Prints the pull request text for the changes to public/catalogue.json since
// the last commit. Used by .github/workflows/refresh-catalogue.yml
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describeChanges } from "./lib/catalogue.ts";

const before = execFileSync("git", ["show", "HEAD:public/catalogue.json"], {
  encoding: "utf8",
  maxBuffer: 10_000_000,
});
const after = readFileSync("public/catalogue.json", "utf8");

process.stdout.write(describeChanges(JSON.parse(before), JSON.parse(after)));
