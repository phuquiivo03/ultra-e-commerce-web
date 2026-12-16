import { Breadcrumb } from "@/components/breadcrumb";
import { Icon } from "@/components/ui/icon";
import { SourcingArtwork } from "@/components/sourcing/artwork";
import { SourcingRequestForm } from "@/components/sourcing/request-form";
import { SourcingProcess, SourcingSupport } from "@/components/sourcing/shared";
import { getCustomer, customerDisplay } from "@/lib/auth/server";
import { sourcingContext } from "@/lib/sourcing/model";
import { sourcingLimits } from "@/lib/sourcing/server";
import { shopZaloUrl } from "@/lib/server/support-contact";

export default async function SourcingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, customer] = await Promise.all([searchParams, getCustomer()]);
  const context = sourcingContext(params.source, params.q),
    display = customer ? customerDisplay(customer) : null;
  return (
    <main id="main-content" className="sourcing-page">
      <div className="container sourcing-container">
        <Breadcrumb
          items={[
            { label: "Trang chủ", href: "/" },
            { label: "Tìm linh kiện theo yêu cầu" },
          ]}
        />
        <section className="sourcing-intro">
          <div>
            <p className="sourcing-eyebrow">VOLT Store · HỖ TRỢ TÌM NGUỒN HÀNG</p>
            <h1>
              Bạn cần, chúng tôi <em>tìm.</em>
            </h1>
            <p className="sourcing-intro__description">
              Đừng để một linh kiện khó tìm làm gián đoạn dự án của bạn. Hãy gửi
              thông tin sản phẩm, VOLT Store sẽ hỗ trợ tìm nguồn hàng và tư vấn.
            </p>
            <ul className="sourcing-trust">
              {[
                "Miễn phí gửi yêu cầu",
                "Tư vấn qua Zalo",
                "Không bắt buộc mua hàng",
              ].map((label) => (
                <li key={label}>
                  <Icon name="check" size={14} />
                  {label}
                </li>
              ))}
            </ul>
          </div>
          <div className="sourcing-intro__art">
            <SourcingArtwork />
          </div>
        </section>
        <div className="sourcing-layout">
          <SourcingRequestForm
            query={context.query}
            source={context.source}
            contact={{
              name: display?.name === "Khách hàng" ? "" : (display?.name ?? ""),
              phone: customer?.profile?.phone ?? "",
              email: display?.email ?? "",
            }}
            limits={sourcingLimits()}
          />
          <aside className="sourcing-guidance">
            <section className="sourcing-process-panel">
              <p className="sourcing-eyebrow">TỪ NHU CẦU ĐẾN GIẢI PHÁP</p>
              <h2>Quy trình hỗ trợ</h2>
              <SourcingProcess />
              <p className="sourcing-guidance-note">
                <Icon name="shield-check" size={17} />
                Bạn chỉ quyết định mua sau khi được tư vấn đầy đủ.
              </p>
            </section>
            <SourcingSupport zalo={shopZaloUrl()} />
            <div className="sourcing-guidance-tip">
              <Icon name="cpu" size={21} />
              <p>
                Ảnh rõ mã linh kiện hoặc thông số kỹ thuật giúp chúng mình tìm
                đúng sản phẩm hơn.
              </p>
            </div>
          </aside>
        </div>
        <section
          className="sourcing-faq"
          aria-labelledby="sourcing-faq-heading"
        >
          <div>
            <p className="sourcing-eyebrow">GIẢI ĐÁP NHANH</p>
            <h2 id="sourcing-faq-heading">Bạn có thể muốn biết</h2>
          </div>
          <div>
            {[
              [
                "Gửi yêu cầu tìm linh kiện có mất phí không?",
                "Không. Gửi yêu cầu và nhận tư vấn tìm nguồn hàng là miễn phí.",
              ],
              [
                "Tôi không biết tên linh kiện thì có gửi yêu cầu được không?",
                "Có. Bạn có thể gửi mô tả nhu cầu, ảnh linh kiện hoặc link sản phẩm tham khảo.",
              ],
              [
                "VOLT Store sẽ liên hệ với tôi bằng cách nào?",
                "Đội ngũ sẽ liên hệ qua số điện thoại sử dụng Zalo mà bạn cung cấp.",
              ],
              [
                "Gửi yêu cầu có bắt buộc phải mua hàng không?",
                "Không. Bạn quyết định sau khi nhận được thông tin tư vấn về sản phẩm và khả năng cung cấp.",
              ],
            ].map(([question, answer]) => (
              <details key={question}>
                <summary>
                  {question}
                  <Icon name="plus" size={16} />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
