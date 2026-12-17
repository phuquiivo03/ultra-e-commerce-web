import Link from "next/link";
import { Plus } from "lucide-react";
import { requireArticlePage } from "@/lib/admin/article-access";
import { articleCollections, type ArticleCollection } from "@/lib/blog/model";
import { createPrivilegedSupabase } from "@/lib/supabase/server";

const pageSize = 30;
const formatDate = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short",
  timeZone: "Asia/Ho_Chi_Minh",
});

export async function AdminArticleList({
  searchParams,
  collection,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
  collection: ArticleCollection;
}) {
  const { adminPath, item, labels } = articleCollections[collection];
  const heading = collection === "projects" ? "Đề tài" : "Bài viết";
  await requireArticlePage();
  const rawPage = Number((await searchParams).page);
  const page =
    Number.isSafeInteger(rawPage) && rawPage > 0
      ? Math.min(rawPage, 10_000)
      : 1;
  const offset = (page - 1) * pageSize;
  const { data, error, count } = await createPrivilegedSupabase()
    .from(collection)
    .select("id, title, slug, type, is_published, updated_at", {
      count: "exact",
    })
    .order("updated_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + pageSize - 1);
  if (error)
    throw new Error("Không thể tải danh sách bài viết.", { cause: error });

  return (
    <>
      <header className="admin-page-heading">
        <div>
          <h1>{heading}</h1>
        </div>
        <Link className="admin-button" href={`${adminPath}/new`}>
          <Plus size={16} /> Tạo {item}
        </Link>
      </header>
      {data.length ? (
        <div className="article-list">
          <div className="article-table-scroll">
            <table className="article-table">
              <thead>
                <tr>
                  <th scope="col">Tiêu đề</th>
                  <th scope="col">Phân loại</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col">Cập nhật</th>
                </tr>
              </thead>
              <tbody>
                {data.map((article) => (
                  <tr key={article.id}>
                    <th scope="row">
                      <Link href={`${adminPath}/${article.id}/edit`}>
                        {article.title}
                      </Link>
                      <span className="article-table-slug">{article.slug}</span>
                    </th>
                    <td>{labels[article.type] ?? article.type}</td>
                    <td>
                      <span
                        className="article-status"
                        data-published={article.is_published}
                      >
                        {article.is_published ? "Đã xuất bản" : "Bản nháp"}
                      </span>
                    </td>
                    <td>
                      <time dateTime={article.updated_at}>
                        {formatDate.format(new Date(article.updated_at))}
                      </time>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="admin-empty-state">
          <h2>
            {page === 1 ? `Chưa có ${item}` : `Trang này không có ${item}`}
          </h2>
          {page > 1 ? (
            <Link className="admin-button admin-button--quiet" href={adminPath}>
              Về trang đầu
            </Link>
          ) : null}
        </div>
      )}
      {page > 1 || (count ?? 0) > pageSize ? (
        <nav className="article-pagination" aria-label={`Các trang ${item}`}>
          {page > 1 ? (
            <Link
              className="admin-button admin-button--quiet"
              href={`?page=${page - 1}`}
            >
              Trang trước
            </Link>
          ) : null}
          <span>Trang {page}</span>
          {page < 10_000 && offset + pageSize < (count ?? 0) ? (
            <Link
              className="admin-button admin-button--quiet"
              href={`?page=${page + 1}`}
            >
              Trang sau
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}
