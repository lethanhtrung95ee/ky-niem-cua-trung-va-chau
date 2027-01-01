import "@fontsource-variable/alegreya";
import "@fontsource/charm/700.css";
import "@fontsource/alegreya-sans/500.css";
import "@fontsource/alegreya-sans/700.css";
import "@fontsource/alegreya-sans/800.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { APP_NAME, lang } from "./lib/lang.ts";
import "./styles.css";

document.documentElement.lang = lang;
document.title = APP_NAME;

// Refuse to run inside another site's frame, where clicks could be tricked out of the user.
if (window.top === window.self) {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
