"use client";
import { useState } from "react";
import Image from "next/image";
import type { ProductReview } from "@/data/product-detail/types";
export function ProductReviews({
  reviews = [],
}: {
  reviews?: ProductReview[];
}) {
  const [rating, setRating] = useState(0);
  const [verified, setVerified] = useState(false);
  const [withImage, setWithImage] = useState(false);
  const [variant, setVariant] = useState("");
  const variants = [
    ...new Set(
      reviews.flatMap((review) => (review.variant ? [review.variant] : [])),
    ),
  ];
  return (
    <section
      className="pdp-section"
      id="danh-gia"
      aria-labelledby="reviews-title"
    >
      <h2 id="reviews-title">Đánh giá sản phẩm</h2>
      {reviews.length ? (
        <>
          <div className="pdp-review-summary">
            <strong>
              {(
                reviews.reduce((sum, review) => sum + review.rating, 0) /
                reviews.length
              ).toFixed(1)}{" "}
              / 5
            </strong>
            <span>{reviews.length} đánh giá</span>
          </div>
          {[5, 4, 3, 2, 1].map((stars) => (
            <div className="pdp-rating-row" key={stars}>
              <span>{stars} sao</span>
              <meter
                aria-label={`${stars} sao`}
                min={0}
                max={reviews.length}
                value={
                  reviews.filter((review) => review.rating === stars).length
                }
              />
              <span>
                {reviews.filter((review) => review.rating === stars).length}
              </span>
            </div>
          ))}
          <div className="pdp-review-filters">
            <label>
              Lọc theo sao{" "}
              <select
                value={rating}
                onChange={(event) => setRating(Number(event.target.value))}
              >
                <option value={0}>Tất cả</option>
                {[5, 4, 3, 2, 1].map((stars) => (
                  <option key={stars} value={stars}>
                    {stars} sao
                  </option>
                ))}
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={verified}
                onChange={(event) => setVerified(event.target.checked)}
              />{" "}
              Đã mua hàng
            </label>
            <label>
              <input
                type="checkbox"
                checked={withImage}
                onChange={(event) => setWithImage(event.target.checked)}
              />{" "}
              Có hình ảnh
            </label>
            {variants.length ? (
              <label>
                Phiên bản{" "}
                <select
                  value={variant}
                  onChange={(event) => setVariant(event.target.value)}
                >
                  <option value="">Tất cả</option>
                  {variants.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
          {reviews
            .filter(
              (review) =>
                (!rating || review.rating === rating) &&
                (!verified || review.verified) &&
                (!withImage || review.images?.length) &&
                (!variant || review.variant === variant),
            )
            .map((review) => (
              <article className="pdp-review" key={review.id}>
                <h3>{review.author}</h3>
                <p>
                  {review.rating}/5 ·{" "}
                  <time dateTime={review.date}>{review.date}</time>
                  {review.variant ? ` · ${review.variant}` : ""}
                  {review.verified ? " · Đã mua hàng" : ""}
                </p>
                <p>{review.body}</p>
                {review.images?.map((image) => (
                  <Image
                    key={image.src}
                    src={image.src}
                    alt={image.alt}
                    width={120}
                    height={100}
                  />
                ))}
                {review.helpful !== undefined ? (
                  <small>{review.helpful} người thấy hữu ích</small>
                ) : null}
              </article>
            ))}
        </>
      ) : (
        <p className="pdp-empty">
          <span aria-hidden="true">☆</span> Sản phẩm chưa có đánh giá.
        </p>
      )}
      <p className="pdp-muted">Bản giao diện chưa hỗ trợ gửi đánh giá.</p>
    </section>
  );
}
