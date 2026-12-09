export default function Loading() {
  return (
    <main
      id="main-content"
      className="sourcing-page"
      aria-busy="true"
      aria-label="Đang tải yêu cầu tìm linh kiện"
    >
      <div className="container sourcing-container">
        <div className="sourcing-skeleton sourcing-skeleton--hero" />
        <div className="sourcing-layout">
          <div className="sourcing-skeleton sourcing-skeleton--form" />
          <div className="sourcing-skeleton sourcing-skeleton--sidebar" />
        </div>
      </div>
    </main>
  );
}
