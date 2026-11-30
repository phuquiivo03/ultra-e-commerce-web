import { Icon } from "@/components/ui/icon";

export function NewsletterSection() {
  return (
    <section aria-labelledby="newsletter-title" className="newsletter-section container">
      <div className="newsletter-section__icon"><Icon name="sparkles" size={24} /></div>
      <div className="newsletter-section__copy">
        <p className="eyebrow eyebrow--light">BẢN TIN MAKER</p>
        <h2 id="newsletter-title">Ý tưởng mới, gửi thẳng đến bạn.</h2>
        <p>Nhận dự án thú vị, sản phẩm mới và ưu đãi đặc biệt mỗi tháng.</p>
      </div>
      <form action="#newsletter-title" className="newsletter-form" method="get">
        <label className="visually-hidden" htmlFor="newsletter-email">Email của bạn</label>
        <input autoComplete="email" id="newsletter-email" name="email" placeholder="Email của bạn" type="email" />
        <button aria-label="Đăng ký nhận bản tin" type="submit"><span>Đăng ký</span><Icon name="arrow-right" size={17} /></button>
      </form>
      <span className="newsletter-section__orbit newsletter-section__orbit--one" aria-hidden="true" />
      <span className="newsletter-section__orbit newsletter-section__orbit--two" aria-hidden="true" />
    </section>
  );
}
