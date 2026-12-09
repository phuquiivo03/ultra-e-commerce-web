export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Đang tải yêu cầu tìm linh kiện">
      <div
        className="sourcing-skeleton"
        style={{ height: 70, marginBottom: 24 }}
      />
      <div className="sourcing-admin-stats">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="sourcing-skeleton" style={{ height: 100 }} />
        ))}
      </div>
      <div className="sourcing-skeleton sourcing-skeleton--form" />
    </div>
  );
}
