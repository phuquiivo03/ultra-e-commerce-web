import styles from "./blog.module.css";

export function ArticleProse({ html }: { html: string }) {
  return <div className={styles.prose} dangerouslySetInnerHTML={{ __html: html }} />;
}
