import { useEffect, useState } from "react";
import { loadToken, removeToken, type Secrets } from "./lib/vault.ts";
import { Library } from "./library.ts";
import { deleteCache, openCache } from "./storage/cache.ts";
import { GitHubStorageProvider } from "./storage/github.ts";
import { Calendar } from "./ui/Calendar.tsx";
import { Login } from "./ui/Login.tsx";
import { t } from "./lib/lang.ts";

/** Reloading drops the token, the decrypted photos and everything else from memory. */
const restart = () => location.reload();

async function forget() {
  if (!confirm(t("Sign out here? This deletes the token and the copies of photos kept in this browser. The photos on GitHub stay. Next time you need the token again.", "Thoát khỏi trình duyệt này? Token và các bản hình lưu tạm trong trình duyệt sẽ bị xóa. Hình gốc trên GitHub vẫn còn. Lần sau bạn cần nhập lại token."))) return;
  await removeToken();
  await deleteCache();
  restart();
}

export function App() {
  const [checked, setChecked] = useState(false);
  const [session, setSession] = useState<{ library: Library } | null>(null);

  const open = async ({ token, login, cacheKey }: Secrets) => {
    const cache = await openCache(cacheKey);
    setSession({ library: new Library(new GitHubStorageProvider({ token, owner: login, cache }), cache) });
  };

  useEffect(() => {
    void loadToken().then(async (saved) => {
      if (saved) await open(saved);
      setChecked(true);
    });
  }, []);

  if (session) return <Calendar library={session.library} onForget={forget} />;
  if (!checked) return null;
  return <Login onOpen={open} onForget={forget} />;
}
