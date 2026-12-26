import { app } from "./app";
import { env } from "./env";

// Separate from app.ts so tests can import the app without opening a port.
app.listen(env.PORT, (err) => {
  if (err) throw err;
  console.log(`API listening on http://localhost:${env.PORT}`);
});
