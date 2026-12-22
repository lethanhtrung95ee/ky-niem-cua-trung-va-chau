import { useRef } from "react";
import { Icon } from "./bits.tsx";

interface Props { login?: string; onLock?: () => void; onForget?: () => void; onLogin?: () => void; children?: React.ReactNode }

export function Menu({ login, onLock, onForget, onLogin, children }: Props) {
  const popover = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  const place = () => {
    const at = button.current!.getBoundingClientRect();
    popover.current!.style.top = `${at.bottom + 8}px`;
    popover.current!.style.left = `${Math.max(10, at.right - 280)}px`;
  };
  return (
    <>
      <button ref={button} className="button outline menu-button" aria-label="Khác" title="Khác" popoverTarget="menu" onClick={place}><Icon name="more" /></button>
      <div id="menu" className="menu" popover="auto" ref={popover} onClick={() => popover.current!.hidePopover()}>
        <p className="muted">{login ? `Đang dùng tài khoản ${login}` : "Đang xem hình mẫu"}</p>
        {children}
        {onLogin && <button onClick={onLogin}>Đăng nhập bằng GitHub</button>}
        {onLock && <button onClick={onLock}>Khóa app</button>}
        {onForget && <button className="danger" onClick={onForget}>Xóa token khỏi máy này</button>}
      </div>
    </>
  );
}
