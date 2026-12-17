import { articleCollections, type ArticleCollection } from "@/lib/blog/model";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import styles from "@/components/blog/blog.module.css";

export function BlogArticleNotFound({
  collection,
}: {
  collection: ArticleCollection;
}) {
  const { item, publicPath } = articleCollections[collection];
  return (
    <main id="main-content" className={`container ${styles.noticePage}`}>
      <div className={styles.notice}>
        <h1>Không tìm thấy {item}</h1>
        <Link className={styles.action} href={publicPath}>
          <ArrowLeft size={17} aria-hidden="true" /> Tất cả {item}
        </Link>
      </div>
    </main>
  );
}
