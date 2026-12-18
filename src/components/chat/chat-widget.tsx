"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { usePathname } from "next/navigation";
import styles from "./chat.module.css";

const ChatPanel = dynamic(() => import("./chat-panel"), {
  ssr: false,
  loading: () => (
    <p className={styles.loading} role="status">
      Đang mở trợ lý…
    </p>
  ),
});

export function ChatWidget() {
  const [opened, setOpened] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const visible = !pathname.startsWith("/checkout") && pathname !== "/cart";
  return (
    <>
      {visible ? (
        <button
          ref={trigger}
          type="button"
          className={styles.trigger}
          aria-haspopup="dialog"
          aria-expanded={opened}
          onClick={() => {
            setLoaded(true);
            setOpened(true);
          }}
        >
          Tư vấn AI
        </button>
      ) : null}
      {loaded ? (
        <ChatPanel
          open={opened && visible}
          onClose={() => setOpened(false)}
          returnFocusTo={trigger}
        />
      ) : null}
    </>
  );
}
