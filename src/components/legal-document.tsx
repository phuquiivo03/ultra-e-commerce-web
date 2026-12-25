import type { ReactNode } from "react";
import styles from "./legal-document.module.css";

type LegalDocumentProps = {
  title: string;
  updatedAt?: string;
  intro?: ReactNode;
  sections: { title: string; content: ReactNode }[];
};

const dateFormat = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "UTC",
});

export function LegalDocument({ title, updatedAt, intro, sections }: LegalDocumentProps) {
  return (
    <main id="main-content" className={styles.page}>
      <article className={`container ${styles.document}`} aria-labelledby="legal-title">
        <header className={styles.header}>
          <h1 id="legal-title">{title}</h1>
          {updatedAt && (
            <p>Cập nhật lần cuối <time dateTime={updatedAt}>{dateFormat.format(new Date(updatedAt))}</time></p>
          )}
          {intro && <p>{intro}</p>}
        </header>
        {sections.map(({ title, content }, index) => (
          <section key={title} className={styles.section}>
            <h2>
              <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
              {title}
            </h2>
            {content}
          </section>
        ))}
      </article>
    </main>
  );
}
