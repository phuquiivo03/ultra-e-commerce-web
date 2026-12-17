"use client";

import { articleCollections, type ArticleCollection } from "@/lib/blog/model";
import styles from "./blog.module.css";

export function BlogError({
  retry,
  collection,
}: {
  retry: () => void;
  collection: ArticleCollection;
}) {
  return (
    <main id="main-content" className={`container ${styles.noticePage}`}>
      <div className={styles.notice}>
        <h1>Không thể tải {articleCollections[collection].item}</h1>
        <button className={styles.action} type="button" onClick={retry}>
          Thử lại
        </button>
      </div>
    </main>
  );
}
