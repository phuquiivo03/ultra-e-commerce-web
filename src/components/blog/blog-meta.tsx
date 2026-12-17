import {
  articleCollections,
  type ArticleCollection,
  type BlogSummary,
} from "@/lib/blog/model";
import styles from "./blog.module.css";

const dateFormat = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "medium",
  timeZone: "Asia/Ho_Chi_Minh",
});

export function BlogMeta({
  article,
  collection,
}: {
  article: BlogSummary;
  collection: ArticleCollection;
}) {
  return (
    <div className={styles.meta}>
      <span>{articleCollections[collection].labels[article.type]}</span>
      <time dateTime={article.publishedAt}>
        {dateFormat.format(new Date(article.publishedAt))}
      </time>
    </div>
  );
}
