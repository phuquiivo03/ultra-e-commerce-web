"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main id="main-content" className="container account-page"><h1>Chưa thể tải hồ sơ</h1><p role="alert">Vui lòng kiểm tra kết nối và thử lại.</p><button className="button button--primary" onClick={reset}>Thử lại</button></main>;
}
