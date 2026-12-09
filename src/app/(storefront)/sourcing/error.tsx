"use client";
export default function Error({ reset }: { reset: () => void }) {
  return (
    <main id="main-content" className="container sourcing-page">
      <div className="sourcing-empty" role="alert">
        <h1>Chưa thể tải thông tin</h1>
        <p>Vui lòng kiểm tra kết nối và thử lại.</p>
        <button className="button button--primary" onClick={reset}>
          Thử lại
        </button>
      </div>
    </main>
  );
}
