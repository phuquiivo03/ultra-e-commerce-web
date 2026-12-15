import Image from "next/image";
import { BookOpen } from "lucide-react";
import styles from "./blog.module.css";

export function BlogCover({
  src,
  featured = false,
  detail = false,
}: {
  src: string | null;
  featured?: boolean;
  detail?: boolean;
}) {
  return (
    <div
      className={detail ? styles.detailCover : styles.cardCover}
      aria-hidden="true"
    >
      {src ? (
        <Image
          src={src}
          alt=""
          fill
          unoptimized
          loading={detail || featured ? "eager" : "lazy"}
          fetchPriority={detail || featured ? "high" : undefined}
        />
      ) : (
        <div className={styles.coverPlaceholder} data-featured={featured}>
          <BookOpen strokeWidth={1.3} />
        </div>
      )}
    </div>
  );
}
