import process from "node:process";
import { main } from "./cli.ts";

main(process.argv.slice(2))
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`pbundle: ${message}\n`);
    process.exitCode = 1;
  });
