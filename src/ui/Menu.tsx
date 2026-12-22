import { useRef } from "react";
import { Icon } from "./bits.tsx";

interface Props { login: string; onForget: () => void; children?: React.ReactNode }

export function Menu({ login, onForget, children }: Props) {
  const popover = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  const place = () => {
    const at = button.current!.getBoundingClientRect();
    popover.current!.style.top = `${at.bottom + 8}px`;
    popover.current!.style.left = `${Math.max(10, at.right - 280)}px`;
  };
  return (
    <>
      <button ref={button} className="button menu-button push" aria-label="Khác" title="Khác" popoverTarget="menu" onClick={place}><Icon name="more" /></button>
      <div id="menu" className="menu" popover="auto" ref={popover} onClick={() => popover.current!.hidePopover()}>
        <p className="muted">Đang dùng tài khoản {login}</p>
        {children}
        <button className="danger" onClick={onForget}>Xóa token khỏi máy này</button>
      </div>
    </>
  );
}
