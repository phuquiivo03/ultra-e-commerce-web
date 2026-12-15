import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import styles from "@/components/blog/blog.module.css";

export default function BlogArticleNotFound() {
  return (
    <main id="main-content" className={`container ${styles.noticePage}`}>
      <div className={styles.notice}>
        <h1>Không tìm thấy bài viết</h1>
        <Link className={styles.action} href="/blog">
          <ArrowLeft size={17} aria-hidden="true" /> Tất cả bài viết
        </Link>
      </div>
    </main>
  );
}
