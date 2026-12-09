import Link from "next/link";
export default function NotFound() {
  return (
    <section className="sourcing-empty">
      <h1>Không tìm thấy yêu cầu</h1>
      <p>Yêu cầu không tồn tại hoặc bạn không có quyền truy cập.</p>
      <Link className="text-link" href="/admin/sourcing">
        Về danh sách yêu cầu →
      </Link>
    </section>
  );
}
