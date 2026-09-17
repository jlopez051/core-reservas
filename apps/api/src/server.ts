import { createApp } from "./app";

const PORT = Number(process.env.PORT ?? 4000);

const app = createApp();

app.listen(PORT, () => {
  // No PII/secrets here: just the listening port.
  console.log(`[api] listening on port ${PORT}`);
});
