// ============================================================
//  Avvio:  npm run dev   →  http://localhost:3001
// ============================================================
import { config } from "./config.ts";
import { app } from "./app.ts";

app.listen(config.port, config.host, () => {
  console.log(`Kairos backend su http://${config.host}:${config.port}  (MOCK=${config.mock})`);
});
