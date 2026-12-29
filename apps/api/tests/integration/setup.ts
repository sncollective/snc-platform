import { config } from "dotenv";

// CI supplies its own isolated environment; never inherit developer services.
if (process.env.CI !== "true") {
  config();
  config({ path: "../../.env" });
}
