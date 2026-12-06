export function useStorefront() {
  return {
    notify: (message: string) => {
      const element = document.getElementById("test-notice");
      if (element) element.textContent = message;
    },
  };
}
