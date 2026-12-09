import "@/components/sourcing/sourcing.css";
export default function Loading() {
  return (
    <main
      id="main-content"
      className="container sourcing-page"
      aria-busy="true"
      aria-label="Đang tải yêu cầu"
    >
      <div className="sourcing-skeleton sourcing-skeleton--hero" />
      <div className="sourcing-skeleton sourcing-skeleton--form" />
    </main>
  );
}
