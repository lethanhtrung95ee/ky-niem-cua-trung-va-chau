import "@fontsource-variable/playfair-display/wght.css";
import "@fontsource-variable/manrope/wght.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { lang } from "./lib/lang.ts";
import "./styles.css";

document.documentElement.lang = lang;

// Refuse to run inside another site's frame, where clicks could be tricked out of the user.
if (window.top === window.self) {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
