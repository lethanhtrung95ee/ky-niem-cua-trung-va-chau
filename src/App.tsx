import { useState } from "react";
import { Library } from "./library.ts";
import { MockStorageProvider } from "./storage/mock.ts";
import { Calendar } from "./ui/Calendar.tsx";

export function App() {
  const [library] = useState(() => new Library(new MockStorageProvider()));
  return <Calendar library={library} />;
}
