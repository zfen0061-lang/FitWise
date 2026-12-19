import { database } from "./db.ts";
import { app } from "./app.ts";
const prod = process.env.NODE_ENV === "production";
if (prod && !process.env.DATABASE_URL) throw Error("DATABASE_URL required");
const db = await database(
  process.env.DATABASE_URL,
  process.env.DATA_DIR || "./data",
);
const port = Number(process.env.PORT || 3080);
const server = app(db).listen(port, prod ? "0.0.0.0" : "127.0.0.1", () =>
  console.log("FitWise listening on " + port),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => server.close(() => void db.close()));
import { spawn } from "node:child_process";
if (!prod && process.env.FITWISE_OPEN === "1" && process.platform === "win32") {
  server.once("listening", () =>
    spawn(
      "rundll32.exe",
      ["url.dll,FileProtocolHandler", "http://127.0.0.1:" + port],
      { windowsHide: true },
    ).on("error", () => console.log("Open http://127.0.0.1:" + port)),
  );
}
