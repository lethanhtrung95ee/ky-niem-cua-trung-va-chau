import { useEffect, useState } from "react";
import { loadToken, removeToken, type Secrets } from "./lib/vault.ts";
import { Library } from "./library.ts";
import { deleteCache, openCache } from "./storage/cache.ts";
import { GitHubStorageProvider } from "./storage/github.ts";
import { MockStorageProvider } from "./storage/mock.ts";
import { Calendar } from "./ui/Calendar.tsx";
import { Login } from "./ui/Login.tsx";

/** Reloading drops the token, the decrypted photos and everything else from memory. */
const restart = (search = "") => {
  if (location.search === search) location.reload();
  else location.search = search;
};

async function forget() {
  if (!confirm("Xóa token và dữ liệu lưu tạm khỏi máy này? Hình trên GitHub vẫn còn nguyên. Lần sau bạn cần nhập lại token.")) return;
  await removeToken();
  await deleteCache();
  restart();
}

export function App() {
  const [demo] = useState(() => new URLSearchParams(location.search).has("demo") ? new Library(new MockStorageProvider()) : null);
  const [checked, setChecked] = useState(false);
  const [session, setSession] = useState<{ library: Library; login: string } | null>(null);

  const open = async ({ token, login, cacheKey }: Secrets) => {
    const cache = await openCache(cacheKey);
    setSession({ login, library: new Library(new GitHubStorageProvider({ token, owner: login, cache }), cache) });
  };

  useEffect(() => {
    if (demo) return;
    void loadToken().then(async (saved) => {
      if (saved) await open(saved);
      setChecked(true);
    });
  }, []);

  if (demo) return <Calendar library={demo} onLogin={() => restart()} />;
  if (session) return <Calendar library={session.library} login={session.login} onForget={forget} />;
  if (!checked) return null;
  return <Login onOpen={open} onDemo={() => restart("?demo")} onForget={forget} />;
}
