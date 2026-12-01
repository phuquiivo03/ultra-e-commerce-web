"use client";
export default function AuthError({ reset }: { reset: () => void }) {
  return <section className="auth-card"><h1>Chưa thể tải tài khoản</h1><p role="alert">Vui lòng kiểm tra kết nối và thử lại.</p><button className="button button--primary" onClick={reset}>Thử lại</button></section>;
}
