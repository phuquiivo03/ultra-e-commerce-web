import { articleTypes } from "@/lib/articles/model";
import type { BlogSummary } from "@/lib/blog/model";
import styles from "./blog.module.css";

const dateFormat = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "medium",
  timeZone: "Asia/Ho_Chi_Minh",
});

export function BlogMeta({ article }: { article: BlogSummary }) {
  return (
    <div className={styles.meta}>
      <span>{articleTypes[article.type]}</span>
      <time dateTime={article.publishedAt}>
        {dateFormat.format(new Date(article.publishedAt))}
      </time>
    </div>
  );
}
