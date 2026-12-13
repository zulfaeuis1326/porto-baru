import { existsSync } from "node:fs";
import { Config } from "@remotion/cli/config";

// Jangan muat .env proyek (berisi password admin dan DATABASE_URL) ke bundel video.
Config.setDotEnvLocation("remotion/env.video");

// Pakai Chrome yang sudah terpasang; kalau tidak ada, Remotion mengunduh browsernya sendiri.
const chrome = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
if (existsSync(chrome)) {
  Config.setBrowserExecutable(chrome);
  Config.setChromeMode("chrome-for-testing");
}
