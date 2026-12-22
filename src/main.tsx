import "@fontsource-variable/bricolage-grotesque/wght.css";
import "@fontsource-variable/manrope/wght.css";
import "@fontsource-variable/playpen-sans/wght.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "./styles.css";

// Refuse to run inside another site's frame, where clicks could be tricked out of the user.
if (window.top === window.self) {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
