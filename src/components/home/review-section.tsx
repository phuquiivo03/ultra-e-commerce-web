import { Icon } from "@/components/ui/icon";
import { reviews } from "@/data/storefront";

export function ReviewSection() {
  return (
    <section aria-labelledby="review-title" className="section section--reviews container" id="review">
      <div className="section-heading">
        <div>
          <p className="eyebrow eyebrow--accent">Người thật · Dự án thật</p>
          <h2 id="review-title">Một cộng đồng <span>đang chuyển động.</span></h2>
        </div>
        <div className="review-score"><strong>4.9</strong><span><span className="review-score__stars">★★★★★</span><small>từ 1.200+ maker</small></span></div>
      </div>
      <div className="review-grid">
        {reviews.map((review) => (
          <article className="review-card" key={review.name}>
            <div className="review-card__stars" aria-label="5 sao"><Icon name="star" size={15} /><Icon name="star" size={15} /><Icon name="star" size={15} /><Icon name="star" size={15} /><Icon name="star" size={15} /></div>
            <blockquote>“{review.quote}”</blockquote>
            <div className="review-card__person">
              <span className={`review-avatar review-avatar--${review.color}`}>{review.initials}</span>
              <span><strong>{review.name}</strong><small>{review.role}</small></span>
              <span className="review-card__verified" aria-label="Đã xác thực"><Icon name="check" size={14} /></span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
