"use client";

import styles from "@/components/blog/blog.module.css";

export default function BlogError({ retry }: { retry: () => void }) {
  return (
    <main id="main-content" className={`container ${styles.noticePage}`}>
      <div className={styles.notice}>
        <h1>Không thể tải bài viết</h1>
        <button className={styles.action} type="button" onClick={retry}>
          Thử lại
        </button>
      </div>
    </main>
  );
}
