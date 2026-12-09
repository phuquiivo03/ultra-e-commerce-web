"use client";
export default function Error({ reset }: { reset: () => void }) {
  return (
    <section className="sourcing-empty" role="alert">
      <h1>Chưa thể tải yêu cầu tìm linh kiện</h1>
      <p>Kiểm tra kết nối hoặc thử tải lại dữ liệu.</p>
      <button className="button button--primary" type="button" onClick={reset}>
        Thử lại
      </button>
    </section>
  );
}
