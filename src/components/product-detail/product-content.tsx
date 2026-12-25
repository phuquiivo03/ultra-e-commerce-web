import { ShopZaloSupportLink } from "@/components/zalo-support-link";
import Link from "next/link";
import Image from "next/image";
import { CopyButton } from "./copy-button";
import type { ProductDetail } from "@/data/product-detail/types";
import { Icon } from "@/components/ui/icon";
import { ArticleProse } from "@/components/blog/article-prose";

export function ProductDescription({ product, html }: { product: ProductDetail; html: string }) {
  return (
    <section
      className="pdp-section"
      id="gioi-thieu"
      aria-labelledby="description-title"
    >
      <p className="eyebrow pdp-muted">HIỂU ĐÚNG LINH KIỆN</p>
      <h2 id="description-title">Giới thiệu sản phẩm</h2>
      {html ? <ArticleProse html={html} /> : product.description.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
      {product.descriptionBlocks?.map((block, index) => {
        switch (block.type) {
          case "paragraph":
            return <p key={index}>{block.text}</p>;
          case "heading":
            return <h3 key={index}>{block.text}</h3>;
          case "callout":
            return (
              <aside className="pdp-warning" key={index}>
                {block.text}
              </aside>
            );
          case "list":
            return block.ordered ? (
              <ol key={index}>
                {block.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ol>
            ) : (
              <ul key={index}>
                {block.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            );
          case "image":
            return (
              <figure className="pdp-description-image" key={index}>
                <Image
                  src={block.image.src}
                  alt={block.image.alt}
                  width={1000}
                  height={650}
                  sizes="(max-width: 767px) 92vw, 66vw"
                  unoptimized={block.image.diagram}
                />
                <figcaption>{block.image.caption}</figcaption>
              </figure>
            );
          case "table":
            return (
              <div className="pdp-description-table" key={index}>
                <table className="pdp-spec-table">
                  <caption>{block.caption}</caption>
                  <thead>
                    <tr>
                      {block.headers.map((header) => (
                        <th scope="col" key={header}>
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, rowIndex) => (
                      <tr key={rowIndex}>
                        {row.map((cell, cellIndex) => (
                          <td key={cellIndex}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "code":
            return (
              <div className="pdp-code" key={index}>
                <div>
                  <span>{block.language}</span>
                  <CopyButton text={block.code} label="Chép mã" />
                </div>
                <pre>
                  <code>{block.code}</code>
                </pre>
              </div>
            );
        }
      })}
      {product.features?.length ? (
        <>
          <h3>Đặc điểm nổi bật</h3>
          <ul className="pdp-feature-list">
            {product.features.map((feature) => (
              <li key={feature}>
                <Icon name="check" size={16} />
                {feature}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {product.applications?.length ? (
        <>
          <h3>Ứng dụng thực tế</h3>
          <ul>
            {product.applications.map((application) => (
              <li key={application}>{application}</li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
export function ProductSupportCard() {
  return (
    <section className="pdp-support" aria-labelledby="support-title">
      <Icon name="headphones" size={26} />
      <p className="eyebrow">HỖ TRỢ KỸ THUẬT</p>
      <h2 id="support-title">Chưa chắc linh kiện phù hợp?</h2>
      <p>
        Cùng kiểm tra điện áp, giao tiếp và chọn cấu hình cho dự án của bạn.
      </p>
      <ShopZaloSupportLink className="button button--primary">
        Hỏi kỹ thuật <Icon name="arrow-up-right" size={17} />
      </ShopZaloSupportLink>
      <small>Thông tin liên hệ từ cửa hàng</small>
    </section>
  );
}
export function ProductServiceStrip() {
  return (
    <></>
    // <div className="pdp-services" aria-label="Thông tin mua sắm">
    //   <Link href="/products">
    //     <Icon name="search" />
    //     <span>
    //       <strong>Tìm đúng linh kiện</strong>
    //       <small>Tra theo mã & thông số</small>
    //     </span>
    //   </Link>
    //   <ShopZaloSupportLink>
    //     <Icon name="headphones" />
    //     <span>
    //       <strong>Hỗ trợ kỹ thuật</strong>
    //       <small>Tư vấn cấu hình cho dự án</small>
    //     </span>
    //   </ShopZaloSupportLink>
    //   <Link href="/#goc-maker">
    //     <Icon name="book-open" />
    //     <span>
    //       <strong>Góc kiến thức</strong>
    //       <small>Cùng học, cùng chế tạo</small>
    //     </span>
    //   </Link>
    // </div>
  );
}
export function ProductQuestions({ product }: { product: ProductDetail }) {
  const questions = product.questions?.filter((question) => question.answer);
  return questions?.length ? (
    <section
      className="pdp-section"
      id="hoi-dap"
      aria-labelledby="questions-title"
    >
      <h2 id="questions-title">Hỏi đáp sản phẩm</h2>
      <p className="pdp-muted">
        Các câu hỏi và câu trả lời minh họa cho bản giao diện.
      </p>
      {questions.map((question) => (
        <details className="pdp-question" key={question.question}>
          <summary>
            {question.question}
            <Icon name="chevron-down" size={16} />
          </summary>
          <p>{question.answer}</p>
        </details>
      ))}
    </section>
  ) : null;
}
