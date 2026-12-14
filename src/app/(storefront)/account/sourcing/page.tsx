import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { requireCustomer, customerDisplay } from "@/lib/auth/server";
import { CustomerAvatar } from "@/components/auth/customer-identity";
import { Breadcrumb } from "@/components/breadcrumb";
import { Icon } from "@/components/ui/icon";
import {
  SourcingStatusBadge,
  SourcingEmpty,
} from "@/components/sourcing/shared";
import {
  sourcingDate,
  requestSummary,
  type SourcingList,
} from "@/lib/sourcing/model";
import { createServerSupabase } from "@/lib/supabase/server";
import "../orders/orders.css";
import "@/components/sourcing/sourcing.css";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Yêu cầu tìm linh kiện của tôi | VOLT Store",
  robots: { index: false, follow: false },
};
export default async function CustomerSourcingHistory({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const [customer, params] = await Promise.all([
    requireCustomer("/account/sourcing", false),
    searchParams,
  ]);
  const page = Math.max(
      1,
      Math.min(100000, Math.floor(Number(params.page) || 1)),
    ),
    client = await createServerSupabase();
  const { data, error } = await client.rpc("customer_sourcing_list", {
    p_page: page,
  });
  if (error) throw new Error("Không thể tải yêu cầu tìm linh kiện.");
  const result = data as unknown as SourcingList,
    identity = customerDisplay(customer),
    pages = Math.max(1, Math.ceil(result.total / 20));
  return (
    <main id="main-content" className="account-orders-page">
      <div className="container">
        <Breadcrumb
          items={[
            { label: "Trang chủ", href: "/" },
            { label: "Tài khoản", href: "/account/profile" },
            { label: "Yêu cầu tìm linh kiện" },
          ]}
        />
        <div className="account-orders-layout">
          <aside className="orders-sidebar">
            <div className="orders-sidebar__identity">
              <CustomerAvatar {...identity} />
              <div>
                <span>Xin chào,</span>
                <strong>{identity.name}</strong>
              </div>
            </div>
            <nav className="orders-account-nav" aria-label="Quản lý tài khoản">
              <Link href="/account/profile">
                <Icon name="user" size={19} />
                Thông tin tài khoản
              </Link>
              <Link href="/account/orders">
                <Icon name="shopping-bag" size={19} />
                Đơn hàng của tôi
              </Link>
              <Link href="/account/sourcing" aria-current="page">
                <Icon name="cpu" size={19} />
                Yêu cầu tìm linh kiện
              </Link>
            </nav>
          </aside>
          <div>
            <header className="sourcing-history-heading">
              <div>
                <p className="sourcing-eyebrow">NHU CẦU CỦA BẠN</p>
                <h1>Yêu cầu tìm linh kiện</h1>
                <p>Theo dõi tiến độ tìm nguồn hàng và tư vấn của VOLT Store.</p>
              </div>
              <Link className="sourcing-outline-button" href="/sourcing">
                Gửi yêu cầu mới <Icon name="plus" size={15} />
              </Link>
            </header>
            <section className="sourcing-history-list">
              {result.requests.length ? (
                result.requests.map((r) => (
                  <article key={r.id} className="sourcing-history-row">
                    <div className="sourcing-history-row__top">
                      <Link href={`/account/sourcing/${r.id}`}>
                        <strong>{r.request_code}</strong>
                      </Link>
                      <SourcingStatusBadge status={r.status} />
                    </div>
                    <div className="sourcing-history-row__main">
                      {r.images[0] ? (
                        <Image
                          src={`/api/sourcing/images/${r.images[0].id}`}
                          alt="Ảnh linh kiện đã gửi"
                          width={64}
                          height={64}
                          unoptimized
                        />
                      ) : (
                        <span className="sourcing-component-placeholder">
                          <Icon name="cpu" size={27} />
                        </span>
                      )}
                      <div>
                        <h2>
                          <Link href={`/account/sourcing/${r.id}`}>
                            {requestSummary(r)}
                          </Link>
                        </h2>
                        <p>
                          Số lượng: {r.quantity.toLocaleString("vi-VN")} ·{" "}
                          {sourcingDate.format(new Date(r.created_at))}
                        </p>
                      </div>
                      <Link
                        className="text-link"
                        href={`/account/sourcing/${r.id}`}
                      >
                        Xem chi tiết <Icon name="arrow-right" size={15} />
                      </Link>
                    </div>
                  </article>
                ))
              ) : page > 1 ? (
                <div className="sourcing-empty">
                  <h2>Trang này chưa có yêu cầu</h2>
                  <Link className="text-link" href="/account/sourcing">
                    Quay về trang đầu →
                  </Link>
                </div>
              ) : (
                <SourcingEmpty account />
              )}
            </section>
            {pages > 1 || page > 1 ? (
              <nav
                className="sourcing-pagination"
                aria-label="Phân trang yêu cầu"
              >
                <span>
                  {result.total} yêu cầu · Trang {page}/{pages}
                </span>
                <div>
                  {page > 1 ? (
                    <Link href={`?page=${page - 1}`}>← Trước</Link>
                  ) : null}
                  {page < pages ? (
                    <Link href={`?page=${page + 1}`}>Sau →</Link>
                  ) : null}
                </div>
              </nav>
            ) : null}
            <p className="sourcing-security-note">
              <Icon name="shield-check" size={15} />
              Chỉ hiển thị yêu cầu được gửi bằng tài khoản này.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
