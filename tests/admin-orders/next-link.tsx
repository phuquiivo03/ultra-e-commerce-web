import type { AnchorHTMLAttributes, MouseEvent } from "react";
export default function Link({
  href,
  children,
  prefetch: _prefetch,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { prefetch?: boolean }) {
  void _prefetch;
  return (
    <a
      {...props}
      href={href}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        props.onClick?.(event);
        if (
          !event.defaultPrevented &&
          !event.metaKey &&
          !event.ctrlKey &&
          href?.startsWith("/")
        ) {
          event.preventDefault();
          window.omsNavigate(href);
        }
      }}
    >
      {children}
    </a>
  );
}
