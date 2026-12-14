import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumb } from "@/components/breadcrumb";
import { Icon } from "@/components/ui/icon";
import { projectDisciplines, projectTypes } from "@/data/projects";
import styles from "./projects.module.css";

export const metadata: Metadata = {
  title: "Đề tài theo đồ án | VOLT Store",
  description:
    "Khám phá đề tài đồ án nhúng, đồ án chuyên ngành và đồ án tốt nghiệp/tổng hợp dành cho điện tử viễn thông, điều khiển và tự động hoá.",
};

export default function ProjectsPage() {
  return (
    <main className={`container ${styles.page}`} id="main-content">
      <div className={styles.breadcrumb}>
        <Breadcrumb
          items={[
            { label: "Trang chủ", href: "/" },
            { label: "Đề tài theo đồ án" },
          ]}
        />
      </div>

      {/* <header className={styles.intro}>
        <div>
          <p className={styles.eyebrow}>Học tập & thực hành</p>
          <h1>Đề tài theo đồ án</h1>
          <p>
            Tham khảo ý tưởng và định hướng thực hiện đồ án theo chuyên ngành,
            từ hệ thống nhúng đến điều khiển và tự động hoá.
          </p>
        </div>
        <span className={styles.introIcon} aria-hidden="true">
          <Icon name="book-open" size={48} />
        </span>
      </header> */}

      <section
        className={styles.categories}
        aria-labelledby="project-categories-title"
      >
        <h2 id="project-categories-title">Danh mục đề tài</h2>
        <div className={styles.grid}>
          {projectDisciplines.map((discipline) => (
            <section
              className={styles.card}
              aria-labelledby={discipline.id}
              key={discipline.id}
            >
              <h3 id={discipline.id}>
                <span className={styles.categoryIcon}>
                  <Icon name={discipline.icon} size={24} />
                </span>
                {discipline.label}
              </h3>
              <ul>
                {projectTypes.map((type) => (
                  <li key={type}>
                    <Link href="/projects#danh-sach-de-tai">
                      {type}
                      <Icon name="arrow-right" size={16} />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </section>

      <section
        className={styles.results}
        aria-labelledby="project-list-title"
        id="danh-sach-de-tai"
      >
        <h2 id="project-list-title">Danh sách đề tài</h2>
        <div className={styles.empty}>
          <span className={styles.emptyIcon}>
            <Icon name="book-open" size={32} />
          </span>
          <h3>Đề tài đang được cập nhật</h3>
          <p>
            Các ý tưởng, hướng dẫn và linh kiện cho từng đồ án sẽ sớm có mặt tại
            đây.
          </p>
          <Link className="button button--primary" href="/products">
            Khám phá linh kiện
            <Icon name="arrow-right" size={16} />
          </Link>
        </div>
      </section>
    </main>
  );
}
