export function useRouter() {
  return {
    replace: (href: string) => window.omsNavigate(href),
    push: (href: string) => window.omsNavigate(href),
    refresh: () => window.omsNavigate(),
  };
}

export function usePathname() {
  return window.location.pathname;
}
